import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../../app.js';
import { DETAIL_LIST_LIMIT, MIN_GUIDANCE_SESSIONS } from '../../modules/monitoring/service.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import type { ThesisStage } from '../../generated/prisma/enums.js';
import { cleanup, loginAs, makeUser } from './auth-helpers.js';

const SUFFIX = '@sbs11mon.test.example.test';
const config = loadEnv();
const app = createApp(config);
const ORIGIN = config.clientOrigin;
const BASE = '/api/v1';
const prisma = getPrismaClient();

type Agent = Awaited<ReturnType<typeof loginAs>>['agent'];

let agentAdmin: Agent, agentDosen1: Agent, agentDosen2: Agent, agentMhs1: Agent, agentMhs2: Agent, agentMhs5: Agent;
let csrfAdmin: string, csrfDosen1: string, csrfDosen2: string, csrfMhs1: string;

let admin: { id: string };
let dosen1: { id: string }, dosen2: { id: string };
let mhs1: { id: string }, mhs2: { id: string }, mhs3: { id: string }, mhs4: { id: string };
let thesisA: { id: string; sourceSubmissionId: string }, thesisB: { id: string; sourceSubmissionId: string }, thesisC: { id: string }, thesisD: { id: string };
let scheduleA: { id: string }, pastA: { id: string }, scheduleB: { id: string };
let dosen3: { id: string }, mhs7: { id: string };
let thesisE: { id: string };

/** Data turunan yang tidak dihapus `cleanup` (FK RESTRICT ke Thesis). */
async function purgeThesisChildren() {
  const where = { thesis: { student: { email: { endsWith: SUFFIX } } } };
  await prisma.lecturerNote.deleteMany({ where });
  await prisma.guidanceScheduleEvent.deleteMany({ where: { schedule: where } });
  await prisma.guidanceSchedule.deleteMany({ where });
}

const submittedAtA = new Date('2026-01-05T08:00:00.000Z');

async function makeThesisWithStage(studentId: string, title: string, stage: ThesisStage, submittedAt: Date) {
  const submission = await prisma.titleSubmission.create({
    data: { studentId, title, status: 'APPROVED', submittedAt },
  });
  return prisma.thesis.create({
    data: { sourceSubmissionId: submission.id, studentId, title, currentStage: stage, status: 'ACTIVE' },
  });
}

const idsOf = (body: { data: Array<{ id: string }> }): string[] => body.data.map((t) => t.id).sort();

before(async () => {
  await purgeThesisChildren();
  await cleanup(SUFFIX);
  admin = await makeUser(SUFFIX, 'mon-admin', 'ADMIN');
  dosen1 = await makeUser(SUFFIX, 'mon-dosen1', 'DOSEN');
  dosen2 = await makeUser(SUFFIX, 'mon-dosen2', 'DOSEN');
  mhs1 = await makeUser(SUFFIX, 'mon-mhs1', 'MAHASISWA');
  mhs2 = await makeUser(SUFFIX, 'mon-mhs2', 'MAHASISWA');
  mhs3 = await makeUser(SUFFIX, 'mon-mhs3', 'MAHASISWA');
  mhs4 = await makeUser(SUFFIX, 'mon-mhs4', 'MAHASISWA');
  await makeUser(SUFFIX, 'mon-mhs5', 'MAHASISWA'); // mahasiswa tanpa skripsi
  dosen3 = await makeUser(SUFFIX, 'mon-dosen3', 'DOSEN');
  const mhs6 = await makeUser(SUFFIX, 'mon-mhs6', 'MAHASISWA');
  mhs7 = await makeUser(SUFFIX, 'mon-mhs7', 'MAHASISWA'); // dipakai test penyelesaian bersamaan

  thesisA = await makeThesisWithStage(mhs1.id, 'Alpha Zzzuniq', 'REVISION_IN_PROGRESS', submittedAtA);
  thesisB = await makeThesisWithStage(mhs2.id, 'Beta Zzzuniq', 'GUIDANCE_IN_PROGRESS', new Date('2026-02-05T08:00:00.000Z'));
  thesisC = await makeThesisWithStage(mhs3.id, 'Gamma Zzzuniq', 'REVISION_IN_PROGRESS', new Date('2026-03-05T08:00:00.000Z'));
  thesisD = await makeThesisWithStage(mhs4.id, 'Delta Zzzuniq', 'TITLE_APPROVED', new Date('2026-04-05T08:00:00.000Z'));

  await prisma.supervisorAssignment.create({ data: { thesisId: thesisA.id, supervisorId: dosen1.id, assignedById: admin.id } });
  await prisma.supervisorAssignment.create({ data: { thesisId: thesisB.id, supervisorId: dosen2.id, assignedById: admin.id } });
  await prisma.supervisorAssignment.create({ data: { thesisId: thesisC.id, supervisorId: dosen1.id, assignedById: admin.id } });

  // thesisE: pembimbing diganti dari dosen2 ke dosen3. Judul sengaja tanpa "Zzzuniq"
  // agar hitungan test daftar lain tidak berubah.
  thesisE = await makeThesisWithStage(mhs6.id, 'Epsilon Yyyuniq', 'GUIDANCE_IN_PROGRESS', new Date('2026-05-05T08:00:00.000Z'));
  await prisma.supervisorAssignment.create({
    data: {
      thesisId: thesisE.id, supervisorId: dosen2.id, assignedById: admin.id,
      assignedAt: new Date('2026-05-10T08:00:00.000Z'), endedAt: new Date('2026-06-01T08:00:00.000Z'), endReason: 'Dosen cuti',
    },
  });
  await prisma.supervisorAssignment.create({ data: { thesisId: thesisE.id, supervisorId: dosen3.id, assignedById: admin.id } });

  // Riwayat keputusan judul (UC-12) agar pembatasan `decisions` per role teruji
  await prisma.submissionDecision.createMany({
    data: [
      { submissionId: thesisA.sourceSubmissionId, actorId: admin.id, decision: 'APPROVED', note: 'Judul A disetujui' },
      { submissionId: thesisB.sourceSubmissionId, actorId: admin.id, decision: 'APPROVED', note: 'Judul B disetujui' },
    ],
  });

  // Riwayat tahap thesisA: event bisnis sah (bukan input manual)
  await prisma.thesisStageHistory.createMany({
    data: [
      { thesisId: thesisA.id, actorId: admin.id, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: new Date('2026-01-10T08:00:00.000Z') },
      { thesisId: thesisA.id, actorId: admin.id, stage: 'GUIDANCE_IN_PROGRESS', sourceEvent: 'FIRST_GUIDANCE_COMPLETED', changedAt: new Date('2026-02-01T08:00:00.000Z') },
      { thesisId: thesisA.id, actorId: admin.id, stage: 'REVISION_IN_PROGRESS', sourceEvent: 'FIRST_REVISION_UPLOADED', changedAt: new Date('2026-03-01T08:00:00.000Z') },
    ],
  });

  // Catatan dosen thesisA: satu lebih banyak dari batas detail agar pemotongan daftar teruji
  await prisma.lecturerNote.createMany({
    data: Array.from({ length: DETAIL_LIST_LIMIT + 1 }, (_, i) => ({
      thesisId: thesisA.id, authorId: dosen1.id, content: `Catatan ${i + 1}`,
      createdAt: new Date(Date.UTC(2026, 2, 1 + i, 8)),
    })),
  });

  scheduleA = await prisma.guidanceSchedule.create({
    data: {
      thesisId: thesisA.id, createdById: admin.id, scheduledAt: new Date(Date.now() + 2 * 86400_000),
      topic: 'Bimbingan rutin A', status: 'CONFIRMED',
    },
  });
  pastA = await prisma.guidanceSchedule.create({
    data: {
      thesisId: thesisA.id, createdById: admin.id, scheduledAt: new Date(Date.now() - 2 * 86400_000),
      topic: 'Bimbingan lewat', status: 'CONFIRMED',
    },
  });
  scheduleB = await prisma.guidanceSchedule.create({
    data: {
      thesisId: thesisB.id, createdById: admin.id, scheduledAt: new Date(Date.now() + 3 * 86400_000),
      topic: 'Bimbingan rutin B', status: 'PENDING',
    },
  });

  const login = async (tag: string) => loginAs(app, ORIGIN, `${tag}${SUFFIX}`);
  const a = await login('mon-admin');
  agentAdmin = a.agent;
  csrfAdmin = a.csrf;
  const d1 = await login('mon-dosen1');
  agentDosen1 = d1.agent;
  csrfDosen1 = d1.csrf;
  const d2 = await login('mon-dosen2');
  agentDosen2 = d2.agent;
  csrfDosen2 = d2.csrf;
  const s1 = await login('mon-mhs1');
  agentMhs1 = s1.agent;
  csrfMhs1 = s1.csrf;
  agentMhs2 = (await login('mon-mhs2')).agent;
  agentMhs5 = (await login('mon-mhs5')).agent;
});

