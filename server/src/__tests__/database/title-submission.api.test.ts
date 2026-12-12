import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import type { ThesisStatus, TitleSubmissionStatus } from '../../generated/prisma/enums.js';
import { cleanup, loginAs, makeUser } from './auth-helpers.js';

/**
 * SBS-07: pengajuan dan persetujuan judul lewat HTTP (api-contract §3, CLR-005, CLR-012, DCR-001).
 * Semua request melewati sesi, Origin, CSRF, dan RBAC sungguhan terhadap PostgreSQL.
 */

const SUFFIX = '@sbs07ttl.test.example.test';
const config = loadEnv();
const app = createApp(config);
const ORIGIN = config.clientOrigin;
const BASE = '/api/v1/title-submissions';
const prisma = getPrismaClient();

type Session = Awaited<ReturnType<typeof loginAs>>;
type Method = 'post' | 'patch';

let counter = 0;
const tag = (prefix: string) => `${prefix}-${++counter}`;

async function login(role: 'ADMIN' | 'DOSEN' | 'MAHASISWA', prefix: string) {
  const user = await makeUser(SUFFIX, tag(prefix), role);
  const session = await loginAs(app, ORIGIN, user.email);
  assert.equal(session.res.status, 200, 'login gagal');
  return { user, session };
}

function write(session: Session, method: Method, path: string, body?: unknown) {
  const req = session.agent[method](`${BASE}${path}`).set('Origin', ORIGIN).set('X-CSRF-Token', session.csrf);
  return body === undefined ? req : req.send(body as object);
}

const read = (session: Session, path = '') => session.agent.get(`${BASE}${path}`);

type HttpResponse = Awaited<ReturnType<typeof read>>;

function expectError(res: HttpResponse, status: number, code: string) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, code);
}

const validTitle = (label: string) => `Rancang Bangun Sistem ${label}`;

/** Pengajuan langsung di database untuk menyiapkan status awal tertentu. */
function seedSubmission(studentId: string, status: TitleSubmissionStatus, title = validTitle(tag('seed'))) {
  return prisma.titleSubmission.create({
    data: { studentId, title, status, submittedAt: status === 'DRAFT' ? null : new Date() },
  });
}

async function seedThesis(studentId: string, status: ThesisStatus) {
  const submission = await seedSubmission(studentId, 'APPROVED');
  return prisma.thesis.create({
    data: { sourceSubmissionId: submission.id, studentId, title: submission.title, currentStage: 'TITLE_APPROVED', status },
  });
}

let admin: Session, admin2: Session, dosen: Session, mhsA: Session, mhsB: Session;
let mhsAId: string, mhsBId: string, adminId: string;

before(async () => {
  await cleanup(SUFFIX);
  const a = await login('ADMIN', 'ttl-admin');
  admin = a.session;
  adminId = a.user.id;
  admin2 = (await login('ADMIN', 'ttl-admin2')).session;
  dosen = (await login('DOSEN', 'ttl-dosen')).session;
  const ma = await login('MAHASISWA', 'ttl-mhsa');
  mhsA = ma.session;
  mhsAId = ma.user.id;
  const mb = await login('MAHASISWA', 'ttl-mhsb');
  mhsB = mb.session;
  mhsBId = mb.user.id;
});

after(async () => {
  await cleanup(SUFFIX);
  await prisma.$disconnect();
});

