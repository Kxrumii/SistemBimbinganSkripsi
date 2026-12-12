import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import { cleanup, loginAs, makeThesis, makeUser } from './auth-helpers.js';

const prisma = getPrismaClient();
const suffix = `.sbs10-${randomUUID()}@test.example.test`;
const ORIGIN = loadEnv().clientOrigin;
const BASE = '/api/v1';

type User = Awaited<ReturnType<typeof makeUser>>;
type Session = Awaited<ReturnType<typeof loginAs>>;

let app: ReturnType<typeof createApp>;
let admin: User;
let supervisor: User;
let student: User;
let sessions: Record<
  'student' | 'otherStudent' | 'supervisor' | 'otherLecturer' | 'formerSupervisor' | 'admin',
  Session
>;
let thesisId = '';
let otherThesisId = '';
let completedThesisId = '';
let cancelledThesisId = '';
let revisionId = '';
let scheduleId = '';
let foreignRevisionId = '';
let foreignScheduleId = '';
let foreignNoteId = '';

function notesUrl(id: string) {
  return `${BASE}/theses/${id}/notes`;
}

function postNote(session: Session, id: string, body: Record<string, unknown>) {
  return session.agent
    .post(notesUrl(id))
    .set('Origin', ORIGIN)
    .set('X-CSRF-Token', session.csrf)
    .send(body);
}

async function makeSupervisedThesis(owner: User, title: string) {
  const thesis = await makeThesis(owner.id, title);
  await prisma.supervisorAssignment.create({
    data: { thesisId: thesis.id, supervisorId: supervisor.id, assignedById: admin.id },
  });
  return thesis.id;
}

async function makeRevision(id: string, uploader: User) {
  const revision = await prisma.revision.create({
    data: {
      thesisId: id,
      uploadedById: uploader.id,
      versionNumber: 1,
      originalFileName: 'bab-1.pdf',
      storedFileName: `${randomUUID()}.pdf`,
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
    },
  });
  return revision.id;
}

async function makeSchedule(id: string) {
  const schedule = await prisma.guidanceSchedule.create({
    data: {
      thesisId: id,
      createdById: supervisor.id,
      scheduledAt: new Date('2026-12-15T03:00:00.000Z'),
      topic: 'Pembahasan BAB I',
      status: 'CONFIRMED',
    },
  });
  return schedule.id;
}

