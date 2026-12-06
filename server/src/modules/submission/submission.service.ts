import { getPrismaClient } from '../../database/prisma.js';
import { AppError } from '../../utils/appError.js';
import {
  canTransitionSubmissionStatus,
  SUBMISSION_STATUSES,
  type SubmissionStatus,
} from './submission.state.js';
import {
  validateCreateSubmission,
  type CreateSubmissionInput,
} from './submission.validation.js';

function isUniqueConstraintError(
  error: unknown,
  modelName: string,
  constraintName: string,
): boolean {
  if (
    typeof error !== 'object' ||
    error === null ||
    !('code' in error) ||
    error.code !== 'P2002' ||
    !('meta' in error) ||
    typeof error.meta !== 'object' ||
    error.meta === null ||
    !('modelName' in error.meta) ||
    error.meta.modelName !== modelName
  ) {
    return false;
  }

  return (
    error instanceof Error &&
    error.message.includes(constraintName)
  );
}


/**
 * Membuat pengajuan judul baru dengan status DRAFT.
 * Mahasiswa yang sudah memiliki Thesis ACTIVE atau COMPLETED tidak dapat mengajukan lagi.
 * Penguncian baris User mencegah konflik dengan proses persetujuan ADMIN.
 */
export async function createSubmission(
  studentId: string,
  input: CreateSubmissionInput,
) {
  if (!studentId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  const validation = validateCreateSubmission(input);

  if (!validation.success || !validation.data) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Data pengajuan tidak valid.');
  }

  const validatedData = validation.data;

  const prisma = getPrismaClient();

  try {
    return await prisma.$transaction(async (tx) => {
      // Mengunci baris mahasiswa agar proses pembuatan dan persetujuan
      // pengajuan untuk mahasiswa yang sama berjalan secara bergantian.
      await tx.$queryRaw`
        SELECT "id"
        FROM "User"
        WHERE "id" = ${studentId}::uuid
        FOR UPDATE
      `;

      const student = await tx.user.findFirst({
        where: {
          id: studentId,
          role: 'MAHASISWA',
          status: 'ACTIVE',
        },
        select: { id: true },
      });

      if (!student) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Akses hanya untuk mahasiswa aktif.',
        );
      }

      const existingThesis = await tx.thesis.findFirst({
        where: {
          studentId,
          status: {
            in: ['ACTIVE', 'COMPLETED'],
          },
        },
        select: { id: true },
      });

      if (existingThesis) {
        throw new AppError(
          409,
          'THESIS_ALREADY_EXISTS',
          'Mahasiswa sudah memiliki skripsi yang aktif atau selesai.',
        );
      }

      return tx.titleSubmission.create({
        data: {
          studentId,
          title: validatedData.title,
          abstract: validatedData.abstract,
          status: 'DRAFT',
        },
      });
    });
  } catch (error) {
    if (
      isUniqueConstraintError(
        error,
        'TitleSubmission',
        'TitleSubmission_one_active_per_student',
      )
    ) {
      throw new AppError(
        409,
        'ACTIVE_SUBMISSION_EXISTS',
        'Mahasiswa masih memiliki pengajuan judul yang aktif.',
      );
    }

    if (
      isUniqueConstraintError(
        error,
        'Thesis',
        'Thesis_one_open_per_student',
      )
    ) {
      throw new AppError(
        409,
        'THESIS_ALREADY_EXISTS',
        'Mahasiswa sudah memiliki skripsi yang aktif atau selesai.',
      );
    }

    throw error;
  }
}

export interface UpdateSubmissionInput {
  title?: string;
  abstract?: string | null;
}

/**
 * Memperbarui judul atau abstrak pengajuan milik mahasiswa.
 * Pengajuan hanya dapat diubah selama berstatus DRAFT.
 */
