import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { AppError } from '../../utils/appError.js';
import { LecturerNotesService } from '../../modules/lecturer-notes/lecturer-notes.service.js';
import {
  newPrismaClient,
  TestDataFactory,
} from './helpers.js';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);
const service = new LecturerNotesService(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

async function createScenario() {
  const admin = await factory.createUser('ADMIN', 'notes-admin');
  const lecturer = await factory.createUser('DOSEN', 'notes-lecturer');
  const { student, thesis } = await factory.createThesis();

  await prisma.supervisorAssignment.create({
    data: {
      thesisId: thesis.id,
      supervisorId: lecturer.id,
      assignedById: admin.id,
    },
  });

  return { admin, lecturer, student, thesis };
}

function assertAppError(
  action: () => Promise<unknown>,
  statusCode: number,
  code: string,
) {
  return assert.rejects(action, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, statusCode);
    assert.equal(error.code, code);
    return true;
  });
}

test('mahasiswa hanya dapat melihat catatan pada skripsinya sendiri', async () => {
  const own = await createScenario();
  const other = await createScenario();

  await prisma.lecturerNote.create({
    data: {
      thesisId: own.thesis.id,
      authorId: own.lecturer.id,
      content: 'Catatan untuk mahasiswa sendiri',
    },
  });

  const result = await service.list(
    { id: own.student.id, role: 'MAHASISWA' },
    own.thesis.id,
    { page: 1, pageSize: 20, skip: 0, take: 20 },
  );

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0]?.content, 'Catatan untuk mahasiswa sendiri');

  await assertAppError(
    () => service.list(
      { id: own.student.id, role: 'MAHASISWA' },
      other.thesis.id,
      { page: 1, pageSize: 20, skip: 0, take: 20 },
    ),
    404,
    'NOT_FOUND',
  );
});

test('dosen pembimbing aktif dapat membuat catatan pada skripsi bimbingannya', async () => {
  const scenario = await createScenario();

  const result = await service.create(
    { id: scenario.lecturer.id, role: 'DOSEN' },
    scenario.thesis.id,
    { content: 'Perbaiki bagian metodologi penelitian' },
  );

  assert.equal(result.thesisId, scenario.thesis.id);
  assert.equal(result.authorId, scenario.lecturer.id);
  assert.equal(result.content, 'Perbaiki bagian metodologi penelitian');
});

test('dosen yang bukan pembimbing aktif tidak dapat menulis catatan', async () => {
  const scenario = await createScenario();
  const otherLecturer = await factory.createUser('DOSEN', 'notes-other-lecturer');

  await assertAppError(
    () => service.create(
      { id: otherLecturer.id, role: 'DOSEN' },
      scenario.thesis.id,
      { content: 'Catatan dari dosen lain' },
    ),
    404,
    'NOT_FOUND',
  );
});

test('mahasiswa tidak dapat membuat catatan dosen', async () => {
  const scenario = await createScenario();

  await assertAppError(
    () => service.create(
      { id: scenario.student.id, role: 'MAHASISWA' },
      scenario.thesis.id,
      { content: 'Catatan mahasiswa' },
    ),
    403,
    'FORBIDDEN',
  );
});

test('catatan tidak dapat menghubungkan revisi dari skripsi lain', async () => {
  const scenario = await createScenario();
  const other = await createScenario();

  const revision = await prisma.revision.create({
    data: {
      thesisId: other.thesis.id,
      uploadedById: other.student.id,
      versionNumber: 1,
      originalFileName: 'revisi.pdf',
      storedFileName: `notes-${other.thesis.id}.pdf`,
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
    },
  });

  await assertAppError(
    () => service.create(
      { id: scenario.lecturer.id, role: 'DOSEN' },
      scenario.thesis.id,
      {
        content: 'Catatan dengan revisi lain',
        revisionId: revision.id,
      },
    ),
    404,
    'NOT_FOUND',
  );
});

test('catatan tidak dapat menghubungkan jadwal dari skripsi lain', async () => {
  const scenario = await createScenario();
  const other = await createScenario();

  const schedule = await prisma.guidanceSchedule.create({
    data: {
      thesisId: other.thesis.id,
      createdById: other.student.id,
      topic: 'Bimbingan skripsi lain',
      status: 'PENDING',
      scheduledAt: new Date('2026-12-20T08:00:00.000Z'),
    },
  });

  await assertAppError(
    () => service.create(
      { id: scenario.lecturer.id, role: 'DOSEN' },
      scenario.thesis.id,
      {
        content: 'Catatan dengan jadwal lain',
        scheduleId: schedule.id,
      },
    ),
    404,
    'NOT_FOUND',
  );
});

test('catatan koreksi tidak dapat merujuk catatan dari skripsi lain', async () => {
  const scenario = await createScenario();
  const other = await createScenario();

  const original = await prisma.lecturerNote.create({
    data: {
      thesisId: other.thesis.id,
      authorId: other.lecturer.id,
      content: 'Catatan pada skripsi lain',
    },
  });

  await assertAppError(
    () => service.create(
      { id: scenario.lecturer.id, role: 'DOSEN' },
      scenario.thesis.id,
      {
        content: 'Koreksi catatan',
        correctsNoteId: original.id,
      },
    ),
    404,
    'NOT_FOUND',
  );
});

test('skripsi yang sudah selesai tidak menerima catatan baru', async () => {
  const scenario = await createScenario();

  await prisma.thesis.update({
    where: { id: scenario.thesis.id },
    data: { status: 'COMPLETED' },
  });

  await assertAppError(
    () => service.create(
      { id: scenario.lecturer.id, role: 'DOSEN' },
      scenario.thesis.id,
      { content: 'Catatan setelah skripsi selesai' },
    ),
    409,
    'THESIS_COMPLETED',
  );
});

test('skripsi yang dibatalkan tidak menerima catatan baru', async () => {
  const scenario = await createScenario();

  await prisma.thesis.update({
    where: { id: scenario.thesis.id },
    data: { status: 'CANCELLED' },
  });

  await assertAppError(
    () => service.create(
      { id: scenario.lecturer.id, role: 'DOSEN' },
      scenario.thesis.id,
      { content: 'Catatan setelah skripsi dibatalkan' },
    ),
    409,
    'THESIS_CANCELLED',
  );
});

test('filter tanggal awal yang melewati tanggal akhir ditolak', async () => {
  const scenario = await createScenario();

  await assertAppError(
    () => service.list(
      { id: scenario.student.id, role: 'MAHASISWA' },
      scenario.thesis.id,
      {
        page: 1,
        pageSize: 20,
        skip: 0,
        take: 20,
        from: new Date('2026-12-10T00:00:00.000Z'),
        to: new Date('2026-12-05T00:00:00.000Z'),
      },
    ),
    400,
    'VALIDATION_ERROR',
  );
});
