import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import type { TitleSubmissionStatus } from '../../generated/prisma/client.js';

import { AppError } from '../../utils/appError.js';
import {
  getStudentSubmission,
  listAdminSubmissions,
  listStudentSubmissions,
  reviewSubmission,
  startReviewSubmission,
  submitSubmission,
  updateSubmission,
  withdrawSubmission,
} from '../../modules/submission/submission.service.js';
import {
  newPrismaClient,
  TestDataFactory,
} from './helpers.js';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

describe('Submission service: keputusan ADMIN', () => {
  it('menyetujui pengajuan dan membuat Thesis serta histori awal secara lengkap', async () => {
    const student = await factory.createUser('MAHASISWA');
    const admin = await factory.createUser('ADMIN');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Sistem Informasi Bimbingan Skripsi',
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    await startReviewSubmission(admin.id, submission.id);

    const result = await reviewSubmission(admin.id, submission.id, {
      decision: 'APPROVED',
      note: 'Judul layak disetujui.',
    });

    assert.equal(result.submission?.status, 'APPROVED');
    assert.ok(result.thesis);
    assert.equal(result.thesisId, result.thesis.id);
    assert.equal(result.thesis?.sourceSubmissionId, submission.id);
    assert.equal(result.thesis?.studentId, student.id);
    assert.equal(result.thesis?.currentStage, 'TITLE_APPROVED');

    const [decisions, histories, theses] = await Promise.all([
      prisma.submissionDecision.findMany({
        where: { submissionId: submission.id },
      }),
      prisma.thesisStageHistory.findMany({
        where: { thesisId: result.thesis!.id },
      }),
      prisma.thesis.findMany({
        where: { sourceSubmissionId: submission.id },
      }),
    ]);

    assert.equal(decisions.length, 1);
    assert.equal(decisions[0]?.decision, 'APPROVED');
    assert.equal(decisions[0]?.actorId, admin.id);

    assert.equal(histories.length, 1);
    assert.equal(histories[0]?.stage, 'TITLE_APPROVED');
    assert.equal(histories[0]?.sourceEvent, 'TITLE_APPROVED');

    assert.equal(theses.length, 1);
  });

  it('menolak pengajuan tanpa catatan dan tidak mengubah status', async () => {
    const student = await factory.createUser('MAHASISWA');
    const admin = await factory.createUser('ADMIN');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Aplikasi Pengelolaan Bimbingan Skripsi',
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    await startReviewSubmission(admin.id, submission.id);

    await assert.rejects(
      reviewSubmission(admin.id, submission.id, {
        decision: 'REJECTED',
        note: '   ',
      }),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 400);
        assert.equal(error.code, 'VALIDATION_ERROR');
        return true;
      },
    );

    const unchanged = await prisma.titleSubmission.findUniqueOrThrow({
      where: { id: submission.id },
    });

    assert.equal(unchanged.status, 'UNDER_REVIEW');

    const decisions = await prisma.submissionDecision.findMany({
      where: { submissionId: submission.id },
    });

    assert.equal(decisions.length, 0);
  });

  it('menolak pengajuan dengan catatan dan tidak membuat Thesis', async () => {
    const student = await factory.createUser('MAHASISWA');
    const admin = await factory.createUser('ADMIN');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Sistem Monitoring Progres Skripsi',
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    await startReviewSubmission(admin.id, submission.id);

    const result = await reviewSubmission(admin.id, submission.id, {
      decision: 'REJECTED',
      note: 'Ruang lingkup penelitian perlu diperjelas.',
    });

    assert.equal(result.submission?.status, 'REJECTED');
    assert.equal(result.thesis, null);
    assert.equal(result.thesisId, null);

    const decisions = await prisma.submissionDecision.findMany({
      where: { submissionId: submission.id },
    });

    const theses = await prisma.thesis.findMany({
      where: { sourceSubmissionId: submission.id },
    });

    assert.equal(decisions.length, 1);
    assert.equal(decisions[0]?.decision, 'REJECTED');
    assert.equal(
      decisions[0]?.note,
      'Ruang lingkup penelitian perlu diperjelas.',
    );
    assert.equal(theses.length, 0);
  });

  it('membatalkan seluruh transaksi jika pembuatan Thesis gagal', async () => {
    const student = await factory.createUser('MAHASISWA');
    const admin = await factory.createUser('ADMIN');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Sistem Informasi Pengelolaan Skripsi',
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    await startReviewSubmission(admin.id, submission.id);

    // Membuat konflik unique sourceSubmissionId secara sengaja.
    await prisma.thesis.create({
      data: {
        sourceSubmissionId: submission.id,
        studentId: student.id,
        title: submission.title,
        currentStage: 'TITLE_APPROVED',
        status: 'ACTIVE',
      },
    });

    await assert.rejects(
      reviewSubmission(admin.id, submission.id, {
        decision: 'APPROVED',
        note: 'Pengajuan disetujui.',
      }),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 409);
        assert.equal(error.code, 'SUBMISSION_ALREADY_PROCESSED');
        return true;
      },
    );

    const unchanged = await prisma.titleSubmission.findUniqueOrThrow({
      where: { id: submission.id },
    });

    const [decisions, theses, histories] = await Promise.all([
      prisma.submissionDecision.findMany({
        where: { submissionId: submission.id },
      }),
      prisma.thesis.findMany({
        where: { sourceSubmissionId: submission.id },
      }),
      prisma.thesisStageHistory.findMany({
        where: { thesisId: { in: (await prisma.thesis.findMany({
          where: { sourceSubmissionId: submission.id },
          select: { id: true },
        })).map((thesis) => thesis.id) } },
      }),
    ]);

    assert.equal(unchanged.status, 'UNDER_REVIEW');
    assert.equal(decisions.length, 0);
    assert.equal(theses.length, 1);
    assert.equal(histories.length, 0);
  });

    it('menolak ADMIN yang tidak aktif untuk memulai review dan memberi keputusan', async () => {
    const student = await factory.createUser('MAHASISWA');
    const admin = await factory.createUser('ADMIN');

    await prisma.user.update({
      where: { id: admin.id },
      data: { status: 'INACTIVE' },
    });

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Sistem Informasi Pengajuan Judul Skripsi',
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    await assert.rejects(
      startReviewSubmission(admin.id, submission.id),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 403);
        assert.equal(error.code, 'FORBIDDEN');
        return true;
      },
    );

    await assert.rejects(
      reviewSubmission(admin.id, submission.id, {
        decision: 'APPROVED',
        note: 'Judul disetujui.',
      }),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 403);
        assert.equal(error.code, 'FORBIDDEN');
        return true;
      },
    );

    const unchanged = await prisma.titleSubmission.findUniqueOrThrow({
      where: { id: submission.id },
    });

    assert.equal(unchanged.status, 'SUBMITTED');

    const decisions = await prisma.submissionDecision.findMany({
      where: { submissionId: submission.id },
    });

    assert.equal(decisions.length, 0);
  });
});