export async function updateSubmission(
  studentId: string,
  submissionId: string,
  input: UpdateSubmissionInput,
) {
  if (!studentId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  if (input.title === undefined && input.abstract === undefined) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Tidak ada data yang diperbarui.');
  }

  const prisma = getPrismaClient();

  // Memastikan pengguna adalah mahasiswa aktif.
  const student = await prisma.user.findFirst({
    where: {
      id: studentId,
      role: 'MAHASISWA',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!student) {
    throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk mahasiswa aktif.');
  }

  // Memastikan pengajuan merupakan milik mahasiswa tersebut.
  const submission = await prisma.titleSubmission.findFirst({
    where: {
      id: submissionId,
      studentId,
    },
  });

  if (!submission) {
    throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
  }

  if (submission.status !== 'DRAFT') {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Pengajuan hanya dapat diubah selama berstatus DRAFT.',
    );
  }

  const validation = validateCreateSubmission({
    title: input.title ?? submission.title,
    abstract: input.abstract === undefined
      ? submission.abstract
      : input.abstract,
  });

  if (!validation.success || !validation.data) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Data pengajuan tidak valid.');
  }

  const validatedData = validation.data;

  const result = await prisma.titleSubmission.updateMany({
    where: {
      id: submissionId,
      studentId,
      status: 'DRAFT',
    },
    data: {
      title: validatedData.title,
      abstract: validatedData.abstract,
    },
  });

  if (result.count === 0) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Status pengajuan berubah sehingga data tidak dapat diperbarui.',
    );
  }

  return prisma.titleSubmission.findFirst({
    where: {
      id: submissionId,
      studentId,
    },
  });
}


/**
 * Mengirim pengajuan milik mahasiswa: DRAFT menjadi SUBMITTED.
 */
