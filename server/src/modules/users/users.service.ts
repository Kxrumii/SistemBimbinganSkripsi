import { getPrismaClient } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UserRole, UserStatus } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/appError.js';
import { hashPassword } from '../../utils/auth.js';
import { isUniqueViolation } from '../../utils/prismaErrors.js';
import { listMeta, type ListQuery } from '../../utils/query.js';
import type { CreateUserBody, UpdateUserBody } from './users.validation.js';
import { identityNumberError } from './identityNumber.js';

/**
 * Kelola pengguna (SBS-06, UC-02). Semua endpoint khusus ADMIN (dijaga di route).
 * DELETE = menonaktifkan, baris tidak pernah dihapus agar histori akademik utuh.
 * CLR-017: akun admin dikelola di luar aplikasi. Admin hanya dapat mengubah akunnya sendiri,
 * role admin tidak dapat diberikan atau dicabut, dan akun nonaktif dapat diaktifkan kembali.
 */

type Tx = Prisma.TransactionClient;
type Actor = { id: string; sessionId: string };

/** passwordHash tidak pernah ikut respons. */
const publicSelect = {
  id: true,
  name: true,
  email: true,
  identityNumber: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

function notFound(): never {
  throw new AppError(404, 'NOT_FOUND', 'Pengguna tidak ditemukan');
}

function invalidTransition(message: string): never {
  throw new AppError(409, 'INVALID_STATE_TRANSITION', message);
}

/** CLR-017: akun admin lain hanya dikelola lewat CLI pengelola sistem. */
function rejectOtherAdmin(actor: Actor, id: string, role: UserRole): void {
  if (role === 'ADMIN' && id !== actor.id) invalidTransition('Akun admin lain tidak dapat diubah lewat aplikasi');
}

/** Kunci baris User agar pembuatan data akademik dan perubahan akun berjalan bergantian. */
async function lockUser(tx: Tx, id: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "User" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (rows.length === 0) notFound();
}

/** Jumlah seluruh data akademik yang terkait akun (CLR-007). Sesi login tidak dihitung. */
async function countAcademicRecords(tx: Tx, id: string): Promise<number> {
  const row = await tx.user.findUniqueOrThrow({
    where: { id },
    select: {
      _count: {
        select: {
          titleSubmissions: true,
          submissionDecisions: true,
          theses: true,
          supervisedAssignments: true,
          createdAssignments: true,
          createdGuidanceSchedules: true,
          guidanceScheduleEvents: true,
          uploadedRevisions: true,
          authoredLecturerNotes: true,
          triggeredStageHistories: true,
        },
      },
    },
  });
  return Object.values(row._count).reduce((sum, n) => sum + n, 0);
}

/** Mengubah pelanggaran unique database menjadi error kontrak. */
async function translateConflict(
  err: unknown,
  email: string | undefined,
  identityNumber: string | null | undefined,
  exceptId?: string,
): Promise<unknown> {
  if (!isUniqueViolation(err)) return err;
  const prisma = getPrismaClient();
  const notSelf = exceptId ? { NOT: { id: exceptId } } : {};
  if (email && (await prisma.user.findFirst({ where: { email, ...notSelf }, select: { id: true } }))) {
    return new AppError(409, 'EMAIL_ALREADY_USED', 'Email sudah terdaftar');
  }
  if (
    identityNumber &&
    (await prisma.user.findFirst({ where: { identityNumber, ...notSelf }, select: { id: true } }))
  ) {
    return new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid: identityNumber', [
      { field: 'identityNumber', message: 'Nomor identitas sudah digunakan' },
    ]);
  }
  return err;
}

export async function listUsers(query: ListQuery) {
  const prisma = getPrismaClient();
  const role = query.filters['role'] as UserRole | undefined;
  const status = query.filters['status'] as UserStatus | undefined;
  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { email: { contains: query.q, mode: 'insensitive' } },
            { identityNumber: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const [items, totalItems] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: query.skip,
      take: query.take,
      select: publicSelect,
    }),
    prisma.user.count({ where }),
  ]);
  return { items, meta: listMeta(query, totalItems) };
}

export async function getUser(id: string) {
  const user = await getPrismaClient().user.findUnique({ where: { id }, select: publicSelect });
  if (!user) notFound();
  return user;
}

export async function createUser(body: CreateUserBody) {
  const passwordHash = await hashPassword(body.password);
  try {
    return await getPrismaClient().user.create({
      data: {
        name: body.name,
        email: body.email,
        identityNumber: body.identityNumber ?? null,
        role: body.role,
        passwordHash,
        status: 'ACTIVE',
      },
      select: publicSelect,
    });
  } catch (err) {
    throw await translateConflict(err, body.email, body.identityNumber);
  }
}