before(async () => {
  app = createApp(loadEnv());

  admin = await makeUser(suffix, 'admin-sbs10', 'ADMIN');
  supervisor = await makeUser(suffix, 'dosen-sbs10', 'DOSEN');
  const otherLecturer = await makeUser(suffix, 'dosen-lain-sbs10', 'DOSEN');
  const formerSupervisor = await makeUser(suffix, 'dosen-mantan-sbs10', 'DOSEN');
  student = await makeUser(suffix, 'mhs-sbs10', 'MAHASISWA');
  const otherStudent = await makeUser(suffix, 'mhs-lain-sbs10', 'MAHASISWA');
  const completedStudent = await makeUser(suffix, 'mhs-selesai-sbs10', 'MAHASISWA');
  const cancelledStudent = await makeUser(suffix, 'mhs-batal-sbs10', 'MAHASISWA');

  thesisId = await makeSupervisedThesis(student, 'Skripsi Catatan SBS-10');
  // Mantan pembimbing: assignment lama sudah ditutup sebelum pembimbing sekarang.
  await prisma.supervisorAssignment.create({
    data: {
      thesisId,
      supervisorId: formerSupervisor.id,
      assignedById: admin.id,
      assignedAt: new Date('2026-11-01T00:00:00.000Z'),
      endedAt: new Date('2026-11-20T00:00:00.000Z'),
      endReason: 'Pembimbing diganti',
    },
  });
  otherThesisId = await makeSupervisedThesis(otherStudent, 'Skripsi Lain SBS-10');
  completedThesisId = await makeSupervisedThesis(completedStudent, 'Skripsi Selesai SBS-10');
  cancelledThesisId = await makeSupervisedThesis(cancelledStudent, 'Skripsi Dihentikan SBS-10');

  revisionId = await makeRevision(thesisId, student);
  scheduleId = await makeSchedule(thesisId);
  foreignRevisionId = await makeRevision(otherThesisId, otherStudent);
  foreignScheduleId = await makeSchedule(otherThesisId);
  foreignNoteId = (
    await prisma.lecturerNote.create({
      data: { thesisId: otherThesisId, authorId: supervisor.id, content: 'Catatan skripsi lain' },
    })
  ).id;

  // Catatan lama dibuat sebelum skripsi ditutup, lalu status diubah.
  await prisma.lecturerNote.create({
    data: { thesisId: completedThesisId, authorId: supervisor.id, content: 'Catatan sebelum selesai' },
  });
  await prisma.thesis.update({
    where: { id: completedThesisId },
    data: { status: 'COMPLETED' },
  });
  await prisma.thesis.update({
    where: { id: cancelledThesisId },
    data: { status: 'CANCELLED' },
  });

  sessions = {
    student: await loginAs(app, ORIGIN, student.email),
    otherStudent: await loginAs(app, ORIGIN, otherStudent.email),
    supervisor: await loginAs(app, ORIGIN, supervisor.email),
    otherLecturer: await loginAs(app, ORIGIN, otherLecturer.email),
    formerSupervisor: await loginAs(app, ORIGIN, formerSupervisor.email),
    admin: await loginAs(app, ORIGIN, admin.email),
  };
  for (const [name, session] of Object.entries(sessions)) {
    assert.equal(session.res.status, 200, `Login ${name} harus berhasil`);
  }
});

after(async () => {
  await cleanup(suffix);
});

