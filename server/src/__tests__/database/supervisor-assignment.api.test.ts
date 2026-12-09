import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import type { ThesisStatus } from '../../generated/prisma/enums.js';
import { cleanup, loginAs, makeThesis, makeUser } from './auth-helpers.js';

/** SBS-06: penetapan dan penggantian pembimbing lewat HTTP (api-contract §4, CLR-002, DCR-001, F3-01..F3-04). */

const SUFFIX = '@sbs06sup.test.example.test';
const config = loadEnv();
const app = createApp(config);
const ORIGIN = config.clientOrigin;
const API = '/api/v1/theses';
const prisma = getPrismaClient();

type Session = Awaited<ReturnType<typeof loginAs>>;

async function login(role: 'ADMIN' | 'DOSEN' | 'MAHASISWA', tag: string) {
  const user = await makeUser(SUFFIX, tag, role);
  const session = await loginAs(app, ORIGIN, user.email);
  assert.equal(session.res.status, 200, 'login gagal');
  return { user, session };
}

const assign = (session: Session, thesisId: string, body: unknown) =>
  session.agent.patch(`${API}/${thesisId}/supervisor-assignment`)
    .set('Origin', ORIGIN).set('X-CSRF-Token', session.csrf).send(body as object);
const history = (session: Session, thesisId: string, qs = '') =>
  session.agent.get(`${API}/${thesisId}/supervisor-assignments${qs}`);
type HttpResponse = Awaited<ReturnType<typeof history>>;

function expectError(res: HttpResponse, status: number, code: string) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, code);
}
const fields = (res: HttpResponse): string[] =>
  (res.body.error.details ?? []).map((d: { field: string }) => d.field);

async function newThesis(tag: string, status: ThesisStatus = 'ACTIVE') {
  const student = await login('MAHASISWA', `${tag}-mhs`);
  const thesis = await makeThesis(student.user.id, `Skripsi ${tag}`);
  if (status !== 'ACTIVE') await prisma.thesis.update({ where: { id: thesis.id }, data: { status } });
  return { ...student, thesis };
}
const activeCount = (thesisId: string) => prisma.supervisorAssignment.count({ where: { thesisId, endedAt: null } });

let admin: Session, admin2: Session, adminId: string;
let dosenA: { user: { id: string }; session: Session };
let dosenB: { user: { id: string }; session: Session };
let dosenC: { user: { id: string }; session: Session };

before(async () => {
  await cleanup(SUFFIX);
  const a = await login('ADMIN', 'sv-admin');
  admin = a.session;
  adminId = a.user.id;
  admin2 = (await login('ADMIN', 'sv-admin2')).session;
  dosenA = await login('DOSEN', 'sv-dosena');
  dosenB = await login('DOSEN', 'sv-dosenb');
  dosenC = await login('DOSEN', 'sv-dosenc');
});
after(async () => {
  await cleanup(SUFFIX);
  await prisma.$disconnect();
});

