import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import { assertConstraintViolation, newPrismaClient, TestDataFactory } from './helpers.js';

const MAX_UPLOAD_SIZE_BYTES = 10_485_760;
const PDF_MIME = 'application/pdf';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

function revisionData(thesisId: string, uploadedById: string, versionNumber: number, fileSizeBytes = 1024) {
  return {
    thesisId,
    uploadedById,
    versionNumber,
    originalFileName: `revisi-v${versionNumber}.pdf`,
    storedFileName: randomUUID(),
    mimeType: PDF_MIME,
    fileSizeBytes,
  };
}

describe('Revision: riwayat revisi berversi (ADR-003, ADR-011)', () => {
  it('menolak nomor versi ganda pada Thesis yang sama', async () => {
    const { student, thesis } = await factory.createThesis();
    await prisma.revision.create({ data: revisionData(thesis.id, student.id, 1) });
    await assertConstraintViolation(
      prisma.revision.create({ data: revisionData(thesis.id, student.id, 1) }),
      'Revision_thesisId_versionNumber_key',
    );
    await prisma.revision.create({ data: revisionData(thesis.id, student.id, 2) });
    assert.equal(await prisma.revision.count({ where: { thesisId: thesis.id } }), 2);
  });

  it('menolak nama file penyimpanan yang sama', async () => {
    const { student, thesis } = await factory.createThesis();
    const first = await prisma.revision.create({ data: revisionData(thesis.id, student.id, 1) });
    await assertConstraintViolation(
      prisma.revision.create({ data: { ...revisionData(thesis.id, student.id, 2), storedFileName: first.storedFileName } }),
      'Revision_storedFileName_key',
    );
  });

  it('membatasi ukuran file 1 sampai 10.485.760 byte', async () => {
    const { student, thesis } = await factory.createThesis();
    await assertConstraintViolation(
      prisma.revision.create({ data: revisionData(thesis.id, student.id, 1, 0) }),
      'Revision_fileSizeBytes_range',
    );
    await assertConstraintViolation(
      prisma.revision.create({ data: revisionData(thesis.id, student.id, 1, MAX_UPLOAD_SIZE_BYTES + 1) }),
      'Revision_fileSizeBytes_range',
    );
    const atLimit = await prisma.revision.create({ data: revisionData(thesis.id, student.id, 1, MAX_UPLOAD_SIZE_BYTES) });
    assert.equal(atLimit.fileSizeBytes, MAX_UPLOAD_SIZE_BYTES);
  });

  it('menolak nomor versi di bawah 1', async () => {
    const { student, thesis } = await factory.createThesis();
    await assertConstraintViolation(
      prisma.revision.create({ data: revisionData(thesis.id, student.id, 0) }),
      'Revision_versionNumber_positive',
    );
  });
});

describe('LecturerNote: catatan dosen append-only (ADR-010)', () => {
  it('catatan koreksi merujuk catatan lama tanpa mengubah isinya', async () => {
    const dosen = await factory.createUser('DOSEN');
    const { thesis } = await factory.createThesis();
    const original = await prisma.lecturerNote.create({
      data: { thesisId: thesis.id, authorId: dosen.id, content: 'Catatan awal' },
    });
    const correction = await prisma.lecturerNote.create({
      data: { thesisId: thesis.id, authorId: dosen.id, correctsNoteId: original.id, content: 'Koreksi catatan awal' },
    });

    const reloaded = await prisma.lecturerNote.findUniqueOrThrow({
      where: { id: original.id },
      include: { corrections: true },
    });
    assert.equal(reloaded.content, 'Catatan awal');
    assert.deepEqual(
      reloaded.corrections.map((note) => note.id),
      [correction.id],
    );
  });

  it('menolak catatan yang mengoreksi dirinya sendiri', async () => {
    const dosen = await factory.createUser('DOSEN');
    const { thesis } = await factory.createThesis();
    const noteId = randomUUID();
    await assertConstraintViolation(
      prisma.lecturerNote.create({
        data: { id: noteId, thesisId: thesis.id, authorId: dosen.id, correctsNoteId: noteId, content: 'Tidak valid' },
      }),
      'LecturerNote_not_self_correction',
    );
  });
});

describe('Allowlist nilai event dan tahap (CLR-006)', () => {
  it('menolak eventType dan status jadwal di luar allowlist', async () => {
    const { student, thesis } = await factory.createThesis();
    const schedule = await prisma.guidanceSchedule.create({
      data: { thesisId: thesis.id, createdById: student.id, scheduledAt: new Date(), topic: 'Topik test', status: 'PENDING' },
    });
    await prisma.guidanceScheduleEvent.create({
      data: { scheduleId: schedule.id, actorId: student.id, eventType: 'CREATED', newStatus: 'PENDING' },
    });
    await assertConstraintViolation(
      prisma.guidanceScheduleEvent.create({
        data: { scheduleId: schedule.id, actorId: student.id, eventType: 'EDITED' },
      }),
      'GuidanceScheduleEvent_eventType_allowed',
    );
    await assertConstraintViolation(
      prisma.guidanceScheduleEvent.create({
        data: { scheduleId: schedule.id, actorId: student.id, eventType: 'CONFIRMED', newStatus: 'APPROVED' },
      }),
      'GuidanceScheduleEvent_status_values_allowed',
    );
  });

  it('menolak sourceEvent tahap di luar allowlist', async () => {
    const { thesis } = await factory.createThesis();
    await prisma.thesisStageHistory.create({
      data: { thesisId: thesis.id, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED' },
    });
    await assertConstraintViolation(
      prisma.thesisStageHistory.create({
        data: { thesisId: thesis.id, stage: 'COMPLETED', sourceEvent: 'MANUAL_PERCENTAGE_UPDATE' },
      }),
      'ThesisStageHistory_sourceEvent_allowed',
    );
  });
});