describe('alur mahasiswa (UC-11, F1)', () => {
  it('F1-01: membuat draf, mengubah, lalu mengirim', async () => {
    const created = await write(mhsA, 'post', '', { title: '  Sistem Bimbingan Skripsi Berbasis Web  ', abstract: '' });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.status, 'DRAFT');
    assert.equal(created.body.data.title, 'Sistem Bimbingan Skripsi Berbasis Web');
    assert.equal(created.body.data.abstract, null);
    const id = created.body.data.id as string;

    const patched = await write(mhsA, 'patch', `/${id}`, { abstract: 'Abstrak singkat.' });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.data.abstract, 'Abstrak singkat.');
    assert.equal(patched.body.data.title, 'Sistem Bimbingan Skripsi Berbasis Web');

    const submitted = await write(mhsA, 'post', `/${id}/submit`);
    assert.equal(submitted.status, 200);
    assert.equal(submitted.body.data.status, 'SUBMITTED');
    assert.ok(submitted.body.data.submittedAt);

    expectError(await write(mhsA, 'post', `/${id}/submit`), 409, 'INVALID_STATE_TRANSITION');
    // F1-04: isi tidak dapat diubah setelah DRAFT
    expectError(await write(mhsA, 'patch', `/${id}`, { title: validTitle('baru') }), 409, 'INVALID_STATE_TRANSITION');

    await write(mhsA, 'post', `/${id}/withdraw`);
  });

  it('RBAC-06: studentId di body diabaikan, pengajuan milik user sesi', async () => {
    const res = await write(mhsB, 'post', '', { title: validTitle('RBAC-06'), studentId: mhsAId, status: 'APPROVED' });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.studentId, mhsBId);
    assert.equal(res.body.data.status, 'DRAFT');
    await write(mhsB, 'post', `/${res.body.data.id}/withdraw`);
  });

  it('F1-02: pengajuan aktif kedua ditolak 409 ACTIVE_SUBMISSION_EXISTS', async () => {
    const first = await write(mhsA, 'post', '', { title: validTitle('aktif pertama') });
    assert.equal(first.status, 201);
    expectError(await write(mhsA, 'post', '', { title: validTitle('aktif kedua') }), 409, 'ACTIVE_SUBMISSION_EXISTS');
    await write(mhsA, 'post', `/${first.body.data.id}/withdraw`);
  });

  it('F1-02: dua request pembuatan bersamaan hanya menyimpan satu pengajuan', async () => {
    const { user, session } = await login('MAHASISWA', 'ttl-paralel');
    const results = await Promise.all([
      write(session, 'post', '', { title: validTitle('paralel satu') }),
      write(session, 'post', '', { title: validTitle('paralel dua') }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409]);
    expectError(results.find((r) => r.status === 409)!, 409, 'ACTIVE_SUBMISSION_EXISTS');
    assert.equal(await prisma.titleSubmission.count({ where: { studentId: user.id } }), 1);
  });

  it('F1-03: menarik pengajuan lalu mengajukan ulang sebagai record baru', async () => {
    const first = await write(mhsA, 'post', '', { title: validTitle('ditarik') });
    const id = first.body.data.id as string;
    const withdrawn = await write(mhsA, 'post', `/${id}/withdraw`, { note: 'Ganti topik' });
    assert.equal(withdrawn.status, 200);
    assert.equal(withdrawn.body.data.status, 'WITHDRAWN');
    assert.equal(withdrawn.body.data.decisions.length, 1);
    assert.equal(withdrawn.body.data.decisions[0].decision, 'WITHDRAWN');
    assert.equal(withdrawn.body.data.decisions[0].actorId, mhsAId);
    assert.equal(withdrawn.body.data.decisions[0].note, 'Ganti topik');

    expectError(await write(mhsA, 'post', `/${id}/withdraw`), 409, 'INVALID_STATE_TRANSITION');

    const again = await write(mhsA, 'post', '', { title: validTitle('ajukan ulang') });
    assert.equal(again.status, 201);
    assert.notEqual(again.body.data.id, id);
    const old = await prisma.titleSubmission.findUniqueOrThrow({ where: { id } });
    assert.equal(old.status, 'WITHDRAWN');
    await write(mhsA, 'post', `/${again.body.data.id}/withdraw`);
  });

  it('dapat menarik pengajuan SUBMITTED dan UNDER_REVIEW', async () => {
    for (const status of ['SUBMITTED', 'UNDER_REVIEW'] as const) {
      const row = await seedSubmission(mhsAId, status);
      const res = await write(mhsA, 'post', `/${row.id}/withdraw`);
      assert.equal(res.status, 200, status);
      assert.equal(res.body.data.status, 'WITHDRAWN');
    }
  });

  it('validasi body membalas 400 dengan details per field', async () => {
    const short = await write(mhsA, 'post', '', { title: 'Pendek' });
    expectError(short, 400, 'VALIDATION_ERROR');
    assert.equal(short.body.error.details[0].field, 'title');

    const longAbstract = await write(mhsA, 'post', '', { title: validTitle('abstrak'), abstract: 'a'.repeat(5001) });
    expectError(longAbstract, 400, 'VALIDATION_ERROR');
    assert.equal(longAbstract.body.error.details[0].field, 'abstract');

    const draft = await seedSubmission(mhsAId, 'DRAFT');
    const empty = await write(mhsA, 'patch', `/${draft.id}`, {});
    expectError(empty, 400, 'VALIDATION_ERROR');
    const longNote = await write(mhsA, 'post', `/${draft.id}/withdraw`, { note: 'x'.repeat(501) });
    expectError(longNote, 400, 'VALIDATION_ERROR');
    assert.equal(longNote.body.error.details[0].field, 'note');
    await write(mhsA, 'post', `/${draft.id}/withdraw`);
  });

  it('SEC-06: judul berisi markup disimpan dan dikembalikan apa adanya sebagai teks', async () => {
    const title = '<script>alert(1)</script> Sistem Informasi Skripsi';
    const res = await write(mhsA, 'post', '', { title });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.title, title);
    assert.match(res.headers['content-type'] ?? '', /application\/json/);
    await write(mhsA, 'post', `/${res.body.data.id}/withdraw`);
  });
});