describe('alur penetapan dan penggantian (F3-01..F3-03)', () => {
  let student: { user: { id: string }; session: Session };
  let thesisId: string;

  before(async () => {
    const t = await newThesis('alur');
    student = t;
    thesisId = t.thesis.id;
  });

  it('validasi: target non-DOSEN, DOSEN nonaktif, UUID tidak valid, body kosong -> 400', async () => {
    const inactive = await makeUser(SUFFIX, 'sv-dosen-off', 'DOSEN', 'INACTIVE');
    for (const supervisorId of [student.user.id, inactive.id, randomUUID()]) {
      const res = await assign(admin, thesisId, { supervisorId });
      expectError(res, 400, 'VALIDATION_ERROR');
      assert.deepEqual(fields(res), ['supervisorId']);
    }
    expectError(await assign(admin, thesisId, { supervisorId: 'abc' }), 400, 'VALIDATION_ERROR');
    expectError(await assign(admin, thesisId, {}), 400, 'VALIDATION_ERROR');
    assert.equal(await activeCount(thesisId), 0);
  });

  it('skripsi tidak ada -> 404, ID bukan UUID -> 400', async () => {
    expectError(await assign(admin, randomUUID(), { supervisorId: dosenA.user.id }), 404, 'NOT_FOUND');
    const bad = await assign(admin, 'abc', { supervisorId: dosenA.user.id });
    expectError(bad, 400, 'VALIDATION_ERROR');
    assert.deepEqual(fields(bad), ['id']);
  });

  it('F3-01: penetapan pertama membuat satu assignment aktif dan memajukan tahap', async () => {
    const res = await assign(admin, thesisId, { supervisorId: dosenA.user.id });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.supervisor.id, dosenA.user.id);
    assert.equal(res.body.data.endedAt, null);
    assert.equal(res.body.data.replacedAssignmentId, null);
    assert.equal(res.body.data.thesisStage, 'SUPERVISOR_ASSIGNED');

    assert.equal(await activeCount(thesisId), 1);
    const thesis = await prisma.thesis.findUniqueOrThrow({ where: { id: thesisId }, include: { stageHistories: true } });
    assert.equal(thesis.currentStage, 'SUPERVISOR_ASSIGNED');
    const events = thesis.stageHistories.filter((h) => h.sourceEvent === 'SUPERVISOR_ASSIGNED');
    assert.equal(events.length, 1);
    assert.equal(events[0]!.actorId, adminId);
    assert.equal(events[0]!.stage, 'SUPERVISOR_ASSIGNED');
  });

  it('dosen yang sama ditetapkan lagi -> 409 INVALID_STATE_TRANSITION', async () => {
    expectError(await assign(admin, thesisId, { supervisorId: dosenA.user.id }), 409, 'INVALID_STATE_TRANSITION');
    assert.equal(await activeCount(thesisId), 1);
  });

  it('F3-02: mengganti tanpa endReason (kosong atau spasi) -> 400, pembimbing lama tetap', async () => {
    for (const body of [{ supervisorId: dosenB.user.id }, { supervisorId: dosenB.user.id, endReason: '   ' }]) {
      const res = await assign(admin, thesisId, body);
      expectError(res, 400, 'VALIDATION_ERROR');
      assert.deepEqual(fields(res), ['endReason']);
    }
    const active = await prisma.supervisorAssignment.findFirstOrThrow({ where: { thesisId, endedAt: null } });
    assert.equal(active.supervisorId, dosenA.user.id);
  });

  it('F3-03: mengganti dengan endReason menutup assignment lama dan menyimpan histori', async () => {
    const res = await assign(admin, thesisId, { supervisorId: dosenB.user.id, endReason: 'Dosen cuti studi' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.ok(res.body.data.replacedAssignmentId);

    const all = await prisma.supervisorAssignment.findMany({ where: { thesisId } });
    assert.equal(all.length, 2);
    assert.equal(all.filter((a) => a.endedAt === null).length, 1);
    const old = all.find((a) => a.supervisorId === dosenA.user.id)!;
    assert.notEqual(old.endedAt, null);
    assert.equal(old.endReason, 'Dosen cuti studi');
    // Penggantian tidak mengubah tahap dan tidak menambah riwayat tahap (CLR-002)
    const thesis = await prisma.thesis.findUniqueOrThrow({ where: { id: thesisId }, include: { stageHistories: true } });
    assert.equal(thesis.currentStage, 'SUPERVISOR_ASSIGNED');
    assert.equal(thesis.stageHistories.filter((h) => h.sourceEvent === 'SUPERVISOR_ASSIGNED').length, 1);
  });

  it('mantan pembimbing kehilangan akses operasional (404), pembimbing baru dan mahasiswa tetap bisa', async () => {
    expectError(await history(dosenA.session, thesisId), 404, 'NOT_FOUND');
    expectError(await dosenA.session.agent.get(`${API}/${thesisId}`), 404, 'NOT_FOUND');
    assert.equal((await dosenB.session.agent.get(`${API}/${thesisId}`)).status, 200);
    assert.equal((await history(dosenB.session, thesisId)).status, 200);
    assert.equal((await history(student.session, thesisId)).status, 200);
  });

  it('dosen lain tanpa assignment (lintas assignment) dan mahasiswa lain -> 404', async () => {
    expectError(await history(dosenC.session, thesisId), 404, 'NOT_FOUND');
    const other = await newThesis('lain');
    expectError(await history(other.session, thesisId), 404, 'NOT_FOUND');
    expectError(await history(dosenB.session, other.thesis.id), 404, 'NOT_FOUND');
  });

  it('riwayat: ADMIN melihat seluruhnya, DOSEN dan MAHASISWA hanya assignment aktif tanpa data admin', async () => {
    const asAdmin = await history(admin, thesisId);
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.body.data.length, 2);
    assert.equal(asAdmin.body.data[0].supervisor.id, dosenB.user.id); // terbaru dulu
    assert.equal(asAdmin.body.data[1].endReason, 'Dosen cuti studi');
    assert.equal(asAdmin.body.data[0].assignedBy.id, adminId);

    for (const s of [dosenB.session, student.session]) {
      const res = await history(s, thesisId);
      assert.equal(res.body.data.length, 1);
      assert.equal(res.body.data[0].supervisor.id, dosenB.user.id);
      assert.equal(res.body.data[0].endedAt, null);
      assert.equal('endReason' in res.body.data[0], false);
      assert.equal('assignedBy' in res.body.data[0], false);
    }
    expectError(await history(admin, thesisId, '?foo=1'), 400, 'VALIDATION_ERROR');
  });
});