after(async () => {
  await purgeThesisChildren();
  await cleanup(SUFFIX);
  await prisma.$disconnect();
});

describe('GET /api/v1/theses: scope, filter, pagination, allowlist', () => {
  it('tanpa sesi -> 401 UNAUTHENTICATED', async () => {
    const res = await request(app).get(`${BASE}/theses`);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  });

  it('mahasiswa hanya melihat skripsinya sendiri', async () => {
    const res = await agentMhs1.get(`${BASE}/theses`);
    assert.equal(res.status, 200);
    assert.deepEqual(idsOf(res.body), [thesisA.id]);
    assert.equal(res.body.meta.totalItems, 1);
    assert.deepEqual(Object.keys(res.body.meta).sort(), ['page', 'pageSize', 'totalItems', 'totalPages']);
  });

  it('q nama mahasiswa lain tetap dibatasi scope (negatif leak)', async () => {
    const res = await agentMhs1.get(`${BASE}/theses?q=mon-mhs2`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 0);
  });

  it('dosen hanya melihat mahasiswa dengan assignment aktif', async () => {
    const res = await agentDosen1.get(`${BASE}/theses`);
    assert.equal(res.status, 200);
    assert.deepEqual(idsOf(res.body), [thesisA.id, thesisC.id].sort());
  });

  it('dosen kedua hanya melihat skripsinya', async () => {
    const res = await agentDosen2.get(`${BASE}/theses`);
    assert.deepEqual(idsOf(res.body), [thesisB.id]);
  });

  it('admin melihat semua + filter supervisorId (allowlist)', async () => {
    const all = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq`);
    assert.equal(all.body.meta.totalItems, 4);
    const d1 = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&supervisorId=${dosen1.id}`);
    assert.deepEqual(idsOf(d1.body), [thesisA.id, thesisC.id].sort());
    const none = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&supervisorId=${randomUUID()}`);
    assert.equal(none.body.meta.totalItems, 0);
  });

  it('filter supervisorId hanya mencocokkan pembimbing aktif (mantan pembimbing tidak ikut)', async () => {
    const former = await agentAdmin.get(`${BASE}/theses?supervisorId=${dosen2.id}`);
    assert.equal(former.status, 200);
    assert.ok(!idsOf(former.body).includes(thesisE.id), 'mantan pembimbing tidak boleh tercocokkan');
    assert.ok(idsOf(former.body).includes(thesisB.id));
    const current = await agentAdmin.get(`${BASE}/theses?supervisorId=${dosen3.id}`);
    assert.deepEqual(idsOf(current.body), [thesisE.id]);
  });

  it('filter supervisorId oleh non-admin -> 403 FORBIDDEN', async () => {
    const res = await agentMhs1.get(`${BASE}/theses?supervisorId=${dosen1.id}`);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('supervisorId bukan UUID -> 400 VALIDATION_ERROR', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?supervisorId=bukan-uuid`);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.details, [{ field: 'supervisorId', message: 'Harus berupa UUID' }]);
  });

  it('q mencari judul', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?q=Alpha`);
    assert.deepEqual(idsOf(res.body), [thesisA.id]);
  });

  it('q mencari nama mahasiswa', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?q=mon-mhs2`);
    assert.deepEqual(idsOf(res.body), [thesisB.id]);
  });

  it('filter stage dan status', async () => {
    const stage = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&stage=REVISION_IN_PROGRESS`);
    assert.deepEqual(idsOf(stage.body), [thesisA.id, thesisC.id].sort());
    const titleApproved = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&stage=TITLE_APPROVED`);
    assert.deepEqual(idsOf(titleApproved.body), [thesisD.id]);
    const status = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&status=COMPLETED`);
    assert.equal(status.body.meta.totalItems, 0);
  });

  it('pagination: meta + halaman kedua', async () => {
    const p1 = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&pageSize=2&page=1`);
    assert.equal(p1.body.data.length, 2);
    assert.deepEqual(p1.body.meta, { page: 1, pageSize: 2, totalItems: 4, totalPages: 2 });
    const p2 = await agentAdmin.get(`${BASE}/theses?q=Zzzuniq&pageSize=2&page=2`);
    assert.equal(p2.body.data.length, 2);
    assert.equal(p2.body.meta.page, 2);
    const overlap = idsOf(p1.body).filter((id) => idsOf(p2.body).includes(id));
    assert.equal(overlap.length, 0);
  });

  it('parameter di luar allowlist -> 400 dan field disebut', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?foo=bar`);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.match(res.body.error.message, /foo/);
  });

  it('nilai enum stage tidak valid -> 400', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?stage=SELESAI`);
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /stage/);
  });

  it('sort ditolak karena endpoint tidak menyatakan allowlist', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?sort=title`);
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /sort/);
  });

  it('pageSize di luar 1-100 -> 400', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?pageSize=500`);
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /pageSize/);
  });
});