describe('Submission service: akses mahasiswa', () => {
  it('menolak mahasiswa melihat pengajuan milik mahasiswa lain', async () => {
    const studentA = await factory.createUser('MAHASISWA');
    const studentB = await factory.createUser('MAHASISWA');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: studentA.id,
        title: 'Sistem Informasi Pengelolaan Akademik',
        status: 'DRAFT',
      },
    });

    await assert.rejects(
      getStudentSubmission(studentB.id, submission.id),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, 'SUBMISSION_NOT_FOUND');
        return true;
      },
    );
  });

  it('menolak mahasiswa mengubah pengajuan milik mahasiswa lain', async () => {
    const studentA = await factory.createUser('MAHASISWA');
    const studentB = await factory.createUser('MAHASISWA');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: studentA.id,
        title: 'Sistem Informasi Pengelolaan Akademik',
        status: 'DRAFT',
      },
    });

    await assert.rejects(
      updateSubmission(studentB.id, submission.id, {
        title: 'Judul Diubah oleh Mahasiswa Lain',
      }),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, 'SUBMISSION_NOT_FOUND');
        return true;
      },
    );

    const unchanged = await prisma.titleSubmission.findUniqueOrThrow({
      where: { id: submission.id },
    });

    assert.equal(
      unchanged.title,
      'Sistem Informasi Pengelolaan Akademik',
    );
  });

  it('menolak mahasiswa membatalkan pengajuan milik mahasiswa lain', async () => {
    const studentA = await factory.createUser('MAHASISWA');
    const studentB = await factory.createUser('MAHASISWA');

    const submission = await prisma.titleSubmission.create({
      data: {
        studentId: studentA.id,
        title: 'Sistem Informasi Pengelolaan Akademik',
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    await assert.rejects(
      withdrawSubmission(studentB.id, submission.id, {
        note: 'Mencoba membatalkan pengajuan orang lain.',
      }),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, 'SUBMISSION_NOT_FOUND');
        return true;
      },
    );

    const unchanged = await prisma.titleSubmission.findUniqueOrThrow({
      where: { id: submission.id },
    });

    assert.equal(unchanged.status, 'SUBMITTED');

    const decisions = await prisma.submissionDecision.findMany({
      where: { submissionId: submission.id },
    });

    assert.equal(decisions.length, 0);
  });

  it('menolak mahasiswa mengirim pengajuan milik mahasiswa lain', async () => {
    const studentA = await factory.createUser('MAHASISWA');
    const studentB = await factory.createUser('MAHASISWA');

    const submission = await prisma.titleSubmission.create({
        data: {
        studentId: studentA.id,
        title: 'Sistem Informasi Pengelolaan Akademik',
        status: 'DRAFT',
        },
    });

    await assert.rejects(
        submitSubmission(studentB.id, submission.id),
        (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, 'SUBMISSION_NOT_FOUND');
        return true;
        },
    );

    const unchanged = await prisma.titleSubmission.findUniqueOrThrow({
        where: { id: submission.id },
    });

    assert.equal(unchanged.status, 'DRAFT');
    assert.equal(unchanged.submittedAt, null);
    });
});

