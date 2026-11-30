import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPrismaClient } from '../../database/prisma.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import type { UserRole } from '../../generated/prisma/enums.js';

/**
 * Helper untuk test integritas database. Semua test memakai PostgreSQL nyata (bukan mock).
 * Data test memakai domain `test.example.test` dan UUID acak supaya tidak bentrok dengan seed
 * maupun file test lain yang berjalan paralel. Data dibersihkan lewat `cleanup()`.
 */

export const TEST_EMAIL_DOMAIN = 'test.example.test';

export function newPrismaClient(): PrismaClient {
  return createPrismaClient();
}

/**
 * Memastikan operasi ditolak database karena constraint tertentu (unique, foreign key, atau check).
 */
export async function assertConstraintViolation(operation: Promise<unknown>, constraintName: string): Promise<void> {
  await assert.rejects(operation, (error: unknown) => {
    assert.ok(
      error instanceof Prisma.PrismaClientKnownRequestError,
      `Expected PrismaClientKnownRequestError, got ${String(error)}`,
    );
    assert.ok(
      error.message.includes(constraintName),
      `Expected violation of "${constraintName}", got: ${error.message}`,
    );
    return true;
  });
}

export class TestDataFactory {
  private readonly userIds = new Set<string>();

  constructor(private readonly prisma: PrismaClient) {}

  async createUser(role: UserRole, label = role.toLowerCase()) {
    const id = randomUUID();
    this.userIds.add(id);
    return this.prisma.user.create({
      data: {
        id,
        name: `Test ${label}`,
        email: `${label}-${id}@${TEST_EMAIL_DOMAIN}`,
        passwordHash: 'not-a-real-hash',
        role,
        status: 'ACTIVE',
      },
    });
  }

  /** Membuat mahasiswa + pengajuan APPROVED + Thesis aktif. */
  async createThesis() {
    const student = await this.createUser('MAHASISWA');
    const submission = await this.prisma.titleSubmission.create({
      data: { studentId: student.id, title: `Judul test ${student.id}`, status: 'APPROVED', submittedAt: new Date() },
    });
    const thesis = await this.prisma.thesis.create({
      data: {
        sourceSubmissionId: submission.id,
        studentId: student.id,
        title: submission.title,
        currentStage: 'TITLE_APPROVED',
        status: 'ACTIVE',
      },
    });
    return { student, submission, thesis };
  }

  /** Menghapus seluruh data yang dibuat factory ini, urut dari tabel anak ke induk. */
  async cleanup(): Promise<void> {
    const userIds = [...this.userIds];
    if (userIds.length === 0) {
      return;
    }
    const prisma = this.prisma;
    const theses = await prisma.thesis.findMany({ where: { studentId: { in: userIds } }, select: { id: true } });
    const thesisIds = theses.map((thesis) => thesis.id);

    await prisma.lecturerNote.deleteMany({ where: { thesisId: { in: thesisIds }, correctsNoteId: { not: null } } });
    await prisma.lecturerNote.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await prisma.revision.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await prisma.guidanceScheduleEvent.deleteMany({ where: { schedule: { thesisId: { in: thesisIds } } } });
    await prisma.guidanceSchedule.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await prisma.thesisStageHistory.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await prisma.supervisorAssignment.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await prisma.thesis.deleteMany({ where: { id: { in: thesisIds } } });
    await prisma.submissionDecision.deleteMany({ where: { submission: { studentId: { in: userIds } } } });
    await prisma.titleSubmission.deleteMany({ where: { studentId: { in: userIds } } });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    this.userIds.clear();
  }
}