describe('penetapan bersamaan (F3-04)', () => {
  it('dua penetapan dosen yang sama bersamaan: satu 200, satu 409, tepat satu assignment aktif', async () => {
    const { thesis } = await newThesis('paralel');
    const results = await Promise.all([
      assign(admin, thesis.id, { supervisorId: dosenA.user.id }),
      assign(admin2, thesis.id, { supervisorId: dosenA.user.id }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    expectError(results.find((r) => r.status === 409)!, 409, 'INVALID_STATE_TRANSITION');
    assert.equal(await activeCount(thesis.id), 1);
    const events = await prisma.thesisStageHistory.count({ where: { thesisId: thesis.id, sourceEvent: 'SUPERVISOR_ASSIGNED' } });
    assert.equal(events, 1);
  });
  it('dua penetapan dosen berbeda bersamaan: satu 200, yang kalah 400 endReason, tepat satu assignment aktif', async () => {
    // Request yang kalah menunggu kunci baris Thesis, lalu melihat pembimbing aktif yang
    // baru dibuat sehingga diperlakukan sebagai penggantian tanpa endReason (F3-04).
    const { thesis } = await newThesis('paralel-beda');
    const results = await Promise.all([
      assign(admin, thesis.id, { supervisorId: dosenB.user.id }),
      assign(admin2, thesis.id, { supervisorId: dosenC.user.id }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
    const loser = results.find((r) => r.status === 400)!;
    expectError(loser, 400, 'VALIDATION_ERROR');
    assert.deepEqual(fields(loser), ['endReason']);
    assert.equal(await activeCount(thesis.id), 1);
    const winner = results.find((r) => r.status === 200)!;
    const active = await prisma.supervisorAssignment.findFirstOrThrow({ where: { thesisId: thesis.id, endedAt: null } });
    assert.equal(active.supervisorId, winner.body.data.supervisor.id);
    const events = await prisma.thesisStageHistory.count({ where: { thesisId: thesis.id, sourceEvent: 'SUPERVISOR_ASSIGNED' } });
    assert.equal(events, 1);
  });
});

describe('skripsi final (DCR-001)', () => {
  for (const [status, code] of [['COMPLETED', 'THESIS_COMPLETED'], ['CANCELLED', 'THESIS_CANCELLED']] as const) {
    it(`skripsi ${status} -> 409 ${code}, tanpa assignment baru`, async () => {
      const { thesis } = await newThesis(`final-${status.toLowerCase()}`, status);
      expectError(await assign(admin, thesis.id, { supervisorId: dosenA.user.id }), 409, code);
      assert.equal(await prisma.supervisorAssignment.count({ where: { thesisId: thesis.id } }), 0);
    });
  }
});

describe('RBAC dan CSRF', () => {
  it('DOSEN dan MAHASISWA tidak dapat menetapkan pembimbing -> 403', async () => {
    const { thesis, session } = await newThesis('rbac');
    for (const s of [dosenA.session, session]) {
      expectError(await assign(s, thesis.id, { supervisorId: dosenA.user.id }), 403, 'FORBIDDEN');
    }
    assert.equal(await activeCount(thesis.id), 0);
  });

  it('tanpa sesi 401, tanpa token CSRF 403, Origin asing 403', async () => {
    const { thesis } = await newThesis('csrf');
    expectError(await request(app).get(`${API}/${thesis.id}/supervisor-assignments`), 401, 'UNAUTHENTICATED');
    const noCsrf = await admin.agent.patch(`${API}/${thesis.id}/supervisor-assignment`)
      .set('Origin', ORIGIN).send({ supervisorId: dosenA.user.id });
    expectError(noCsrf, 403, 'CSRF_INVALID');
    const foreign = await admin.agent.patch(`${API}/${thesis.id}/supervisor-assignment`)
      .set('Origin', 'http://evil.example').set('X-CSRF-Token', admin.csrf).send({ supervisorId: dosenA.user.id });
    assert.equal(foreign.status, 403);
    assert.equal(await activeCount(thesis.id), 0);
  });

  it('studentId atau assignedById di body diabaikan, assignedById selalu admin sesi', async () => {
    const { thesis, user } = await newThesis('abaikan');
    const res = await assign(admin, thesis.id, { supervisorId: dosenA.user.id, assignedById: user.id, thesisId: randomUUID() });
    assert.equal(res.status, 200);
    const row = await prisma.supervisorAssignment.findFirstOrThrow({ where: { thesisId: thesis.id } });
    assert.equal(row.assignedById, adminId);
  });
});