describe('Submission service: daftar pengajuan ADMIN', () => {
  it('memfilter tanggal awal dan akhir secara inklusif', async () => {
    const admin = await factory.createUser('ADMIN');

    const studentBefore = await factory.createUser('MAHASISWA');
    const studentStart = await factory.createUser('MAHASISWA');
    const studentEnd = await factory.createUser('MAHASISWA');
    const studentAfter = await factory.createUser('MAHASISWA');

    const before = await prisma.titleSubmission.create({
      data: {
        studentId: studentBefore.id,
        title: 'Pengajuan Sebelum Rentang Tanggal',
        status: 'DRAFT',
        createdAt: new Date('2026-11-09T23:59:59.999Z'),
      },
    });

    const start = await prisma.titleSubmission.create({
      data: {
        studentId: studentStart.id,
        title: 'Pengajuan Pada Tanggal Awal',
        status: 'DRAFT',
        createdAt: new Date('2026-11-10T00:00:00.000Z'),
      },
    });

    const end = await prisma.titleSubmission.create({
      data: {
        studentId: studentEnd.id,
        title: 'Pengajuan Pada Tanggal Akhir',
        status: 'DRAFT',
        createdAt: new Date('2026-11-11T23:59:59.999Z'),
      },
    });

    const afterDate = await prisma.titleSubmission.create({
      data: {
        studentId: studentAfter.id,
        title: 'Pengajuan Setelah Rentang Tanggal',
        status: 'DRAFT',
        createdAt: new Date('2026-11-12T00:00:00.000Z'),
      },
    });

    const results = await listAdminSubmissions(admin.id, {
      from: '2026-11-10',
      to: '2026-11-11',
    });

    const resultIds = results.data.map((item) => item.id).sort();

    assert.deepEqual(
      resultIds,
      [start.id, end.id].sort(),
    );

    assert.equal(resultIds.includes(before.id), false);
    assert.equal(resultIds.includes(afterDate.id), false);
  });

  it('menolak filter tanggal dengan format atau rentang tidak valid', async () => {
    const admin = await factory.createUser('ADMIN');

    const invalidInputs = [
      { from: '10-11-2026' },
      { from: '2026-02-30' },
      { from: '2026-11-12', to: '2026-11-10' },
    ];

    for (const input of invalidInputs) {
      await assert.rejects(
        listAdminSubmissions(admin.id, input),
        (error: unknown) => {
          assert.ok(error instanceof AppError);
          assert.equal(error.statusCode, 400);
          assert.equal(error.code, 'VALIDATION_ERROR');
          return true;
        },
      );
    }
  });

  it('membagi daftar pengajuan ADMIN ke dalam halaman', async () => {
    const admin = await factory.createUser('ADMIN');

    const students = await Promise.all([
      factory.createUser('MAHASISWA'),
      factory.createUser('MAHASISWA'),
      factory.createUser('MAHASISWA'),
    ]);

    const titlePrefix = 'Uji Pagination SBS07';

    await Promise.all(
      students.map((student, index) =>
        prisma.titleSubmission.create({
          data: {
            studentId: student.id,
            title: `${titlePrefix} ${index + 1}`,
            status: 'DRAFT',
          },
        }),
      ),
    );

    const firstPage = await listAdminSubmissions(admin.id, {
      search: titlePrefix,
      page: 1,
      pageSize: 2,
    });

    const secondPage = await listAdminSubmissions(admin.id, {
      search: titlePrefix,
      page: 2,
      pageSize: 2,
    });

    assert.equal(firstPage.data.length, 2);
    assert.equal(firstPage.meta.page, 1);
    assert.equal(firstPage.meta.pageSize, 2);
    assert.equal(firstPage.meta.totalItems, 3);
    assert.equal(firstPage.meta.totalPages, 2);

    assert.equal(secondPage.data.length, 1);
    assert.equal(secondPage.meta.page, 2);
    assert.equal(secondPage.meta.totalItems, 3);

    const firstIds = firstPage.data.map((item) => item.id);
    const secondIds = secondPage.data.map((item) => item.id);

    assert.equal(
      firstIds.some((id) => secondIds.includes(id)),
      false,
    );
  });
});