describe('anti-IDOR dan RBAC', () => {
  let ownedByA: string;

  before(async () => {
    ownedByA = (await seedSubmission(mhsAId, 'DRAFT', validTitle('milik A'))).id;
  });

  after(async () => {
    await prisma.titleSubmission.update({ where: { id: ownedByA }, data: { status: 'WITHDRAWN' } });
  });

  it('mahasiswa lain menerima 404 untuk baca, ubah, kirim, dan tarik', async () => {
    expectError(await read(mhsB, `/${ownedByA}`), 404, 'NOT_FOUND');
    expectError(await write(mhsB, 'patch', `/${ownedByA}`, { title: validTitle('curian') }), 404, 'NOT_FOUND');
    expectError(await write(mhsB, 'post', `/${ownedByA}/submit`), 404, 'NOT_FOUND');
    expectError(await write(mhsB, 'post', `/${ownedByA}/withdraw`), 404, 'NOT_FOUND');
    const list = await read(mhsB, '?pageSize=100');
    assert.ok(list.body.data.every((s: { studentId: string }) => s.studentId === mhsBId));
    const row = await prisma.titleSubmission.findUniqueOrThrow({ where: { id: ownedByA } });
    assert.equal(row.status, 'DRAFT');
  });

  it('RBAC-05: dosen ditolak 403 pada semua endpoint pengajuan', async () => {
    expectError(await read(dosen), 403, 'FORBIDDEN');
    expectError(await read(dosen, `/${ownedByA}`), 403, 'FORBIDDEN');
    expectError(await write(dosen, 'post', '', { title: validTitle('dosen') }), 403, 'FORBIDDEN');
    expectError(await write(dosen, 'post', `/${ownedByA}/start-review`), 403, 'FORBIDDEN');
  });

  it('F2-03: mahasiswa tidak dapat memulai tinjauan atau memutus', async () => {
    expectError(await write(mhsA, 'post', `/${ownedByA}/start-review`), 403, 'FORBIDDEN');
    expectError(await write(mhsA, 'patch', `/${ownedByA}/review`, { decision: 'APPROVED' }), 403, 'FORBIDDEN');
  });

  it('admin tidak dapat membuat atau mengubah pengajuan mahasiswa', async () => {
    expectError(await write(admin, 'post', '', { title: validTitle('admin') }), 403, 'FORBIDDEN');
    expectError(await write(admin, 'patch', `/${ownedByA}`, { title: validTitle('admin') }), 403, 'FORBIDDEN');
  });

  it('tanpa sesi 401, tanpa token CSRF 403 CSRF_INVALID', async () => {
    expectError(await request(app).get(BASE), 401, 'UNAUTHENTICATED');
    const noCsrf = await mhsA.agent.post(BASE).set('Origin', ORIGIN).send({ title: validTitle('csrf') });
    expectError(noCsrf, 403, 'CSRF_INVALID');
  });

  it('ID bukan UUID dibalas 400, UUID yang tidak ada dibalas 404', async () => {
    const bad = await read(admin, '/abc');
    expectError(bad, 400, 'VALIDATION_ERROR');
    assert.equal(bad.body.error.details[0].field, 'id');
    expectError(await write(admin, 'post', '/abc/start-review'), 400, 'VALIDATION_ERROR');
    expectError(await read(admin, `/${randomUUID()}`), 404, 'NOT_FOUND');
  });

  it('detail admin memuat aktor keputusan, detail mahasiswa tidak', async () => {
    const { user, session } = await login('MAHASISWA', 'ttl-detail');
    const row = await seedSubmission(user.id, 'DRAFT');
    await write(session, 'post', `/${row.id}/withdraw`, { note: 'Tarik' });
    const asAdmin = await read(admin, `/${row.id}`);
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.body.data.decisions[0].actor.id, user.id);
    const asOwner = await read(session, `/${row.id}`);
    assert.equal(asOwner.status, 200);
    assert.equal(asOwner.body.data.decisions[0].actor, undefined);
  });
});