describe('SBS-10 HTTP integration PostgreSQL', () => {
  it('F6-01, RBAC-06, CLR-002, CLR-009: dosen pembimbing menulis catatan dan koreksi tanpa mengubah catatan asli, tahap, atau aktivitas', async () => {
    const thesisBefore = await prisma.thesis.findUniqueOrThrow({ where: { id: thesisId } });
    const historyBefore = await prisma.thesisStageHistory.count({ where: { thesisId } });
    const detailBefore = await sessions.admin.agent.get(`${BASE}/theses/${thesisId}`);
    assert.equal(detailBefore.status, 200);

    const created = await postNote(sessions.supervisor, thesisId, {
      content: '  Perbaiki rumusan masalah pada BAB I.  ',
      revisionId,
      scheduleId,
      authorId: admin.id,
      thesisId: otherThesisId,
      createdAt: '2020-01-01T00:00:00.000Z',
    });
    assert.equal(created.status, 201);
    const note = created.body.data;
    assert.equal(note.content, 'Perbaiki rumusan masalah pada BAB I.');
    assert.equal(note.thesisId, thesisId, 'thesisId di body diabaikan');
    assert.equal(note.authorId, supervisor.id, 'authorId diambil dari sesi');
    assert.equal(note.author.name, supervisor.name);
    assert.deepEqual(note.revision, { id: revisionId, versionNumber: 1, originalFileName: 'bab-1.pdf' });
    assert.equal(note.schedule.id, scheduleId);
    assert.equal(note.correctsNote, null);
    assert.ok(new Date(note.createdAt).getFullYear() >= 2026, 'createdAt dari server');

    const original = await prisma.lecturerNote.findUniqueOrThrow({ where: { id: note.id } });

    const correction = await postNote(sessions.supervisor, thesisId, {
      content: 'Koreksi: yang perlu diperbaiki adalah tujuan penelitian.',
      correctsNoteId: note.id,
    });
    assert.equal(correction.status, 201);
    assert.equal(correction.body.data.correctsNoteId, note.id);
    assert.equal(correction.body.data.correctsNote.content, 'Perbaiki rumusan masalah pada BAB I.');

    const originalAfter = await prisma.lecturerNote.findUniqueOrThrow({ where: { id: note.id } });
    assert.deepEqual(originalAfter, original, 'Catatan asli tetap utuh');

    const list = await sessions.student.agent.get(notesUrl(thesisId));
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.meta, { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 });
    assert.deepEqual(
      list.body.data.map((item: { id: string }) => item.id),
      [correction.body.data.id, note.id],
      'Urut terbaru lebih dulu',
    );
    assert.deepEqual(Object.keys(list.body.data[0]).sort(), Object.keys(correction.body.data).sort());

    const thesisAfter = await prisma.thesis.findUniqueOrThrow({ where: { id: thesisId } });
    assert.equal(thesisAfter.currentStage, thesisBefore.currentStage);
    assert.equal(await prisma.thesisStageHistory.count({ where: { thesisId } }), historyBefore);

    const detailAfter = await sessions.admin.agent.get(`${BASE}/theses/${thesisId}`);
    assert.equal(detailAfter.body.data.lastActivityAt, detailBefore.body.data.lastActivityAt);
  });

  it('DCR-002: satu koreksi per catatan, ralat berikutnya merujuk koreksi terbaru', async () => {
    const chainStudent = await makeUser(suffix, 'mhs-rantai', 'MAHASISWA');
    const chainThesisId = await makeSupervisedThesis(chainStudent, 'Skripsi Rantai Koreksi');
    const first = await postNote(sessions.supervisor, chainThesisId, { content: 'Catatan A' });
    assert.equal(first.status, 201);
    assert.equal(first.body.data.latestCorrection, null);

    const b = await postNote(sessions.supervisor, chainThesisId, { content: 'Koreksi B', correctsNoteId: first.body.data.id });
    assert.equal(b.status, 201);

    const again = await postNote(sessions.supervisor, chainThesisId, { content: 'Koreksi ganda', correctsNoteId: first.body.data.id });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'NOTE_ALREADY_CORRECTED');

    const c = await postNote(sessions.supervisor, chainThesisId, { content: 'Ralat C', correctsNoteId: b.body.data.id });
    assert.equal(c.status, 201, 'Ralat atas koreksi diterima');

    // Halaman 2 hanya memuat A (terlama): ujung rantai tetap C walau C di halaman lain.
    const page2 = await sessions.supervisor.agent.get(`${notesUrl(chainThesisId)}?pageSize=2&page=2`);
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data[0].id, first.body.data.id);
    assert.equal(page2.body.data[0].latestCorrection.id, c.body.data.id);
    assert.equal(page2.body.data[0].latestCorrection.content, 'Ralat C');
    assert.deepEqual(
      Object.keys(page2.body.data[0].latestCorrection).sort(),
      ['content', 'createdAt', 'id', 'revisionId', 'scheduleId'],
    );

    const page1 = await sessions.supervisor.agent.get(`${notesUrl(chainThesisId)}?pageSize=2&page=1`);
    const byId = new Map(page1.body.data.map((item: { id: string }) => [item.id, item]));
    assert.equal((byId.get(c.body.data.id) as { latestCorrection: unknown }).latestCorrection, null);
    assert.equal(
      (byId.get(b.body.data.id) as { latestCorrection: { id: string } }).latestCorrection.id,
      c.body.data.id,
    );

    // Dua koreksi bersamaan atas catatan yang sama: tepat satu diterima.
    const target = await postNote(sessions.supervisor, chainThesisId, { content: 'Catatan D' });
    const racing = await Promise.all(
      [1, 2, 3].map((n) =>
        postNote(sessions.supervisor, chainThesisId, { content: `Koreksi bersamaan ${n}`, correctsNoteId: target.body.data.id }),
      ),
    );
    assert.deepEqual(racing.map((res) => res.status).sort(), [201, 409, 409]);
    for (const res of racing.filter((item) => item.status === 409)) {
      assert.equal(res.body.error.code, 'NOTE_ALREADY_CORRECTED');
    }
    assert.equal(await prisma.lecturerNote.count({ where: { correctsNoteId: target.body.data.id } }), 1);
  });

  it('F6-02: tidak ada route PATCH, PUT, atau DELETE untuk catatan', async () => {
    const note = await prisma.lecturerNote.findFirstOrThrow({ where: { thesisId } });
    for (const method of ['patch', 'put', 'delete'] as const) {
      for (const url of [notesUrl(thesisId), `${notesUrl(thesisId)}/${note.id}`, `${BASE}/notes/${note.id}`]) {
        const response = await sessions.supervisor.agent[method](url)
          .set('Origin', ORIGIN)
          .set('X-CSRF-Token', sessions.supervisor.csrf)
          .send({ content: 'Diubah diam-diam' });
        assert.equal(response.status, 404, `${method.toUpperCase()} ${url}`);
      }
    }
    const unchanged = await prisma.lecturerNote.findUniqueOrThrow({ where: { id: note.id } });
    assert.equal(unchanged.content, note.content);
  });

  it('F6-03, RBAC-04, RBAC-07: hanya pembimbing aktif menulis; baca sesuai scope', async () => {
    const body = { content: 'Catatan tidak sah' };
    const before = await prisma.lecturerNote.count({ where: { thesisId } });

    for (const [name, status] of [
      ['student', 403],
      ['admin', 403],
      ['otherLecturer', 404],
      ['formerSupervisor', 404],
    ] as const) {
      const response = await postNote(sessions[name], thesisId, body);
      assert.equal(response.status, status, `POST oleh ${name}`);
    }
    assert.equal(await prisma.lecturerNote.count({ where: { thesisId } }), before);

    for (const [name, status] of [
      ['student', 200],
      ['supervisor', 200],
      ['admin', 200],
      ['otherStudent', 404],
      ['otherLecturer', 404],
      ['formerSupervisor', 404],
    ] as const) {
      const response = await sessions[name].agent.get(notesUrl(thesisId));
      assert.equal(response.status, status, `GET oleh ${name}`);
    }

    const missing = await sessions.admin.agent.get(notesUrl(randomUUID()));
    assert.equal(missing.status, 404);
  });

  it('tautan lintas skripsi atau yang tidak ada dibalas 400 dengan pesan yang sama', async () => {
    // Dihitung per skripsi: berkas test lain berjalan paralel dan ikut menulis catatan.
    const before = await prisma.lecturerNote.count({ where: { thesisId } });
    const cases: Array<[string, string]> = [
      ['revisionId', foreignRevisionId],
      ['revisionId', randomUUID()],
      ['scheduleId', foreignScheduleId],
      ['scheduleId', randomUUID()],
      ['correctsNoteId', foreignNoteId],
      ['correctsNoteId', randomUUID()],
    ];

    const errors = [];
    for (const [field, id] of cases) {
      const response = await postNote(sessions.supervisor, thesisId, { content: 'Tautan asing', [field]: id });
      assert.equal(response.status, 400, `${field} ${id}`);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.deepEqual(response.body.error.details, [{ field, message: 'Tidak ditemukan pada skripsi ini' }]);
      errors.push(response.body.error.message);
    }
    assert.equal(new Set(errors).size, 1, 'Pesan sama untuk data asing dan data yang tidak ada');
    assert.equal(await prisma.lecturerNote.count({ where: { thesisId } }), before);
  });

  it('validasi isi, UUID, dan query daftar', async () => {
    const empty = await postNote(sessions.supervisor, thesisId, { content: '   ' });
    assert.equal(empty.status, 400);
    assert.equal(empty.body.error.details[0].field, 'content');

    const tooLong = await postNote(sessions.supervisor, thesisId, { content: 'a'.repeat(5001) });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.body.error.details[0].field, 'content');

    const longest = await postNote(sessions.supervisor, thesisId, { content: 'a'.repeat(5000) });
    assert.equal(longest.status, 201);

    const badLink = await postNote(sessions.supervisor, thesisId, { content: 'x', revisionId: 'bukan-uuid' });
    assert.equal(badLink.status, 400);
    assert.equal(badLink.body.error.details[0].field, 'revisionId');

    const badThesisGet = await sessions.student.agent.get(notesUrl('bukan-uuid'));
    assert.equal(badThesisGet.status, 400);
    const badThesisPost = await postNote(sessions.supervisor, 'bukan-uuid', { content: 'x' });
    assert.equal(badThesisPost.status, 400);

    const paged = await sessions.student.agent.get(`${notesUrl(thesisId)}?pageSize=1&page=2`);
    assert.equal(paged.status, 200);
    assert.equal(paged.body.data.length, 1);
    assert.equal(paged.body.meta.page, 2);
    assert.equal(paged.body.meta.totalPages, paged.body.meta.totalItems);

    const today = new Date().toISOString().slice(0, 10);
    const sameDay = await sessions.student.agent.get(`${notesUrl(thesisId)}?from=${today}&to=${today}`);
    assert.equal(sameDay.status, 200);
    assert.equal(sameDay.body.meta.totalItems, paged.body.meta.totalItems, 'to=hari ini mencakup catatan hari ini');

    const past = await sessions.student.agent.get(`${notesUrl(thesisId)}?to=2026-01-01`);
    assert.equal(past.body.meta.totalItems, 0);

    const reversed = await sessions.student.agent.get(`${notesUrl(thesisId)}?from=2026-12-10&to=2026-12-01`);
    assert.equal(reversed.status, 400);
    assert.equal(reversed.body.error.details[0].field, 'to');

    const unknown = await sessions.student.agent.get(`${notesUrl(thesisId)}?authorId=${supervisor.id}`);
    assert.equal(unknown.status, 400);
  });

  it('RBAC-08 dan DCR-001: skripsi selesai atau dihentikan menolak catatan baru, catatan lama tetap terbaca', async () => {
    const completed = await postNote(sessions.supervisor, completedThesisId, { content: 'Catatan baru' });
    assert.equal(completed.status, 409);
    assert.equal(completed.body.error.code, 'THESIS_COMPLETED');

    const cancelled = await postNote(sessions.supervisor, cancelledThesisId, { content: 'Catatan baru' });
    assert.equal(cancelled.status, 409);
    assert.equal(cancelled.body.error.code, 'THESIS_CANCELLED');

    const history = await sessions.supervisor.agent.get(notesUrl(completedThesisId));
    assert.equal(history.status, 200);
    assert.deepEqual(
      history.body.data.map((item: { content: string }) => item.content),
      ['Catatan sebelum selesai'],
    );
  });

  it('SEC-06: tulis wajib Origin, sesi, dan token CSRF', async () => {
    const before = await prisma.lecturerNote.count({ where: { thesisId } });

    const noOrigin = await sessions.supervisor.agent
      .post(notesUrl(thesisId))
      .set('X-CSRF-Token', sessions.supervisor.csrf)
      .send({ content: 'x' });
    assert.equal(noOrigin.status, 403);
    assert.equal(noOrigin.body.error.code, 'CSRF_INVALID');

    const noCsrf = await sessions.supervisor.agent.post(notesUrl(thesisId)).set('Origin', ORIGIN).send({ content: 'x' });
    assert.equal(noCsrf.status, 403);
    assert.equal(noCsrf.body.error.code, 'CSRF_INVALID');

    const anonymousPost = await request(app).post(notesUrl(thesisId)).set('Origin', ORIGIN).send({ content: 'x' });
    assert.equal(anonymousPost.status, 401);
    const anonymousGet = await request(app).get(notesUrl(thesisId));
    assert.equal(anonymousGet.status, 401);

    assert.equal(await prisma.lecturerNote.count({ where: { thesisId } }), before);
  });
});