describe('Submission service: daftar pengajuan mahasiswa', () => {
  it('membagi daftar pengajuan mahasiswa ke dalam halaman', async () => {
    const student = await factory.createUser('MAHASISWA');

    await Promise.all(
      [1, 2, 3].map((index) =>
        prisma.titleSubmission.create({
          data: {
            studentId: student.id,
            title: `Pengajuan Mahasiswa Pagination ${index}`,
            status: (
              ['DRAFT', 'REJECTED', 'WITHDRAWN'] as TitleSubmissionStatus[]
            )[index - 1]!,
          },
        }),
      ),
    );

    const firstPage = await listStudentSubmissions(student.id, {
      page: 1,
      pageSize: 2,
    });

    const secondPage = await listStudentSubmissions(student.id, {
      page: 2,
      pageSize: 2,
    });

    assert.equal(firstPage.data.length, 2);
    assert.equal(firstPage.meta.totalItems, 3);
    assert.equal(firstPage.meta.totalPages, 2);

    assert.equal(secondPage.data.length, 1);
    assert.equal(secondPage.meta.totalItems, 3);

    const firstIds = firstPage.data.map((item) => item.id);
    const secondIds = secondPage.data.map((item) => item.id);

    assert.equal(
      firstIds.some((id) => secondIds.includes(id)),
      false,
    );
  });

  it('memfilter pengajuan berdasarkan status, judul, tanggal, dan kepemilikan mahasiswa', async () => {
    const student = await factory.createUser('MAHASISWA');
    const otherStudent = await factory.createUser('MAHASISWA');

    const matchingSubmission = await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Sistem Informasi Akademik Terpadu',
        status: 'DRAFT',
        createdAt: new Date('2026-11-10T10:00:00.000Z'),
      },
    });

    await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Aplikasi Inventaris Barang',
        status: 'WITHDRAWN',
        createdAt: new Date('2026-11-10T11:00:00.000Z'),
      },
    });

    await prisma.titleSubmission.create({
      data: {
        studentId: student.id,
        title: 'Sistem Informasi Akademik Lama',
        status: 'REJECTED',
        createdAt: new Date('2026-11-10T12:00:00.000Z'),
      },
    });

    await prisma.titleSubmission.create({
      data: {
        studentId: otherStudent.id,
        title: 'Sistem Informasi Akademik Mahasiswa Lain',
        status: 'DRAFT',
        createdAt: new Date('2026-11-10T13:00:00.000Z'),
      },
    });

    const result = await listStudentSubmissions(student.id, {
      status: 'DRAFT',
      search: 'akademik',
      from: '2026-11-10',
      to: '2026-11-10',
    });

    assert.equal(result.data.length, 1);
    assert.equal(result.data[0]?.id, matchingSubmission.id);
    assert.equal(result.meta.totalItems, 1);
  });
});