describe('GET /api/v1/theses/:id dan /stage-history', () => {
  it('detail sendiri termasuk pembimbing aktif', async () => {
    const res = await agentMhs1.get(`${BASE}/theses/${thesisA.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, thesisA.id);
    assert.equal(res.body.data.supervisor.id, dosen1.id);
    assert.equal(res.body.data.student.name, 'mon-mhs1');
  });

  it('daftar turunan dibatasi item terbaru, total lengkap di counts', async () => {
    const res = await agentMhs1.get(`${BASE}/theses/${thesisA.id}`);
    assert.equal(res.status, 200);
    const { counts, lecturerNotes, guidanceSchedules, revisions } = res.body.data;
    assert.deepEqual(counts, {
      revisions: 0, guidanceSchedules: 2, completedGuidanceSchedules: 0, lecturerNotes: DETAIL_LIST_LIMIT + 1,
    });
    assert.equal(lecturerNotes.length, DETAIL_LIST_LIMIT);
    // Catatan tertua terpotong; sisanya tetap urut kronologis
    const contents = (lecturerNotes as Array<{ content: string }>).map((n) => n.content);
    assert.equal(contents[0], 'Catatan 2');
    assert.equal(contents.at(-1), `Catatan ${DETAIL_LIST_LIMIT + 1}`);
    assert.equal(guidanceSchedules.length, 2);
    assert.equal(revisions.length, 0);
  });

  it('admin: sourceSubmission memuat decisions (UC-12)', async () => {
    const res = await agentAdmin.get(`${BASE}/theses/${thesisA.id}`);
    assert.equal(res.status, 200);
    const submission = res.body.data.sourceSubmission;
    assert.equal(submission.id, thesisA.sourceSubmissionId);
    assert.equal(submission.decisions.length, 1);
    assert.equal(submission.decisions[0].decision, 'APPROVED');
    assert.equal(submission.decisions[0].actor.name, 'mon-admin');
  });

  it('mahasiswa pemilik: keputusan pengajuan sendiri terlihat (UC-12 scope)', async () => {
    const res = await agentMhs1.get(`${BASE}/theses/${thesisA.id}`);
    assert.equal(res.status, 200);
    const submission = res.body.data.sourceSubmission;
    assert.equal(submission.decisions.length, 1);
    assert.equal(submission.decisions[0].decision, 'APPROVED');
  });

  it('dosen pembimbing: decisions tidak ikut dikirim (UC-12 —)', async () => {
    const res = await agentDosen1.get(`${BASE}/theses/${thesisA.id}`);
    assert.equal(res.status, 200);
    const submission = res.body.data.sourceSubmission;
    assert.equal('decisions' in submission, false);
    // Field lain pada sourceSubmission tetap utuh
    assert.equal(submission.id, thesisA.sourceSubmissionId);
    assert.equal(submission.status, 'APPROVED');
    assert.equal(submission.title, 'Alpha Zzzuniq');
  });

  it('dosen pada skripsi bimbingannya sendiri tetap tanpa decisions', async () => {
    const res = await agentDosen2.get(`${BASE}/theses/${thesisB.id}`);
    assert.equal(res.status, 200);
    assert.equal('decisions' in res.body.data.sourceSubmission, false);
  });

  it('detail lintas scope -> 404 (bukan 403)', async () => {
    const res = await agentMhs1.get(`${BASE}/theses/${thesisB.id}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('id bukan UUID -> 400 VALIDATION_ERROR', async () => {
    const res = await agentAdmin.get(`${BASE}/theses/bukan-uuid`);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('stage-history: TITLE_SUBMITTED disintesis + urut waktu + aktor event', async () => {
    const res = await agentMhs1.get(`${BASE}/theses/${thesisA.id}/stage-history`);
    assert.equal(res.status, 200);
    const history = res.body.data.history as Array<{ stage: string; sourceEvent: string; changedAt: string; actor: { name: string } | null }>;
    assert.equal(history.length, 4);
    assert.equal(history[0].stage, 'TITLE_SUBMITTED');
    assert.equal(history[0].changedAt, submittedAtA.toISOString());
    assert.deepEqual(history.map((h) => h.stage), [
      'TITLE_SUBMITTED', 'SUPERVISOR_ASSIGNED', 'GUIDANCE_IN_PROGRESS', 'REVISION_IN_PROGRESS',
    ]);
    for (let i = 1; i < history.length; i += 1) {
      assert.ok(Date.parse(history[i].changedAt) >= Date.parse(history[i - 1].changedAt));
    }
    assert.equal(history[1].actor?.name, 'mon-admin');
    assert.equal(res.body.data.currentStage, 'REVISION_IN_PROGRESS');
  });

  it('stage-history lintas scope -> 404', async () => {
    const res = await agentMhs1.get(`${BASE}/theses/${thesisB.id}/stage-history`);
    assert.equal(res.status, 404);
  });

  it('tidak ada endpoint untuk menulis tahap/persentase manual (ADR-009)', async () => {
    const res = await agentAdmin.post(`${BASE}/theses/${thesisA.id}/stage`).send({ stage: 'COMPLETED', progress: 100 });
    assert.equal(res.status, 404);
  });
});

describe('GET /api/v1/dashboard/summary peran', () => {
  it('admin: pengajuan per status, skripsi per tahap, jadwal mendatang', async () => {
    const res = await agentAdmin.get(`${BASE}/dashboard/summary`);
    assert.equal(res.status, 200);
    const data = res.body.data;
    assert.equal(data.role, 'ADMIN');
    assert.deepEqual(
      Object.keys(data.theses).sort(),
      ['COMPLETED', 'GUIDANCE_IN_PROGRESS', 'REVISION_IN_PROGRESS', 'SUPERVISOR_ASSIGNED', 'TITLE_APPROVED'],
    );
    assert.ok(data.theses.REVISION_IN_PROGRESS >= 2);
    assert.ok(data.titleSubmissions.APPROVED >= 4);
    const upcoming = data.upcomingSchedules as Array<{ id: string }>;
    assert.ok(upcoming.some((s) => s.id === scheduleA.id));
    assert.ok(!upcoming.some((s) => s.id === pastA.id));
  });

  it('dosen: hanya mahasiswa bimbingan aktif', async () => {
    const res = await agentDosen1.get(`${BASE}/dashboard/summary`);
    const data = res.body.data;
    assert.equal(data.role, 'DOSEN');
    assert.equal(data.activeStudents, 2);
    assert.deepEqual(data.theses, {
      TITLE_APPROVED: 0, SUPERVISOR_ASSIGNED: 0, GUIDANCE_IN_PROGRESS: 0, REVISION_IN_PROGRESS: 2, COMPLETED: 0,
    });
    assert.deepEqual((data.upcomingSchedules as Array<{ id: string }>).map((s) => s.id), [scheduleA.id]);
  });

  it('dosen kedua: hitung terpisah dari dosen pertama', async () => {
    const res = await agentDosen2.get(`${BASE}/dashboard/summary`);
    const data = res.body.data;
    assert.equal(data.activeStudents, 1);
    assert.equal(data.theses.GUIDANCE_IN_PROGRESS, 1);
    assert.equal(data.theses.REVISION_IN_PROGRESS, 0);
    assert.deepEqual((data.upcomingSchedules as Array<{ id: string }>).map((s) => s.id), [scheduleB.id]);
  });

  it('mahasiswa: skripsi sendiri + jadwal sendiri saja', async () => {
    const res = await agentMhs1.get(`${BASE}/dashboard/summary`);
    const data = res.body.data;
    assert.equal(data.role, 'MAHASISWA');
    assert.equal(data.thesis.id, thesisA.id);
    assert.deepEqual((data.upcomingSchedules as Array<{ id: string }>).map((s) => s.id), [scheduleA.id]);
    assert.notEqual(data.thesis.id, thesisB.id);
  });

  it('mahasiswa lain: skripsinya sendiri (bukan milik mhs1)', async () => {
    const res = await agentMhs2.get(`${BASE}/dashboard/summary`);
    assert.equal(res.body.data.thesis.id, thesisB.id);
  });

  it('mahasiswa tanpa skripsi -> thesis null', async () => {
    const res = await agentMhs5.get(`${BASE}/dashboard/summary`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.thesis, null);
    assert.deepEqual(res.body.data.upcomingSchedules, []);
  });

  it('semua query parameter ditolak -> 400 VALIDATION_ERROR dengan details per field (ADR-009)', async () => {
    for (const param of ['foo=1', 'page=1', 'q=a', 'pageSize=10']) {
      const field = param.split('=')[0];
      const res = await agentAdmin.get(`${BASE}/dashboard/summary?${param}`);
      assert.equal(res.status, 400, param);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', param);
      assert.deepEqual(
        res.body.error.details,
        [{ field, message: 'Endpoint ini tidak menerima query parameter' }],
        param,
      );
    }
  });

  it('tanpa sesi -> 401', async () => {
    assert.equal((await request(app).get(`${BASE}/dashboard/summary`)).status, 401);
  });
});

describe('POST /api/v1/theses/:id/complete (CLR-001)', () => {
  it('tanpa Origin -> 403 CSRF_INVALID', async () => {
    const res = await agentDosen1.post(`${BASE}/theses/${thesisC.id}/complete`).send({ note: 'selesai' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_INVALID');
  });

  it('Origin sah tanpa token CSRF -> 403 CSRF_INVALID', async () => {
    const res = await agentDosen1.post(`${BASE}/theses/${thesisC.id}/complete`).set('Origin', ORIGIN).send({ note: 'selesai' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_INVALID');
  });

  it('mahasiswa -> 403 FORBIDDEN (hanya DOSEN)', async () => {
    const res = await agentMhs1
      .post(`${BASE}/theses/${thesisC.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfMhs1)
      .send({ note: 'selesai' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('admin -> 403 FORBIDDEN (hanya DOSEN)', async () => {
    const res = await agentAdmin
      .post(`${BASE}/theses/${thesisC.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfAdmin)
      .send({ note: 'selesai' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('note terlalu pendek -> 400 VALIDATION_ERROR', async () => {
    const res = await agentDosen1
      .post(`${BASE}/theses/${thesisC.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen1)
      .send({ note: 'ok' });
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /note/);
  });

  it('id bukan UUID -> 400 VALIDATION_ERROR', async () => {
    const res = await agentDosen1
      .post(`${BASE}/theses/bukan-uuid/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen1)
      .send({ note: 'selesai' });
    assert.equal(res.status, 400);
  });

  it('dosen bukan pembimbing aktif -> 404 (bukan 403)', async () => {
    const res = await agentDosen2
      .post(`${BASE}/theses/${thesisA.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen2)
      .send({ note: 'selesai' });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('tahap bukan REVISION_IN_PROGRESS -> 409 INVALID_STATE_TRANSITION', async () => {
    const res = await agentDosen2
      .post(`${BASE}/theses/${thesisB.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen2)
      .send({ note: 'selesai' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'INVALID_STATE_TRANSITION');
  });

  it('sukses: transisi atomik + satu baris ThesisStageHistory', async () => {
    const res = await agentDosen1
      .post(`${BASE}/theses/${thesisC.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen1)
      .send({ note: 'Tuntas, revisi final beres' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.currentStage, 'COMPLETED');
    assert.equal(res.body.data.status, 'COMPLETED');

    const thesis = await prisma.thesis.findUnique({ where: { id: thesisC.id } });
    assert.equal(thesis?.currentStage, 'COMPLETED');
    assert.equal(thesis?.status, 'COMPLETED');

    const row = await prisma.thesisStageHistory.findFirst({
      where: { thesisId: thesisC.id, sourceEvent: 'THESIS_COMPLETED' },
    });
    assert.ok(row);
    assert.equal(row.stage, 'COMPLETED');
    assert.equal(row.actorId, dosen1.id);
    assert.equal(row.note, 'Tuntas, revisi final beres');
  });

  it('timeline bertambah tepat satu event setelah penyelesaian', async () => {
    const res = await agentDosen1.get(`${BASE}/theses/${thesisC.id}/stage-history`);
    const history = res.body.data.history as Array<{ stage: string; actor: { id: string } | null }>;
    assert.deepEqual(history.map((h) => h.stage), ['TITLE_SUBMITTED', 'COMPLETED']);
    assert.equal(history.at(-1)?.actor?.id, dosen1.id);
  });

  it('skripsi sudah selesai -> 409 THESIS_COMPLETED (baca-saja)', async () => {
    const res = await agentDosen1
      .post(`${BASE}/theses/${thesisC.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen1)
      .send({ note: 'selesai lagi' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'THESIS_COMPLETED');
  });

  it('dashboard dosen: skripsi selesai tidak dihitung sebagai bimbingan aktif', async () => {
    const res = await agentDosen1.get(`${BASE}/dashboard/summary`);
    assert.equal(res.body.data.activeStudents, 1);
    assert.equal(res.body.data.theses.COMPLETED, 1);
    assert.equal(res.body.data.theses.REVISION_IN_PROGRESS, 1);
  });

  it('dua permintaan selesai bersamaan -> tepat satu sukses, satu 409, satu event', async () => {
    const thesisF = await makeThesisWithStage(mhs7.id, 'Zeta Yyyuniq', 'REVISION_IN_PROGRESS', new Date('2026-06-05T08:00:00.000Z'));
    await prisma.supervisorAssignment.create({ data: { thesisId: thesisF.id, supervisorId: dosen3.id, assignedById: admin.id } });
    const { agent, csrf } = await loginAs(app, ORIGIN, `mon-dosen3${SUFFIX}`);

    const complete = () => agent
      .post(`${BASE}/theses/${thesisF.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrf)
      .send({ note: 'Selesai bersamaan' });
    const results = await Promise.all([complete(), complete()]);

    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(results.find((r) => r.status === 409)?.body.error.code, 'THESIS_COMPLETED');
    const events = await prisma.thesisStageHistory.count({
      where: { thesisId: thesisF.id, sourceEvent: 'THESIS_COMPLETED' },
    });
    assert.equal(events, 1);
  });
});

describe('POST /api/v1/theses/:id/cancel (DCR-001 / ADR-019)', () => {
  const REASON = 'Mahasiswa mengganti judul setelah sempro ulang';
  let mhs8: { id: string }, mhs9: { id: string };
  let thesisG: { id: string }, thesisH: { id: string };
  let pendingG: { id: string }, proposedG: { id: string }, confirmedG: { id: string }, doneG: { id: string };

  const cancel = (agent: Agent, csrf: string, id: string, body: object = { reason: REASON }) => agent
    .post(`${BASE}/theses/${id}/cancel`)
    .set('Origin', ORIGIN).set('x-csrf-token', csrf)
    .send(body);

  before(async () => {
    mhs8 = await makeUser(SUFFIX, 'mon-mhs8', 'MAHASISWA');
    mhs9 = await makeUser(SUFFIX, 'mon-mhs9', 'MAHASISWA');
    thesisG = await makeThesisWithStage(mhs8.id, 'Eta Xxxuniq', 'REVISION_IN_PROGRESS', new Date('2026-07-05T08:00:00.000Z'));
    thesisH = await makeThesisWithStage(mhs9.id, 'Theta Xxxuniq', 'SUPERVISOR_ASSIGNED', new Date('2026-07-06T08:00:00.000Z'));
    await prisma.supervisorAssignment.create({ data: { thesisId: thesisG.id, supervisorId: dosen1.id, assignedById: admin.id } });
    await prisma.supervisorAssignment.create({ data: { thesisId: thesisH.id, supervisorId: dosen2.id, assignedById: admin.id } });
    const at = (days: number) => new Date(Date.now() + days * 86400_000);
    const base = { thesisId: thesisG.id, createdById: mhs8.id };
    pendingG = await prisma.guidanceSchedule.create({ data: { ...base, scheduledAt: at(5), topic: 'Pending G', status: 'PENDING' } });
    proposedG = await prisma.guidanceSchedule.create({
      data: { ...base, scheduledAt: at(6), proposedAt: at(7), topic: 'Usulan G', status: 'RESCHEDULE_PROPOSED' },
    });
    confirmedG = await prisma.guidanceSchedule.create({ data: { ...base, scheduledAt: at(8), topic: 'Terkonfirmasi G', status: 'CONFIRMED' } });
    doneG = await prisma.guidanceSchedule.create({ data: { ...base, scheduledAt: at(-8), topic: 'Selesai G', status: 'COMPLETED' } });
  });

  it('tanpa token CSRF -> 403 CSRF_INVALID', async () => {
    const res = await agentAdmin.post(`${BASE}/theses/${thesisG.id}/cancel`).set('Origin', ORIGIN).send({ reason: REASON });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_INVALID');
  });

  it('dosen pembimbing dan mahasiswa pemilik -> 403 FORBIDDEN (hanya ADMIN)', async () => {
    const dosen = await cancel(agentDosen1, csrfDosen1, thesisG.id);
    assert.equal(dosen.status, 403);
    assert.equal(dosen.body.error.code, 'FORBIDDEN');
    const mhs = await cancel(agentMhs1, csrfMhs1, thesisA.id);
    assert.equal(mhs.status, 403);
    assert.equal(mhs.body.error.code, 'FORBIDDEN');
  });

  it('alasan kurang dari 10 karakter -> 400 VALIDATION_ERROR dengan details', async () => {
    const res = await cancel(agentAdmin, csrfAdmin, thesisG.id, { reason: 'singkat' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.equal(res.body.error.details[0].field, 'reason');
    const missing = await cancel(agentAdmin, csrfAdmin, thesisG.id, {});
    assert.equal(missing.status, 400);
  });

  it('id tidak ada -> 404 NOT_FOUND', async () => {
    const res = await cancel(agentAdmin, csrfAdmin, randomUUID());
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('sukses: status CANCELLED, tahap tetap, histori beralasan, jadwal terbuka ikut batal', async () => {
    const res = await cancel(agentAdmin, csrfAdmin, thesisG.id);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'CANCELLED');
    assert.equal(res.body.data.currentStage, 'REVISION_IN_PROGRESS');

    const history = await prisma.thesisStageHistory.findMany({ where: { thesisId: thesisG.id, sourceEvent: 'THESIS_CANCELLED' } });
    assert.equal(history.length, 1);
    assert.equal(history[0]!.stage, 'REVISION_IN_PROGRESS');
    assert.equal(history[0]!.note, REASON);
    assert.equal(history[0]!.actorId, admin.id);

    const schedules = await prisma.guidanceSchedule.findMany({
      where: { id: { in: [pendingG.id, proposedG.id, confirmedG.id, doneG.id] } },
      select: { id: true, status: true, proposedAt: true },
    });
    const byId = new Map(schedules.map((s) => [s.id, s]));
    for (const id of [pendingG.id, proposedG.id, confirmedG.id]) {
      assert.equal(byId.get(id)?.status, 'CANCELLED');
      assert.equal(byId.get(id)?.proposedAt, null);
    }
    assert.equal(byId.get(doneG.id)?.status, 'COMPLETED', 'jadwal yang sudah selesai tidak diubah');

    const events = await prisma.guidanceScheduleEvent.findMany({ where: { schedule: { thesisId: thesisG.id } } });
    assert.equal(events.length, 3);
    for (const event of events) {
      assert.equal(event.eventType, 'CANCELLED');
      assert.equal(event.newStatus, 'CANCELLED');
      assert.equal(event.actorId, admin.id);
      assert.match(event.reason ?? '', /^Skripsi dihentikan prodi: /);
    }
    assert.deepEqual(
      events.map((e) => e.previousStatus).sort(),
      ['CONFIRMED', 'PENDING', 'RESCHEDULE_PROPOSED'],
    );
  });

  it('skripsi dihentikan bersifat baca-saja: hentikan lagi dan /complete -> 409 THESIS_CANCELLED', async () => {
    const again = await cancel(agentAdmin, csrfAdmin, thesisG.id);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'THESIS_CANCELLED');
    const complete = await agentDosen1
      .post(`${BASE}/theses/${thesisG.id}/complete`)
      .set('Origin', ORIGIN).set('x-csrf-token', csrfDosen1)
      .send({ note: 'Coba selesaikan' });
    assert.equal(complete.status, 409);
    assert.equal(complete.body.error.code, 'THESIS_CANCELLED');
  });

  it('skripsi COMPLETED tidak dapat dihentikan -> 409 THESIS_COMPLETED', async () => {
    const res = await cancel(agentAdmin, csrfAdmin, thesisC.id);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'THESIS_COMPLETED');
  });

  it('riwayat tetap terbaca sesuai scope dan filter status=CANCELLED', async () => {
    const history = await agentDosen1.get(`${BASE}/theses/${thesisG.id}/stage-history`);
    assert.equal(history.status, 200);
    const last = history.body.data.history.at(-1);
    assert.equal(last.sourceEvent, 'THESIS_CANCELLED');
    assert.equal(last.note, REASON);

    const list = await agentAdmin.get(`${BASE}/theses?status=CANCELLED&q=Xxxuniq`);
    assert.equal(list.status, 200);
    assert.deepEqual(idsOf(list.body), [thesisG.id]);
  });

  it('dua penghentian bersamaan -> tepat satu sukses, satu 409, satu histori', async () => {
    const results = await Promise.all([cancel(agentAdmin, csrfAdmin, thesisH.id), cancel(agentAdmin, csrfAdmin, thesisH.id)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(results.find((r) => r.status === 409)?.body.error.code, 'THESIS_CANCELLED');
    const events = await prisma.thesisStageHistory.count({ where: { thesisId: thesisH.id, sourceEvent: 'THESIS_CANCELLED' } });
    assert.equal(events, 1);
  });

  it('index Thesis_one_open_per_student: skripsi aktif kedua ditolak, boleh setelah yang lama dihentikan', async () => {
    // mhs1 masih punya thesisA ACTIVE -> skripsi kedua ditolak database
    await assert.rejects(
      makeThesisWithStage(mhs1.id, 'Kedua Xxxuniq', 'TITLE_APPROVED', new Date('2026-08-01T08:00:00.000Z')),
      (err: { code?: string }) => err.code === 'P2002',
    );
    // mhs8: thesisG sudah CANCELLED -> skripsi baru (ganti judul) diterima
    const replacement = await makeThesisWithStage(mhs8.id, 'Eta Baru Xxxuniq', 'TITLE_APPROVED', new Date('2026-08-02T08:00:00.000Z'));
    assert.equal(replacement.status, 'ACTIVE');
    // ...tetapi skripsi ACTIVE ketiga untuk mhs8 kembali ditolak
    await assert.rejects(
      makeThesisWithStage(mhs8.id, 'Eta Ketiga Xxxuniq', 'TITLE_APPROVED', new Date('2026-08-03T08:00:00.000Z')),
      (err: { code?: string }) => err.code === 'P2002',
    );
  });
});

describe('CLR-009 tanpa aktivitas + penghitung sesi, CLR-010 kartu bimbingan', () => {
  const DAY = 86_400_000;
  // CLR-009 menetapkan 30 hari; angka tetap di sini agar perubahan konstanta server terdeteksi.
  // Fixture batas berjarak setengah hari dari cutoff (29,5 dan 30,5 hari).
  const INACTIVITY_DAYS = 30;
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
  let old: { id: string; createdAt: Date }, recentEvent: { id: string }, boundary: { id: string }, oldHistory: { id: string };
  let oldCancelled: { id: string }, recentHistory: { id: string }, thesisK: { id: string };
  let recentEventAt: Date;
  let agentMhsOld: Agent, agentMhsK: Agent;
  const kSessions: Array<{ id: string; scheduledAt: Date }> = [];

  async function thesisCreatedAt(tag: string, title: string, createdAt: Date, supervisorId: string | null, status: 'ACTIVE' | 'CANCELLED' = 'ACTIVE') {
    const student = await makeUser(SUFFIX, tag, 'MAHASISWA');
    const thesis = await makeThesisWithStage(student.id, title, 'SUPERVISOR_ASSIGNED', createdAt);
    const updated = await prisma.thesis.update({ where: { id: thesis.id }, data: { createdAt, status } });
    if (supervisorId) {
      await prisma.supervisorAssignment.create({ data: { thesisId: thesis.id, supervisorId, assignedById: admin.id, assignedAt: createdAt } });
    }
    return updated;
  }

  before(async () => {
    old = await thesisCreatedAt('mon-iold', 'Old Iiiuniq', daysAgo(60), dosen1.id);
    // Catatan dosen bukan aktivitas mahasiswa (CLR-009): skripsi tetap tanpa aktivitas.
    await prisma.lecturerNote.create({ data: { thesisId: old.id, authorId: dosen1.id, content: 'Catatan terbaru' } });

    recentEvent = await thesisCreatedAt('mon-ievt', 'Event Iiiuniq', daysAgo(60), dosen1.id);
    const sched = await prisma.guidanceSchedule.create({
      data: { thesisId: recentEvent.id, createdById: admin.id, scheduledAt: daysAgo(3), topic: 'Sesi lama', status: 'COMPLETED' },
    });
    recentEventAt = new Date(Date.now() - 2 * DAY);
    await prisma.guidanceScheduleEvent.create({
      data: { scheduleId: sched.id, actorId: dosen1.id, eventType: 'COMPLETED', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED', createdAt: recentEventAt },
    });

    boundary = await thesisCreatedAt('mon-ibnd', 'Boundary Iiiuniq', daysAgo(INACTIVITY_DAYS - 0.5), dosen1.id);
    oldHistory = await thesisCreatedAt('mon-ihis', 'History Iiiuniq', daysAgo(60), dosen1.id);
    await prisma.thesisStageHistory.create({
      data: { thesisId: oldHistory.id, actorId: admin.id, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: daysAgo(INACTIVITY_DAYS + 0.5) },
    });
    oldCancelled = await thesisCreatedAt('mon-icnl', 'Cancelled Iiiuniq', daysAgo(60), dosen2.id, 'CANCELLED');
    recentHistory = await thesisCreatedAt('mon-irhs', 'Recent History Iiiuniq', daysAgo(60), dosen2.id);
    await prisma.thesisStageHistory.create({
      data: { thesisId: recentHistory.id, actorId: admin.id, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: daysAgo(1) },
    });

    // thesisK: 8 sesi COMPLETED (dibuat acak urutannya) + 1 CONFIRMED yang tidak boleh masuk kartu
    thesisK = await thesisCreatedAt('mon-ikrt', 'Kartu Iiiuniq', daysAgo(90), dosen1.id);
    const offsets = [40, 80, 10, 70, 20, 60, 30, 50];
    for (const offset of offsets) {
      const schedule = await prisma.guidanceSchedule.create({
        data: { thesisId: thesisK.id, createdById: admin.id, scheduledAt: daysAgo(offset), topic: `Sesi -${offset}`, locationOrLink: 'Ruang Dosen', status: 'COMPLETED' },
      });
      await prisma.guidanceScheduleEvent.create({
        data: { scheduleId: schedule.id, actorId: dosen1.id, eventType: 'COMPLETED', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED', createdAt: new Date(schedule.scheduledAt.getTime() + 3600_000) },
      });
      kSessions.push(schedule);
    }
    kSessions.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
    const noteBase = Date.now() - 60_000;
    const kNote = await prisma.lecturerNote.create({ data: { thesisId: thesisK.id, authorId: dosen1.id, scheduleId: kSessions[2]!.id, content: 'Catatan sesi ketiga', createdAt: new Date(noteBase) } });
    // Koreksi tanpa tautan sesi (data lama) ikut sesi catatan aslinya, termasuk koreksi berantai;
    // koreksi yang menautkan sesi lain tetap di sesi yang ditautkannya; koreksi atas catatan tanpa sesi tidak masuk kartu.
    const kCorrection1 = await prisma.lecturerNote.create({ data: { thesisId: thesisK.id, authorId: dosen1.id, correctsNoteId: kNote.id, content: 'Koreksi pertama', createdAt: new Date(noteBase + 1000) } });
    const kCorrection2 = await prisma.lecturerNote.create({ data: { thesisId: thesisK.id, authorId: dosen1.id, correctsNoteId: kCorrection1.id, content: 'Koreksi kedua', createdAt: new Date(noteBase + 2000) } });
    await prisma.lecturerNote.create({ data: { thesisId: thesisK.id, authorId: dosen1.id, scheduleId: kSessions[5]!.id, correctsNoteId: kCorrection2.id, content: 'Koreksi di sesi lain', createdAt: new Date(noteBase + 3000) } });
    const kLoose = await prisma.lecturerNote.create({ data: { thesisId: thesisK.id, authorId: dosen1.id, content: 'Catatan umum', createdAt: new Date(noteBase + 4000) } });
    await prisma.lecturerNote.create({ data: { thesisId: thesisK.id, authorId: dosen1.id, correctsNoteId: kLoose.id, content: 'Koreksi catatan umum', createdAt: new Date(noteBase + 5000) } });
    await prisma.guidanceSchedule.create({
      data: { thesisId: thesisK.id, createdById: admin.id, scheduledAt: new Date(Date.now() + 5 * DAY), topic: 'Belum terjadi', status: 'CONFIRMED' },
    });

    agentMhsOld = (await loginAs(app, ORIGIN, `mon-iold${SUFFIX}`)).agent;
    agentMhsK = (await loginAs(app, ORIGIN, `mon-ikrt${SUFFIX}`)).agent;
  });

  const byId = (body: { data: Array<{ id: string }> }) => new Map(body.data.map((t) => [t.id, t as Record<string, unknown>]));

  it('inactive=true hanya skripsi ACTIVE tanpa aktivitas 30 hari (catatan dosen tidak dihitung)', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?inactive=true&q=Iiiuniq`);
    assert.equal(res.status, 200);
    assert.deepEqual(idsOf(res.body), [old.id, oldHistory.id].sort());
    for (const item of res.body.data) assert.equal(item.isInactive, true);
  });

  it('item daftar membawa lastActivityAt, isInactive, dan completedGuidanceSchedules', async () => {
    const res = await agentAdmin.get(`${BASE}/theses?q=Iiiuniq&pageSize=100`);
    assert.equal(res.status, 200);
    const items = byId(res.body);
    assert.equal(items.get(old.id)!.lastActivityAt, old.createdAt.toISOString());
    assert.equal(items.get(recentEvent.id)!.lastActivityAt, recentEventAt.toISOString());
    for (const id of [recentEvent.id, boundary.id, oldCancelled.id, recentHistory.id, thesisK.id]) {
      assert.equal(items.get(id)!.isInactive, false, `isInactive salah untuk ${id}`);
    }
    assert.equal(items.get(recentEvent.id)!.completedGuidanceSchedules, 1);
    assert.equal(items.get(thesisK.id)!.completedGuidanceSchedules, MIN_GUIDANCE_SESSIONS);
    assert.equal(items.get(old.id)!.completedGuidanceSchedules, 0);
  });

  it('inactive mengikuti scope dosen dan sama dengan inactiveStudents dashboard', async () => {
    const d1 = await agentDosen1.get(`${BASE}/theses?inactive=true`);
    assert.equal(d1.status, 200);
    assert.deepEqual(idsOf(d1.body), [old.id, oldHistory.id].sort());
    const summary = await agentDosen1.get(`${BASE}/dashboard/summary`);
    assert.equal(summary.body.data.inactiveStudents, 2);

    const d2 = await agentDosen2.get(`${BASE}/theses?inactive=true`);
    assert.equal(d2.status, 200);
    assert.ok(!idsOf(d2.body).includes(old.id));
  });

  it('dashboard admin: inactiveTheses sama dengan total GET /theses?inactive=true', async () => {
    const [summary, list] = await Promise.all([
      agentAdmin.get(`${BASE}/dashboard/summary`),
      agentAdmin.get(`${BASE}/theses?inactive=true`),
    ]);
    assert.equal(summary.status, 200);
    assert.ok(summary.body.data.inactiveTheses >= 2);
    assert.equal(summary.body.data.inactiveTheses, list.body.meta.totalItems);
  });

  it('dashboard mahasiswa memuat indikator skripsinya sendiri', async () => {
    const res = await agentMhsOld.get(`${BASE}/dashboard/summary`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.thesis.id, old.id);
    assert.equal(res.body.data.thesis.isInactive, true);
    assert.equal(res.body.data.thesis.completedGuidanceSchedules, 0);
  });

  it('inactive selain "true" -> 400 VALIDATION_ERROR dengan details', async () => {
    for (const value of ['false', 'TRUE', '1']) {
      const res = await agentAdmin.get(`${BASE}/theses?inactive=${value}`);
      assert.equal(res.status, 400, value);
      assert.equal(res.body.error.details[0].field, 'inactive');
    }
  });

  it('kartu: sesi COMPLETED urut waktu, aktor penanda selesai, catatan tertaut beserta koreksinya, ringkasan terpenuhi', async () => {
    const res = await agentMhsK.get(`${BASE}/theses/${thesisK.id}/guidance-card`);
    assert.equal(res.status, 200);
    const card = res.body.data;
    assert.equal(card.thesis.id, thesisK.id);
    assert.equal(card.student.name, 'mon-ikrt');
    assert.equal(card.supervisor.id, dosen1.id);
    assert.equal(card.supervisor.isActive, true);
    assert.deepEqual(card.sessions.map((s: { id: string }) => s.id), kSessions.map((s) => s.id));
    assert.deepEqual(card.sessions.map((s: { number: number }) => s.number), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(card.sessions[0].completedBy.id, dosen1.id);
    const contents = (session: { notes: { content: string }[] }) => session.notes.map((note) => note.content);
    assert.deepEqual(contents(card.sessions[2]), ['Catatan sesi ketiga', 'Koreksi pertama', 'Koreksi kedua']);
    const [original, first, second] = card.sessions[2].notes;
    assert.equal(original.correctsNoteId, null);
    assert.equal(first.correctsNoteId, original.id);
    assert.equal(second.correctsNoteId, first.id);
    assert.deepEqual(contents(card.sessions[5]), ['Koreksi di sesi lain']);
    assert.equal(card.sessions[5].notes[0].correctsNoteId, second.id);
    assert.equal(card.sessions[0].notes.length, 0);
    const all = card.sessions.flatMap(contents);
    assert.ok(!all.includes('Catatan umum') && !all.includes('Koreksi catatan umum'));
    assert.deepEqual(card.summary, { completed: 8, minimum: MIN_GUIDANCE_SESSIONS, fulfilled: true });
    assert.equal(card.truncated, false);
  });

  it('kartu: kurang dari 8 sesi -> fulfilled false', async () => {
    const res = await agentAdmin.get(`${BASE}/theses/${recentEvent.id}/guidance-card`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.summary, { completed: 1, minimum: MIN_GUIDANCE_SESSIONS, fulfilled: false });
  });

  it('kartu mengikuti scope: admin dan pembimbing 200, lainnya 404', async () => {
    const path = `${BASE}/theses/${thesisK.id}/guidance-card`;
    assert.equal((await agentAdmin.get(path)).status, 200);
    assert.equal((await agentDosen1.get(path)).status, 200);
    const dosenLain = await agentDosen2.get(path);
    assert.equal(dosenLain.status, 404);
    assert.equal(dosenLain.body.error.code, 'NOT_FOUND');
    assert.equal((await agentMhs1.get(path)).status, 404);
    assert.equal((await agentAdmin.get(`${BASE}/theses/${randomUUID()}/guidance-card`)).status, 404);
  });

  it('kartu: tanpa sesi 401, id bukan UUID atau query asing 400', async () => {
    assert.equal((await request(app).get(`${BASE}/theses/${thesisK.id}/guidance-card`)).status, 401);
    assert.equal((await agentAdmin.get(`${BASE}/theses/bukan-uuid/guidance-card`)).status, 400);
    assert.equal((await agentAdmin.get(`${BASE}/theses/${thesisK.id}/guidance-card?print=1`)).status, 400);
  });
});
