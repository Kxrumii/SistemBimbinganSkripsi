import { getPrismaClient } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/appError.js';
import { isUniqueViolation } from '../../utils/prismaErrors.js';
import { thesisScope } from '../../utils/scope.js';
import { assertThesisWritable } from '../../utils/thesisGuard.js';
import type { AssignSupervisorBody } from './supervisors.validation.js';

/**
 * Penetapan dan penggantian pembimbing utama (SBS-06, UC-04, ADR-007, CLR-002, DCR-001).
 * Satu pembimbing aktif per Thesis dijaga dua lapis: kunci baris Thesis di transaksi,
 * dan partial unique index SupervisorAssignment_one_active_per_thesis sebagai pengaman terakhir.
 */

type AuthUser = { id: string; role: UserRole };

const assignmentSelect = {
  id: true,
  thesisId: true,
  assignedAt: true,
  endedAt: true,
  supervisor: { select: { id: true, name: true, email: true } },
} satisfies Prisma.SupervisorAssignmentSelect;

function notFound(): never {
  throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
}

export async function assignSupervisor(actor: AuthUser, thesisId: string, body: AssignSupervisorBody) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      // 1. Kunci baris Thesis: dua penetapan pada skripsi yang sama berjalan bergantian
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Thesis" WHERE "id" = ${thesisId}::uuid FOR UPDATE`;
      if (locked.length === 0) notFound();
      const thesis = await tx.thesis.findUniqueOrThrow({
        where: { id: thesisId },
        select: { id: true, status: true, currentStage: true },
      });
      assertThesisWritable(thesis); // COMPLETED/CANCELLED -> 409 (DCR-001)

      // 2. Target harus DOSEN aktif. Baris dikunci agar tidak dinonaktifkan di tengah transaksi (CLR-013)
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${body.supervisorId}::uuid FOR SHARE`;
      const lecturer = await tx.user.findUnique({
        where: { id: body.supervisorId },
        select: { role: true, status: true },
      });
      if (!lecturer || lecturer.role !== 'DOSEN' || lecturer.status !== 'ACTIVE') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid: supervisorId', [
          { field: 'supervisorId', message: 'Target harus akun DOSEN yang aktif' },
        ]);
      }

      const current = await tx.supervisorAssignment.findFirst({ where: { thesisId, endedAt: null } });
      if (current?.supervisorId === body.supervisorId) {
        throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Dosen tersebut sudah menjadi pembimbing aktif');
      }

      const now = new Date();

      // 3. Penggantian: tutup assignment lama (histori tetap), alasan wajib (CLR-002)
      if (current) {
        const reason = body.endReason;
        if (reason === undefined) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid: endReason', [
            { field: 'endReason', message: 'Alasan wajib diisi saat mengganti pembimbing' },
          ]);
        }
        await tx.supervisorAssignment.update({
          where: { id: current.id },
          data: { endedAt: now, endReason: reason },
        });
      }

      // 4. Assignment baru
      const created = await tx.supervisorAssignment.create({
        data: { thesisId, supervisorId: body.supervisorId, assignedById: actor.id, assignedAt: now },
        select: assignmentSelect,
      });

      // 5. Penetapan pertama memajukan tahap (CLR-002). Penggantian tidak mengubah tahap.
      let stage = thesis.currentStage;
      if (thesis.currentStage === 'TITLE_APPROVED') {
        stage = 'SUPERVISOR_ASSIGNED';
        await tx.thesis.update({ where: { id: thesisId }, data: { currentStage: stage } });
        await tx.thesisStageHistory.create({
          data: { thesisId, actorId: actor.id, stage, sourceEvent: 'SUPERVISOR_ASSIGNED' },
        });
      }

      return { ...created, replacedAssignmentId: current?.id ?? null, thesisStage: stage };
    });
  } catch (err) {
    // Pengaman terakhir bila index partial menolak assignment aktif kedua
    if (isUniqueViolation(err)) {
      throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Pembimbing aktif baru saja berubah, muat ulang lalu coba lagi');
    }
    throw err;
  }
}

/** ADMIN: seluruh riwayat. DOSEN/MAHASISWA: hanya assignment aktif. Di luar scope: 404. */
export async function listAssignments(user: AuthUser, thesisId: string) {
  const prisma = getPrismaClient();
  const thesis = await prisma.thesis.findFirst({
    where: { id: thesisId, ...thesisScope(user) },
    select: { id: true },
  });
  if (!thesis) notFound();

  const isAdmin = user.role === 'ADMIN';
  const rows = await prisma.supervisorAssignment.findMany({
    where: { thesisId, ...(isAdmin ? {} : { endedAt: null }) },
    orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }],
    select: {
      ...assignmentSelect,
      endReason: true,
      assignedBy: { select: { id: true, name: true } },
    },
  });

  // Non-admin tidak menerima alasan penggantian maupun identitas admin penetap
  return isAdmin
    ? rows
    : rows.map((r) => ({
        id: r.id,
        thesisId: r.thesisId,
        assignedAt: r.assignedAt,
        endedAt: r.endedAt,
        supervisor: r.supervisor,
      }));
}