export async function updateUser(actor: Actor, id: string, body: UpdateUserBody) {
  const prisma = getPrismaClient();
  const passwordHash = body.password === undefined ? undefined : await hashPassword(body.password);
  const data: Prisma.UserUpdateInput = {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.email !== undefined ? { email: body.email } : {}),
    ...(body.identityNumber !== undefined ? { identityNumber: body.identityNumber } : {}),
    ...(body.role !== undefined ? { role: body.role } : {}),
    ...(passwordHash !== undefined ? { passwordHash } : {}),
  };

  try {
    return await prisma.$transaction(async (tx) => {
      await lockUser(tx, id);
      const current = await tx.user.findUniqueOrThrow({ where: { id }, select: { role: true, identityNumber: true } });
      rejectOtherAdmin(actor, id, current.role);

      // CLR-007: role hanya boleh berubah bila akun belum punya data akademik
      if (body.role !== undefined && body.role !== current.role) {
        if (id === actor.id) invalidTransition('Admin tidak dapat mengubah role akunnya sendiri');
        // CLR-017: role admin tidak diberikan maupun dicabut lewat aplikasi
        if (body.role === 'ADMIN' || current.role === 'ADMIN') {
          invalidTransition('Role admin tidak dapat diberikan atau dicabut lewat aplikasi');
        }
        if ((await countAcademicRecords(tx, id)) > 0) {
          invalidTransition('Role tidak dapat diubah karena akun sudah memiliki data akademik');
        }
      }

      // CLR-015: nomor identitas diperiksa ulang bila role atau nomornya berubah
      if (body.role !== undefined || body.identityNumber !== undefined) {
        const role = body.role ?? current.role;
        const identityNumber = body.identityNumber !== undefined ? body.identityNumber : current.identityNumber;
        const message = identityNumberError(role, identityNumber);
        if (message) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid: identityNumber', [
            { field: 'identityNumber', message },
          ]);
        }
      }

      const user = await tx.user.update({ where: { id }, data, select: publicSelect });

      // Ganti password: paksa login ulang (sesi admin yang sedang dipakai tetap hidup)
      if (passwordHash !== undefined) {
        await tx.authSession.updateMany({
          where: { userId: id, revokedAt: null, ...(id === actor.id ? { id: { not: actor.sessionId } } : {}) },
          data: { revokedAt: new Date() },
        });
      }
      return user;
    });
  } catch (err) {
    throw await translateConflict(err, body.email, body.identityNumber, id);
  }
}

/** DELETE /users/:id: menonaktifkan akun dan mencabut semua sesinya (CLR-013). */
export async function deactivateUser(actor: Actor, id: string) {
  if (id === actor.id) invalidTransition('Admin tidak dapat menonaktifkan akunnya sendiri');

  return getPrismaClient().$transaction(async (tx) => {
    await lockUser(tx, id);
    const user = await tx.user.findUniqueOrThrow({ where: { id }, select: { role: true, status: true } });
    rejectOtherAdmin(actor, id, user.role);

    if (user.status === 'ACTIVE') {
      if (user.role === 'DOSEN') {
        const supervised = await tx.supervisorAssignment.count({
          where: { supervisorId: id, endedAt: null, thesis: { status: 'ACTIVE' } },
        });
        if (supervised > 0) invalidTransition('Dosen masih menjadi pembimbing aktif pada skripsi yang berjalan');
      }
      if (user.role === 'MAHASISWA') {
        const active = await tx.thesis.count({ where: { studentId: id, status: 'ACTIVE' } });
        if (active > 0) invalidTransition('Mahasiswa masih memiliki skripsi yang berjalan');
      }
    }

    const updated = await tx.user.update({ where: { id }, data: { status: 'INACTIVE' }, select: publicSelect });
    await tx.authSession.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return updated;
  });
}

/**
 * POST /users/:id/activate: mengaktifkan kembali akun nonaktif (CLR-017).
 * Idempoten: akun yang sudah aktif dikembalikan apa adanya. Sesi lama tetap dicabut,
 * jadi pengguna login ulang. Nomor identitas tidak diperiksa ulang (CLR-015).
 */
export async function activateUser(actor: Actor, id: string) {
  return getPrismaClient().$transaction(async (tx) => {
    await lockUser(tx, id);
    const user = await tx.user.findUniqueOrThrow({ where: { id }, select: { role: true, status: true } });
    rejectOtherAdmin(actor, id, user.role);
    if (user.status === 'ACTIVE') return tx.user.findUniqueOrThrow({ where: { id }, select: publicSelect });
    return tx.user.update({ where: { id }, data: { status: 'ACTIVE' }, select: publicSelect });
  });
}
