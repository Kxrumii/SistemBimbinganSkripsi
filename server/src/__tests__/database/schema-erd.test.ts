import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { newPrismaClient } from './helpers.js';

/**
 * Membuktikan struktur database hasil migration sama persis dengan ERD baseline v1.0
 * (docs/design/baseline-v1.0/erd.drawio) ditambah DCR-001 (v1.1, database/erd.md).
 */

const ERD_V1_0_COLUMNS: Record<string, string[]> = {
  User: ['id', 'name', 'email', 'identityNumber', 'passwordHash', 'role', 'status', 'createdAt', 'updatedAt'],
  AuthSession: ['id', 'userId', 'tokenId', 'expiresAt', 'revokedAt', 'createdAt'],
  TitleSubmission: ['id', 'studentId', 'title', 'abstract', 'status', 'submittedAt', 'createdAt', 'updatedAt'],
  SubmissionDecision: ['id', 'submissionId', 'actorId', 'decision', 'note', 'createdAt'],
  Thesis: ['id', 'sourceSubmissionId', 'studentId', 'title', 'currentStage', 'status', 'createdAt', 'updatedAt'],
  SupervisorAssignment: ['id', 'thesisId', 'supervisorId', 'assignedById', 'assignedAt', 'endedAt', 'endReason'],
  GuidanceSchedule: [
    'id',
    'thesisId',
    'createdById',
    'scheduledAt',
    'proposedAt',
    'topic',
    'locationOrLink',
    'status',
    'createdAt',
    'updatedAt',
  ],
  GuidanceScheduleEvent: [
    'id',
    'scheduleId',
    'actorId',
    'eventType',
    'previousStatus',
    'newStatus',
    'reason',
    'oldTime',
    'proposedTime',
    'createdAt',
  ],
  Revision: [
    'id',
    'thesisId',
    'uploadedById',
    'versionNumber',
    'originalFileName',
    'storedFileName',
    'mimeType',
    'fileSizeBytes',
    'summaryOfChanges',
    'uploadedAt',
  ],
  LecturerNote: ['id', 'thesisId', 'authorId', 'revisionId', 'scheduleId', 'correctsNoteId', 'content', 'createdAt'],
  ThesisStageHistory: ['id', 'thesisId', 'actorId', 'stage', 'sourceEvent', 'note', 'changedAt'],
};

const ERD_V1_0_ENUMS: Record<string, string[]> = {
  UserRole: ['ADMIN', 'DOSEN', 'MAHASISWA'],
  UserStatus: ['ACTIVE', 'INACTIVE'],
  TitleSubmissionStatus: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN'],
  SubmissionDecisionType: ['APPROVED', 'REJECTED', 'WITHDRAWN'],
  ThesisStage: ['TITLE_APPROVED', 'SUPERVISOR_ASSIGNED', 'GUIDANCE_IN_PROGRESS', 'REVISION_IN_PROGRESS', 'COMPLETED'],
  ThesisStatus: ['ACTIVE', 'COMPLETED', 'CANCELLED'], // CANCELLED: DCR-001
  GuidanceScheduleStatus: ['PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'],
};

const prisma = newPrismaClient();

after(async () => {
  await prisma.$disconnect();
});

describe('struktur database sesuai ERD v1.1 (baseline v1.0 + DCR-001)', () => {
  it('memiliki tepat 11 tabel aplikasi sesuai ERD', async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'
      ORDER BY table_name`;
    assert.deepEqual(
      rows.map((row) => row.table_name),
      Object.keys(ERD_V1_0_COLUMNS).sort(),
    );
  });

  it('setiap tabel memiliki kolom yang sama persis dan berurutan sesuai ERD', async () => {
    for (const [table, expectedColumns] of Object.entries(ERD_V1_0_COLUMNS)) {
      const rows = await prisma.$queryRaw<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = ${table}
        ORDER BY ordinal_position`;
      assert.deepEqual(
        rows.map((row) => row.column_name),
        expectedColumns,
        `Kolom tabel ${table} berbeda dari ERD v1.0`,
      );
    }
  });

  it('setiap enum memiliki nilai yang sama persis sesuai ERD', async () => {
    for (const [enumName, expectedValues] of Object.entries(ERD_V1_0_ENUMS)) {
      const rows = await prisma.$queryRaw<{ value: string }[]>`
        SELECT e.enumlabel AS value FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = ${enumName}
        ORDER BY e.enumsortorder`;
      assert.deepEqual(
        rows.map((row) => row.value),
        expectedValues,
        `Nilai enum ${enumName} berbeda dari ERD v1.1`,
      );
    }
  });

  it('memiliki partial unique index untuk satu pengajuan aktif, satu pembimbing aktif, dan satu skripsi aktif', async () => {
    const rows = await prisma.$queryRaw<{ indexname: string; indexdef: string }[]>`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = current_schema()
        AND indexname IN (
          'TitleSubmission_one_active_per_student',
          'SupervisorAssignment_one_active_per_thesis',
          'Thesis_one_open_per_student'
        )
      ORDER BY indexname`;
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.match(row.indexdef, /^CREATE UNIQUE INDEX .* WHERE /);
    }
  });

  it('memiliki seluruh CHECK constraint yang dirancang', async () => {
    const rows = await prisma.$queryRaw<{ conname: string }[]>`
      SELECT c.conname FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE c.contype = 'c' AND n.nspname = current_schema()
      ORDER BY c.conname`;
    assert.deepEqual(
      rows.map((row) => row.conname),
      [
        'GuidanceScheduleEvent_eventType_allowed',
        'GuidanceScheduleEvent_status_values_allowed',
        'LecturerNote_not_self_correction',
        'Revision_fileSizeBytes_range',
        'Revision_versionNumber_positive',
        'ThesisStageHistory_sourceEvent_allowed',
      ],
    );
  });

  it('seluruh foreign key memakai ON DELETE RESTRICT agar riwayat tidak terhapus berantai', async () => {
    const rows = await prisma.$queryRaw<{ conname: string; confdeltype: string }[]>`
      SELECT c.conname, c.confdeltype::text AS confdeltype FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE c.contype = 'f' AND n.nspname = current_schema()`;
    assert.equal(rows.length, 22);
    for (const row of rows) {
      assert.equal(row.confdeltype, 'r', `Foreign key ${row.conname} harus ON DELETE RESTRICT`);
    }
  });
});