describe('peninjauan admin (UC-03, F2, CLR-012)', () => {
  it('start-review hanya dari SUBMITTED', async () => {
    const draft = await seedSubmission(mhsBId, 'DRAFT');
    expectError(await write(admin, 'post', `/${draft.id}/start-review`), 409, 'INVALID_STATE_TRANSITION');
    await prisma.titleSubmission.update({ where: { id: draft.id }, data: { status: 'SUBMITTED', submittedAt: new Date() } });
    const res = await write(admin, 'post', `/${draft.id}/start-review`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'UNDER_REVIEW');
    expectError(await write(admin, 'post', `/${draft.id}/start-review`), 409, 'INVALID_STATE_TRANSITION');
    await prisma.titleSubmission.update({ where: { id: draft.id }, data: { status: 'WITHDRAWN' } });
  });

  it('CLR-012: keputusan langsung dari SUBMITTED ditolak tanpa menulis apa pun', async () => {
    const row = await seedSubmission(mhsBId, 'SUBMITTED');
    for (const decision of ['APPROVED', 'REJECTED'] as const) {
      const res = await write(admin, 'patch', `/${row.id}/review`, { decision, note: 'Langsung diputus' });
      expectError(res, 409, 'INVALID_STATE_TRANSITION');
    }
    assert.equal((await prisma.titleSubmission.findUniqueOrThrow({ where: { id: row.id } })).status, 'SUBMITTED');
    assert.equal(await prisma.submissionDecision.count({ where: { submissionId: row.id } }), 0);
    assert.equal(await prisma.thesis.count({ where: { sourceSubmissionId: row.id } }), 0);
    await prisma.titleSubmission.update({ where: { id: row.id }, data: { status: 'WITHDRAWN' } });
  });

  it('F2-02: menolak tanpa catatan 400, dengan catatan tersimpan tanpa Thesis, lalu boleh ajukan ulang', async () => {
    const { user, session } = await login('MAHASISWA', 'ttl-ditolak');
    const row = await seedSubmission(user.id, 'UNDER_REVIEW');

    const noNote = await write(admin, 'patch', `/${row.id}/review`, { decision: 'REJECTED', note: '   ' });
    expectError(noNote, 400, 'VALIDATION_ERROR');
    assert.equal(noNote.body.error.details[0].field, 'note');
    expectError(await write(admin, 'patch', `/${row.id}/review`, { decision: 'MAYBE' }), 400, 'VALIDATION_ERROR');

    const rejected = await write(admin, 'patch', `/${row.id}/review`, { decision: 'REJECTED', note: 'Ruang lingkup terlalu luas' });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.status, 'REJECTED');
    assert.equal(rejected.body.data.thesisId, null);
    assert.equal(rejected.body.data.decisions.length, 1);
    assert.equal(rejected.body.data.decisions[0].note, 'Ruang lingkup terlalu luas');
    assert.equal(await prisma.thesis.count({ where: { studentId: user.id } }), 0);

    expectError(await write(admin, 'patch', `/${row.id}/review`, { decision: 'APPROVED' }), 409, 'INVALID_STATE_TRANSITION');
    const again = await write(session, 'post', '', { title: validTitle('setelah ditolak') });
    assert.equal(again.status, 201);
  });

  it('F2-01: menyetujui membuat tepat satu Thesis dan histori TITLE_APPROVED secara atomik', async () => {
    const { user } = await login('MAHASISWA', 'ttl-disetujui');
    const row = await seedSubmission(user.id, 'UNDER_REVIEW', validTitle('disetujui'));

    const res = await write(admin, 'patch', `/${row.id}/review`, { decision: 'APPROVED', note: 'Layak dilanjutkan' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.status, 'APPROVED');
    assert.ok(res.body.data.thesisId);

    const thesis = await prisma.thesis.findUniqueOrThrow({
      where: { id: res.body.data.thesisId },
      include: { stageHistories: true },
    });
    assert.equal(thesis.sourceSubmissionId, row.id);
    assert.equal(thesis.studentId, user.id);
    assert.equal(thesis.title, row.title);
    assert.equal(thesis.status, 'ACTIVE');
    assert.equal(thesis.currentStage, 'TITLE_APPROVED');
    assert.equal(thesis.stageHistories.length, 1);
    assert.equal(thesis.stageHistories[0]!.sourceEvent, 'TITLE_APPROVED');
    assert.equal(thesis.stageHistories[0]!.actorId, adminId);

    const decisions = await prisma.submissionDecision.findMany({ where: { submissionId: row.id } });
    assert.equal(decisions.length, 1);
    assert.equal(decisions[0]!.decision, 'APPROVED');
    assert.equal(decisions[0]!.actorId, adminId);
  });

  it('F2-01: dua admin menyetujui bersamaan hanya menghasilkan satu Thesis', async () => {
    const { user } = await login('MAHASISWA', 'ttl-approve-paralel');
    const row = await seedSubmission(user.id, 'UNDER_REVIEW');
    const results = await Promise.all([
      // UI mengirim `note: null` saat catatan persetujuan kosong
      write(admin, 'patch', `/${row.id}/review`, { decision: 'APPROVED', note: null }),
      write(admin2, 'patch', `/${row.id}/review`, { decision: 'APPROVED', note: null }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await prisma.thesis.count({ where: { sourceSubmissionId: row.id } }), 1);
    assert.equal(await prisma.submissionDecision.count({ where: { submissionId: row.id } }), 1);
    assert.equal(await prisma.thesisStageHistory.count({ where: { thesis: { sourceSubmissionId: row.id } } }), 1);
  });

  it('rollback: kegagalan membuat Thesis membatalkan status dan keputusan', async () => {
    const { user } = await login('MAHASISWA', 'ttl-rollback');
    const row = await seedSubmission(user.id, 'UNDER_REVIEW');
    // Thesis CANCELLED yang memakai sourceSubmissionId sama: lolos cek DCR-001,
    // tetapi insert Thesis baru melanggar unique sourceSubmissionId di tengah transaksi.
    await prisma.thesis.create({
      data: { sourceSubmissionId: row.id, studentId: user.id, title: row.title, currentStage: 'TITLE_APPROVED', status: 'CANCELLED' },
    });

    const res = await write(admin, 'patch', `/${row.id}/review`, { decision: 'APPROVED' });
    expectError(res, 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await prisma.titleSubmission.findUniqueOrThrow({ where: { id: row.id } })).status, 'UNDER_REVIEW');
    assert.equal(await prisma.submissionDecision.count({ where: { submissionId: row.id } }), 0);
    assert.equal(await prisma.thesis.count({ where: { sourceSubmissionId: row.id } }), 1);
    await prisma.titleSubmission.update({ where: { id: row.id }, data: { status: 'WITHDRAWN' } });
  });

  it('admin yang dinonaktifkan kehilangan akses (401)', async () => {
    const { user, session } = await login('ADMIN', 'ttl-admin-nonaktif');
    const row = await seedSubmission(mhsBId, 'SUBMITTED');
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
    expectError(await write(session, 'post', `/${row.id}/start-review`), 401, 'UNAUTHENTICATED');
    assert.equal((await prisma.titleSubmission.findUniqueOrThrow({ where: { id: row.id } })).status, 'SUBMITTED');
    await prisma.titleSubmission.update({ where: { id: row.id }, data: { status: 'WITHDRAWN' } });
  });
});

describe('satu skripsi per mahasiswa (DCR-001, F8-06)', () => {
  for (const status of ['ACTIVE', 'COMPLETED'] as const) {
    it(`mahasiswa dengan skripsi ${status} ditolak saat membuat, mengirim, dan disetujui`, async () => {
      const { user, session } = await login('MAHASISWA', `ttl-dcr-${status.toLowerCase()}`);
      await seedThesis(user.id, status);

      expectError(await write(session, 'post', '', { title: validTitle('kedua') }), 409, 'THESIS_ALREADY_EXISTS');

      const draft = await seedSubmission(user.id, 'DRAFT');
      expectError(await write(session, 'post', `/${draft.id}/submit`), 409, 'THESIS_ALREADY_EXISTS');
      await prisma.titleSubmission.update({ where: { id: draft.id }, data: { status: 'UNDER_REVIEW', submittedAt: new Date() } });

      expectError(await write(admin, 'patch', `/${draft.id}/review`, { decision: 'APPROVED' }), 409, 'THESIS_ALREADY_EXISTS');
      assert.equal((await prisma.titleSubmission.findUniqueOrThrow({ where: { id: draft.id } })).status, 'UNDER_REVIEW');
      assert.equal(await prisma.submissionDecision.count({ where: { submissionId: draft.id } }), 0);

      // Penolakan tetap boleh: tidak membentuk skripsi baru
      const rejected = await write(admin, 'patch', `/${draft.id}/review`, { decision: 'REJECTED', note: 'Sudah punya skripsi' });
      assert.equal(rejected.status, 200);
    });
  }

  it('skripsi CANCELLED tidak menghalangi pengajuan pengganti dan riwayat lama tetap utuh', async () => {
    const { user, session } = await login('MAHASISWA', 'ttl-dcr-cancelled');
    const old = await seedThesis(user.id, 'CANCELLED');
    const created = await write(session, 'post', '', { title: validTitle('pengganti') });
    assert.equal(created.status, 201);
    await write(session, 'post', `/${created.body.data.id}/submit`);
    await write(admin, 'post', `/${created.body.data.id}/start-review`);
    const approved = await write(admin, 'patch', `/${created.body.data.id}/review`, { decision: 'APPROVED' });
    assert.equal(approved.status, 200);
    const oldAfter = await prisma.thesis.findUniqueOrThrow({ where: { id: old.id } });
    assert.equal(oldAfter.status, 'CANCELLED');
    assert.equal(await prisma.thesis.count({ where: { studentId: user.id } }), 2);
  });
});

describe('daftar, filter, dan pagination (api-contract §1, §3)', () => {
  let student: { id: string };
  let session: Session;

  before(async () => {
    const s = await login('MAHASISWA', 'ttl-daftar');
    student = s.user;
    session = s.session;
    const rows: Array<[TitleSubmissionStatus, string, string]> = [
      ['REJECTED', 'Zqxfilter Analisis Sentimen', '2026-01-10T05:00:00.000Z'],
      ['WITHDRAWN', 'Zqxfilter Sistem Pakar', '2026-01-11T23:30:00.000Z'],
      ['UNDER_REVIEW', 'Zqxfilter Aplikasi Inventaris', '2026-01-12T08:00:00.000Z'],
    ];
    for (const [status, title, createdAt] of rows) {
      await prisma.titleSubmission.create({
        data: { studentId: student.id, title, status, createdAt: new Date(createdAt), submittedAt: new Date(createdAt) },
      });
    }
  });

  it('respons daftar berisi data array dan meta di tingkat atas', async () => {
    const res = await read(session, '?pageSize=2');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 2);
    assert.deepEqual(res.body.meta, { page: 1, pageSize: 2, totalItems: 3, totalPages: 2 });
    const page2 = await read(session, '?pageSize=2&page=2');
    assert.equal(page2.body.data.length, 1);
  });

  it('filter status, q, dan rentang tanggal inklusif', async () => {
    const byStatus = await read(session, '?status=REJECTED');
    assert.deepEqual(byStatus.body.data.map((s: { status: string }) => s.status), ['REJECTED']);

    const byQ = await read(session, '?q=sistem%20pakar');
    assert.deepEqual(byQ.body.data.map((s: { title: string }) => s.title), ['Zqxfilter Sistem Pakar']);

    const byDate = await read(session, '?from=2026-01-11&to=2026-01-11');
    assert.deepEqual(byDate.body.data.map((s: { title: string }) => s.title), ['Zqxfilter Sistem Pakar']);
  });

  it('admin mencari berdasarkan nama mahasiswa, mahasiswa lain tidak melihat data ini', async () => {
    const res = await read(admin, `?q=ttl-daftar&pageSize=100`);
    assert.equal(res.status, 200);
    assert.ok(res.body.meta.totalItems >= 3);
    assert.ok(res.body.data.every((s: { student: { id: string } }) => s.student.id === student.id));
    const other = await read(mhsB, '?q=Zqxfilter');
    assert.equal(other.body.meta.totalItems, 0);
  });

  it('query di luar allowlist atau tidak valid dibalas 400 dengan details', async () => {
    const cases: Array<[string, string]> = [
      ['?foo=1', 'foo'],
      ['?status=SELESAI', 'status'],
      ['?pageSize=101', 'pageSize'],
      [`?q=${'a'.repeat(101)}`, 'q'],
      ['?from=kemarin', 'from'],
      ['?from=2026-02-01&to=2026-01-01', 'to'],
      ['?sort=title', 'sort'],
    ];
    for (const [qs, field] of cases) {
      const res = await read(session, qs);
      expectError(res, 400, 'VALIDATION_ERROR');
      assert.ok(res.body.error.details.some((d: { field: string }) => d.field === field), `${qs} → ${field}`);
    }
  });
});