export async function submitSubmission(
  studentId: string,
  submissionId: string,
) {
  if (!studentId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id"
      FROM "User"
      WHERE "id" = ${studentId}::uuid
      FOR UPDATE
    `;

    const student = await tx.user.findFirst({
      where: {
        id: studentId,
        role: 'MAHASISWA',
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    if (!student) {
      throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk mahasiswa aktif.');
    }

    const existingThesis = await tx.thesis.findFirst({
      where: {
        studentId,
        status: {
          in: ['ACTIVE', 'COMPLETED'],
        },
      },
      select: { id: true },
    });

    if (existingThesis) {
      throw new AppError(
        409,
        'THESIS_ALREADY_EXISTS',
        'Mahasiswa sudah memiliki skripsi yang aktif atau selesai.',
      );
    }

    const submission = await tx.titleSubmission.findFirst({
      where: {
        id: submissionId,
        studentId,
      },
    });

    if (!submission) {
      throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
    }

    if (!canTransitionSubmissionStatus(submission.status, 'SUBMITTED')) {
      throw new AppError(
        409,
        'INVALID_STATE_TRANSITION',
        'Hanya pengajuan berstatus DRAFT yang dapat dikirim.',
      );
    }

    const result = await tx.titleSubmission.updateMany({
      where: {
        id: submissionId,
        studentId,
        status: 'DRAFT',
      },
      data: {
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    if (result.count === 0) {
      throw new AppError(
        409,
        'INVALID_STATE_TRANSITION',
        'Status pengajuan berubah sehingga pengajuan tidak dapat dikirim.',
      );
    }

    return tx.titleSubmission.findFirst({
      where: {
        id: submissionId,
        studentId,
      },
    });
  });
}
export interface WithdrawSubmissionInput {
  note?: string | null;
}

/**
 * Menarik pengajuan milik mahasiswa dan mencatat keputusan WITHDRAWN
 * dalam satu transaksi database.
 */
export async function withdrawSubmission(
  studentId: string,
  submissionId: string,
  input: WithdrawSubmissionInput = {},
) {
  if (!studentId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  const prisma = getPrismaClient();

  // Memastikan pengguna adalah mahasiswa aktif.
  const student = await prisma.user.findFirst({
    where: {
      id: studentId,
      role: 'MAHASISWA',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!student) {
    throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk mahasiswa aktif.');
  }

  const submission = await prisma.titleSubmission.findFirst({
    where: {
      id: submissionId,
      studentId,
    },
  });

  if (!submission) {
    throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
  }

  if (!canTransitionSubmissionStatus(submission.status, 'WITHDRAWN')) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Pengajuan tidak dapat ditarik pada status saat ini.',
    );
  }

  const note = input.note?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const result = await tx.titleSubmission.updateMany({
      where: {
        id: submissionId,
        studentId,
        status: {
          in: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'],
        },
      },
      data: {
        status: 'WITHDRAWN',
      },
    });

    if (result.count === 0) {
      throw new AppError(
        409,
        'INVALID_STATE_TRANSITION',
        'Status pengajuan berubah sehingga pengajuan tidak dapat ditarik.',
      );
    }

    await tx.submissionDecision.create({
      data: {
        submissionId,
        actorId: studentId,
        decision: 'WITHDRAWN',
        note,
      },
    });

    return tx.titleSubmission.findFirst({
      where: {
        id: submissionId,
        studentId,
      },
    });
  });
}

/**
 * Memulai peninjauan pengajuan oleh ADMIN.
 * Hanya akun ADMIN aktif yang dapat menjalankan proses ini.
 */
export async function startReviewSubmission(
  adminId: string,
  submissionId: string,
) {
  if (!adminId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  const prisma = getPrismaClient();

  const admin = await prisma.user.findFirst({
    where: {
      id: adminId,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!admin) {
    throw new AppError(403, 'FORBIDDEN', 'Hanya ADMIN aktif yang dapat meninjau pengajuan.');
  }

  const submission = await prisma.titleSubmission.findUnique({
    where: { id: submissionId },
  });

  if (!submission) {
    throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
  }

  if (!canTransitionSubmissionStatus(submission.status, 'UNDER_REVIEW')) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Hanya pengajuan berstatus SUBMITTED yang dapat mulai ditinjau.',
    );
  }

  const result = await prisma.titleSubmission.updateMany({
    where: {
      id: submissionId,
      status: 'SUBMITTED',
    },
    data: {
      status: 'UNDER_REVIEW',
    },
  });

  if (result.count === 0) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Status pengajuan berubah sehingga peninjauan tidak dapat dimulai.',
    );
  }

  return prisma.titleSubmission.findUnique({
    where: { id: submissionId },
  });
}

export interface ReviewSubmissionInput {
  decision: 'APPROVED' | 'REJECTED';
  note?: string | null;
}

/**
 * Menyimpan keputusan ADMIN.
 * Jika disetujui, pembuatan Thesis dan histori awal dilakukan
 * dalam transaksi yang sama dengan perubahan status pengajuan.
 */
export async function reviewSubmission(
  adminId: string,
  submissionId: string,
  input: ReviewSubmissionInput,
) {
  if (!adminId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  if (input.decision !== 'APPROVED' && input.decision !== 'REJECTED') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Keputusan tidak valid.');
  }

  const note = typeof input.note === 'string' ? input.note.trim() : null;

  if (input.decision === 'REJECTED' && !note) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Catatan wajib diisi untuk penolakan pengajuan.',
    );
  }

  const prisma = getPrismaClient();

  const admin = await prisma.user.findFirst({
    where: {
      id: adminId,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!admin) {
    throw new AppError(403, 'FORBIDDEN', 'Hanya ADMIN aktif yang dapat memutuskan pengajuan.');
  }

  const submission = await prisma.titleSubmission.findUnique({
    where: { id: submissionId },
  });

  if (!submission) {
    throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
  }

  if (!canTransitionSubmissionStatus(submission.status, input.decision)) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Pengajuan harus berstatus UNDER_REVIEW sebelum diputuskan.',
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      if (input.decision === 'APPROVED') {
        await tx.$queryRaw`
          SELECT "id"
          FROM "User"
          WHERE "id" = ${submission.studentId}::uuid
          FOR UPDATE
        `;

        const existingThesis = await tx.thesis.findFirst({
          where: {
            studentId: submission.studentId,
            status: {
              in: ['ACTIVE', 'COMPLETED'],
            },
          },
          select: { id: true },
        });

        if (existingThesis) {
          throw new AppError(
            409,
            'THESIS_ALREADY_EXISTS',
            'Mahasiswa sudah memiliki skripsi yang aktif atau selesai.',
          );
        }
      }

      const updated = await tx.titleSubmission.updateMany({
        where: {
          id: submissionId,
          status: 'UNDER_REVIEW',
        },
        data: {
          status: input.decision,
        },
      });

      if (updated.count === 0) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          'Pengajuan sudah diproses atau statusnya telah berubah.',
        );
      }

      await tx.submissionDecision.create({
        data: {
          submissionId,
          actorId: adminId,
          decision: input.decision,
          note: note || null,
        },
      });

      let thesis = null;

      if (input.decision === 'APPROVED') {
        thesis = await tx.thesis.create({
          data: {
            sourceSubmissionId: submissionId,
            studentId: submission.studentId,
            title: submission.title,
            currentStage: 'TITLE_APPROVED',
            status: 'ACTIVE',
          },
        });

        await tx.thesisStageHistory.create({
          data: {
            thesisId: thesis.id,
            actorId: adminId,
            stage: 'TITLE_APPROVED',
            sourceEvent: 'TITLE_APPROVED',
            note: note || null,
          },
        });
      }

      const updatedSubmission = await tx.titleSubmission.findUnique({
        where: { id: submissionId },
        include: { decisions: true },
      });

      return {
        submission: updatedSubmission,
        thesis,
        thesisId: thesis?.id ?? null,
      };
    });
  } catch (error) {
    if (
      isUniqueConstraintError(
        error,
        'Thesis',
        'Thesis_sourceSubmissionId_key',
      )
    ) {
      throw new AppError(
        409,
        'INVALID_STATE_TRANSITION',
        'Pengajuan ini sudah diproses.',
      );
    }

    if (
      isUniqueConstraintError(
        error,
        'Thesis',
        'Thesis_one_open_per_student',
      )
    ) {
      throw new AppError(
        409,
        'THESIS_ALREADY_EXISTS',
        'Mahasiswa sudah memiliki skripsi yang aktif atau selesai.',
      );
    }

    throw error;
  }
}

function parseDateFilter(
  value: string,
  endExclusive = false,
): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Format tanggal harus YYYY-MM-DD.',
    );
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Tanggal tidak valid.',
    );
  }

  if (endExclusive) {
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return date;
}

interface PaginationInput {
  page?: number;
  pageSize?: number;
}

function getPagination(input: PaginationInput = {}) {
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Page harus berupa bilangan bulat minimal 1.',
    );
  }

  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Page size harus berupa bilangan bulat antara 1 sampai 100.',
    );
  }

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  };
}

export interface ListStudentSubmissionsInput extends PaginationInput {
  status?: SubmissionStatus;
  search?: string;
  from?: string;
  to?: string;
}

/**
 * Mengambil seluruh riwayat pengajuan milik mahasiswa.
 * Mahasiswa hanya dapat melihat pengajuannya sendiri.
 */

export async function listStudentSubmissions(
  studentId: string,
  input: ListStudentSubmissionsInput = {},
) {
  if (!studentId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  const prisma = getPrismaClient();

  const student = await prisma.user.findFirst({
    where: {
      id: studentId,
      role: 'MAHASISWA',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!student) {
    throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk mahasiswa aktif.');
  }

  if (
    input.status !== undefined &&
    !SUBMISSION_STATUSES.includes(input.status)
  ) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Filter status tidak valid.');
  }

  const pagination = getPagination(input);
  const search = input.search?.trim();

  const fromDate = input.from ? parseDateFilter(input.from) : undefined;
  const toDate = input.to ? parseDateFilter(input.to, true) : undefined;

  if (fromDate && toDate && fromDate >= toDate) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Tanggal awal tidak boleh melebihi tanggal akhir.',
    );
  }

  const where = {
    studentId,
    ...(input.status ? { status: input.status } : {}),
    ...(fromDate || toDate
      ? {
          createdAt: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lt: toDate } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          title: {
            contains: search,
            mode: 'insensitive' as const,
          },
        }
      : {}),
  };

  const [data, totalItems] = await Promise.all([
    prisma.titleSubmission.findMany({
      where,
      skip: pagination.skip,
      take: pagination.pageSize,
      orderBy: { createdAt: 'desc' },
      include: {
        decisions: {
          orderBy: { createdAt: 'desc' },
        },
        thesis: {
          select: {
            id: true,
            currentStage: true,
            status: true,
          },
        },
      },
    }),
    prisma.titleSubmission.count({ where }),
  ]);

  return {
    data,
    meta: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pagination.pageSize),
    },
  };
}

/**
 * Mengambil detail satu pengajuan milik mahasiswa.
 * Pengajuan milik mahasiswa lain tidak akan dapat diakses.
 */
export async function getStudentSubmission(
  studentId: string,
  submissionId: string,
) {
  if (!studentId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  const prisma = getPrismaClient();

  const student = await prisma.user.findFirst({
    where: {
      id: studentId,
      role: 'MAHASISWA',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!student) {
    throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk mahasiswa aktif.');
  }

  const submission = await prisma.titleSubmission.findFirst({
    where: {
      id: submissionId,
      studentId,
    },
    include: {
      decisions: {
        orderBy: { createdAt: 'desc' },
      },
      thesis: {
        select: {
          id: true,
          currentStage: true,
          status: true,
        },
      },
    },
  });

  if (!submission) {
    throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
  }

  return submission;
}

export interface ListAdminSubmissionsInput extends PaginationInput {
  status?: SubmissionStatus;
  search?: string;
  from?: string;
  to?: string;
}

/**
 * Mengambil daftar pengajuan untuk ADMIN dengan filter status,
 * pencarian, dan pagination.
 */
export async function listAdminSubmissions(
  adminId: string,
  input: ListAdminSubmissionsInput = {},
) {
  if (!adminId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  const prisma = getPrismaClient();

  const admin = await prisma.user.findFirst({
    where: {
      id: adminId,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!admin) {
    throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk ADMIN aktif.');
  }

  if (
    input.status !== undefined &&
    !SUBMISSION_STATUSES.includes(input.status)
  ) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Filter status tidak valid.');
  }

  const pagination = getPagination(input);
  const search = input.search?.trim();

  const fromDate = input.from ? parseDateFilter(input.from) : undefined;
  const toDate = input.to ? parseDateFilter(input.to, true) : undefined;

  if (fromDate && toDate && fromDate >= toDate) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Tanggal awal tidak boleh melebihi tanggal akhir.',
    );
  }

  const where = {
    ...(input.status ? { status: input.status } : {}),
    ...(fromDate || toDate
      ? {
          createdAt: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lt: toDate } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' as const } },
            {
              student: {
                name: { contains: search, mode: 'insensitive' as const },
              },
            },
          ],
        }
      : {}),
  };

  const [data, totalItems] = await Promise.all([
    prisma.titleSubmission.findMany({
      where,
      skip: pagination.skip,
      take: pagination.pageSize,
      orderBy: { createdAt: 'desc' },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        decisions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    }),
    prisma.titleSubmission.count({ where }),
  ]);

  return {
    data,
    meta: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pagination.pageSize),
    },
  };
}

/**
 * Mengambil detail pengajuan untuk ADMIN aktif.
 */
export async function getAdminSubmission(
  adminId: string,
  submissionId: string,
) {
  if (!adminId.trim()) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Pengguna belum terautentikasi.');
  }

  if (!submissionId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID pengajuan tidak valid.');
  }

  const prisma = getPrismaClient();

  const admin = await prisma.user.findFirst({
    where: {
      id: adminId,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    select: { id: true },
  });

  if (!admin) {
    throw new AppError(403, 'FORBIDDEN', 'Akses hanya untuk ADMIN aktif.');
  }

  const submission = await prisma.titleSubmission.findUnique({
    where: { id: submissionId },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      decisions: {
        orderBy: { createdAt: 'desc' },
        include: {
          actor: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
      },
      thesis: {
        select: {
          id: true,
          currentStage: true,
          status: true,
        },
      },
    },
  });

  if (!submission) {
    throw new AppError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
  }

  return submission;
}
