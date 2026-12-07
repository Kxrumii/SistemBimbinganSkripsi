import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import {
  cleanup,
  loginAs,
  makeThesis,
  makeUser,
} from './auth-helpers.js';

const SUFFIX = '@sbs08guidance.test.example.test';
const config = loadEnv();
const app = createApp(config);
const prisma = getPrismaClient();
const ORIGIN = config.clientOrigin;
const BASE = '/api/v1';

const purgeGuidance = async () => {
  const where = {
    thesis: {
      student: {
        email: { endsWith: SUFFIX },
      },
    },
  };

  await prisma.lecturerNote.deleteMany({ where });
  await prisma.guidanceScheduleEvent.deleteMany({
    where: { schedule: where },
  });
  await prisma.guidanceSchedule.deleteMany({ where });
};

type LoginResult = Awaited<ReturnType<typeof loginAs>>;

let admin: Awaited<ReturnType<typeof makeUser>>;
let dosen: Awaited<ReturnType<typeof makeUser>>;
let dosenLain: Awaited<ReturnType<typeof makeUser>>;
let mahasiswa: Awaited<ReturnType<typeof makeUser>>;
let mahasiswaLain: Awaited<ReturnType<typeof makeUser>>;

let thesis: Awaited<ReturnType<typeof makeThesis>>;
let thesisLain: Awaited<ReturnType<typeof makeThesis>>;

let adminLogin: LoginResult;
let dosenLogin: LoginResult;
let dosenLainLogin: LoginResult;
let mahasiswaLogin: LoginResult;
let mahasiswaLainLogin: LoginResult;

let scheduleId = '';

before(async () => {
  await purgeGuidance();
  await cleanup(SUFFIX);

  admin = await makeUser(SUFFIX, 'guidance-admin', 'ADMIN');
  dosen = await makeUser(SUFFIX, 'guidance-dosen', 'DOSEN');
  dosenLain = await makeUser(SUFFIX, 'guidance-dosen-lain', 'DOSEN');
  mahasiswa = await makeUser(SUFFIX, 'guidance-mhs', 'MAHASISWA');
  mahasiswaLain = await makeUser(SUFFIX, 'guidance-mhs-lain', 'MAHASISWA');

  thesis = await makeThesis(mahasiswa.id, 'Skripsi Integrasi Guidance');
  thesisLain = await makeThesis(
    mahasiswaLain.id,
    'Skripsi Integrasi Guidance Lain',
  );

  await prisma.supervisorAssignment.create({
    data: {
      thesisId: thesis.id,
      supervisorId: dosen.id,
      assignedById: admin.id,
    },
  });

  await prisma.supervisorAssignment.create({
    data: {
      thesisId: thesisLain.id,
      supervisorId: dosenLain.id,
      assignedById: admin.id,
    },
  });

  adminLogin = await loginAs(app, ORIGIN, admin.email);
  dosenLogin = await loginAs(app, ORIGIN, dosen.email);
  dosenLainLogin = await loginAs(app, ORIGIN, dosenLain.email);
  mahasiswaLogin = await loginAs(app, ORIGIN, mahasiswa.email);
  mahasiswaLainLogin = await loginAs(app, ORIGIN, mahasiswaLain.email);
});

after(async () => {
  await purgeGuidance();
  await cleanup(SUFFIX);
  await prisma.$disconnect();
});

const inDays = (days: number, extraMinutes = 0) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000 + extraMinutes * 60 * 1000).toISOString();

describe('HTTP integration Guidance Scheduling', () => {
  // Mahasiswa baru dengan skripsi dan pembimbing `supervisorId`, sudah login.
  async function makeSupervisedStudent(tag: string, supervisorId: string) {
    const user = await makeUser(SUFFIX, tag, 'MAHASISWA');
    const ownThesis = await makeThesis(user.id, `Skripsi ${tag}`);
    await prisma.supervisorAssignment.create({
      data: { thesisId: ownThesis.id, supervisorId, assignedById: admin.id },
    });
    const login = await loginAs(app, ORIGIN, user.email);
    return { user, thesis: ownThesis, login };
  }

  async function postAs(login: LoginResult, path: string, body: object) {
    return login.agent
      .post(`${BASE}${path}`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', login.csrf)
      .send(body);
  }

  async function createPendingSchedule(topic: string, daysAhead = 10): Promise<string> {
    const res = await mahasiswaLogin.agent
      .post(`${BASE}/theses/${thesis.id}/schedules`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({
        topic,
        scheduledAt: new Date(
          Date.now() + daysAhead * 24 * 60 * 60 * 1000,
        ).toISOString(),
        locationOrLink: 'Ruang bimbingan',
      });

    assert.equal(res.status, 201);
    return res.body.data.id as string;
  }
  it('menolak akses daftar jadwal tanpa autentikasi', async () => {
    const res = await request(app).get(`${BASE}/schedules`);

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  });

  it('ADMIN dapat membaca daftar jadwal tetapi tidak dapat mengajukan jadwal', async () => {
    const res = await adminLogin.agent.get(`${BASE}/schedules`);

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.meta);

    const write = await adminLogin.agent
      .post(`${BASE}/theses/${thesis.id}/schedules`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', adminLogin.csrf)
      .send({ topic: 'Admin mencoba', scheduledAt: inDays(5) });

    assert.equal(write.status, 403);
    assert.equal(write.body.error.code, 'FORBIDDEN');
  });

  it('menolak schedule ID yang bukan UUID dengan VALIDATION_ERROR', async () => {
    const res = await mahasiswaLogin.agent
      .get(`${BASE}/schedules/bukan-uuid`);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(res.body.error.details));
  });

  it('menolak thesis ID yang bukan UUID pada daftar jadwal', async () => {
    const res = await mahasiswaLogin.agent
      .get(`${BASE}/theses/bukan-uuid/schedules`);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(res.body.error.details));
  });

  it('menolak thesis ID yang bukan UUID saat mengajukan jadwal', async () => {
    const res = await mahasiswaLogin.agent
      .post(`${BASE}/theses/bukan-uuid/schedules`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({
        topic: 'Pembahasan Bab 1',
        scheduledAt: new Date(
          Date.now() + 5 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(res.body.error.details));
  });
  it('mahasiswa berhasil mengajukan jadwal dan event tersimpan', async () => {
    const scheduledAt = new Date(
      Date.now() + 5 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const res = await mahasiswaLogin.agent
      .post(`${BASE}/theses/${thesis.id}/schedules`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({
        topic: 'Pembahasan Bab 1',
        scheduledAt,
        locationOrLink: 'Ruang bimbingan',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'PENDING');
    assert.equal(res.body.data.topic, 'Pembahasan Bab 1');
    assert.equal(typeof res.body.data.isOverdue, 'boolean');

    scheduleId = res.body.data.id;

    const savedSchedule = await prisma.guidanceSchedule.findUnique({
      where: { id: scheduleId },
    });

    assert.ok(savedSchedule);
    assert.equal(savedSchedule.status, 'PENDING');
    assert.equal(savedSchedule.createdById, mahasiswa.id);

    const eventCount = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId },
    });

    assert.ok(eventCount > 0);
  });

  it('menolak pengajuan tanpa Origin yang valid', async () => {
    const res = await mahasiswaLogin.agent
      .post(`${BASE}/theses/${thesis.id}/schedules`)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({
        topic: 'Pembahasan Bab 2',
        scheduledAt: new Date(
          Date.now() + 6 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      });

    assert.equal(res.status, 403);
  });

  it('menolak pengajuan dengan CSRF token tidak valid', async () => {
    const res = await mahasiswaLogin.agent
      .post(`${BASE}/theses/${thesis.id}/schedules`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', 'token-tidak-valid')
      .send({
        topic: 'Pembahasan Bab 2',
        scheduledAt: new Date(
          Date.now() + 6 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_INVALID');
  });

  it('mahasiswa lain tidak dapat melihat detail jadwal tersebut', async () => {
    assert.ok(scheduleId);

    const res = await mahasiswaLainLogin.agent
      .get(`${BASE}/schedules/${scheduleId}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('dosen pembimbing aktif dapat melihat detail jadwal', async () => {
    assert.ok(scheduleId);

    const res = await dosenLogin.agent
      .get(`${BASE}/schedules/${scheduleId}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.id, scheduleId);
    assert.equal(res.body.data.status, 'PENDING');
  });

  it('dosen yang bukan pembimbing tidak dapat melihat detail jadwal', async () => {
    assert.ok(scheduleId);

    const res = await dosenLainLogin.agent
      .get(`${BASE}/schedules/${scheduleId}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('mahasiswa dapat melihat daftar jadwal skripsinya sendiri', async () => {
    const res = await mahasiswaLogin.agent
      .get(`${BASE}/theses/${thesis.id}/schedules`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(
      res.body.data.some(
        (item: { id: string }) => item.id === scheduleId,
      ),
    );
    assert.equal(typeof res.body.meta.totalItems, 'number');
  });

  it('daftar jadwal mahasiswa tidak membocorkan jadwal skripsi lain', async () => {
    const res = await mahasiswaLogin.agent.get(`${BASE}/schedules`);

    assert.equal(res.status, 200);
    assert.ok(
      res.body.data.every(
        (item: { thesisId: string }) => item.thesisId === thesis.id,
      ),
    );
  });

  it('dosen berhasil mengonfirmasi jadwal melalui HTTP', async () => {
    const id = await createPendingSchedule('Test konfirmasi HTTP');

    const res = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'CONFIRM' });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'CONFIRMED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'CONFIRMED');

    const eventCount = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId: id },
    });

    assert.ok(eventCount >= 2);
  });

  it('dosen berhasil menolak jadwal melalui HTTP', async () => {
    const id = await createPendingSchedule('Test penolakan HTTP', 11);

    const res = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({
        action: 'REJECT',
        reason: 'Waktu bimbingan tidak tersedia',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'REJECTED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'REJECTED');

    const eventCount = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId: id },
    });

    assert.ok(eventCount >= 2);
  });
  it('dosen menerima usulan reschedule melalui HTTP', async () => {
    const id = await createPendingSchedule('Test reschedule diterima', 12);

    const confirm = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'CONFIRM' });

    assert.equal(confirm.status, 200);

    const original = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });
    assert.ok(original);

    const proposedTime = new Date(
      Date.now() + 14 * 24 * 60 * 60 * 1000,
    );

    const proposal = await mahasiswaLogin.agent
      .post(`${BASE}/schedules/${id}/reschedule`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({
        proposedTime: proposedTime.toISOString(),
        reason: 'Ada keperluan pada jadwal sebelumnya',
      });

    assert.equal(proposal.status, 200);
    assert.equal(proposal.body.data.status, 'RESCHEDULE_PROPOSED');

    const afterProposal = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(
      afterProposal?.scheduledAt.getTime(),
      original.scheduledAt.getTime(),
    );
    assert.equal(
      afterProposal?.proposedAt?.getTime(),
      proposedTime.getTime(),
    );

    const response = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/reschedule-response`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'ACCEPT' });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, 'CONFIRMED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.scheduledAt.getTime(), proposedTime.getTime());
    assert.equal(saved?.proposedAt, null);

    const acceptedEvent = await prisma.guidanceScheduleEvent.findFirst({
      where: {
        scheduleId: id,
        eventType: 'RESCHEDULE_ACCEPTED',
      },
    });

    assert.ok(acceptedEvent);
  });

  it('dosen menolak usulan reschedule dan jadwal lama tetap dipakai', async () => {
    const id = await createPendingSchedule('Test reschedule ditolak', 16);

    const confirm = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'CONFIRM' });

    assert.equal(confirm.status, 200);

    const original = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });
    assert.ok(original);

    const proposedTime = new Date(
      Date.now() + 18 * 24 * 60 * 60 * 1000,
    );

    const proposal = await mahasiswaLogin.agent
      .post(`${BASE}/schedules/${id}/reschedule`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({
        proposedTime: proposedTime.toISOString(),
        reason: 'Mengajukan waktu alternatif',
      });

    assert.equal(proposal.status, 200);
    assert.equal(proposal.body.data.status, 'RESCHEDULE_PROPOSED');

    const response = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/reschedule-response`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'DECLINE' });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, 'CONFIRMED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.scheduledAt.getTime(), original.scheduledAt.getTime());
    assert.equal(saved?.proposedAt, null);

    const declinedEvent = await prisma.guidanceScheduleEvent.findFirst({
      where: {
        scheduleId: id,
        eventType: 'RESCHEDULE_DECLINED',
      },
    });

    assert.ok(declinedEvent);
  });
  it('mahasiswa membatalkan jadwal PENDING melalui HTTP', async () => {
    const id = await createPendingSchedule('Test cancel mahasiswa', 20);

    const res = await mahasiswaLogin.agent
      .post(`${BASE}/schedules/${id}/cancel`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({ reason: 'Tidak dapat hadir pada jadwal tersebut' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'CANCELLED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'CANCELLED');

    const event = await prisma.guidanceScheduleEvent.findFirst({
      where: { scheduleId: id, eventType: 'CANCELLED' },
    });

    assert.ok(event);
    assert.equal(event?.actorId, mahasiswa.id);
    assert.equal(event?.previousStatus, 'PENDING');
    assert.equal(event?.newStatus, 'CANCELLED');
    assert.equal(event?.reason, 'Tidak dapat hadir pada jadwal tersebut');
    assert.ok(event?.createdAt);
  });

  it('dosen pembimbing membatalkan jadwal CONFIRMED melalui HTTP', async () => {
    const id = await createPendingSchedule('Test cancel dosen', 21);

    const confirm = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'CONFIRM' });

    assert.equal(confirm.status, 200);

    const res = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/cancel`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ reason: 'Dosen berhalangan hadir' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'CANCELLED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'CANCELLED');

    const event = await prisma.guidanceScheduleEvent.findFirst({
      where: { scheduleId: id, eventType: 'CANCELLED' },
    });

    assert.ok(event);
    assert.equal(event?.actorId, dosen.id);
    assert.equal(event?.previousStatus, 'CONFIRMED');
    assert.equal(event?.newStatus, 'CANCELLED');
    assert.equal(event?.reason, 'Dosen berhalangan hadir');
    assert.ok(event?.createdAt);
  });

  it('menolak pembatalan tanpa alasan melalui HTTP', async () => {
    const id = await createPendingSchedule('Test cancel tanpa alasan', 22);

    const res = await mahasiswaLogin.agent
      .post(`${BASE}/schedules/${id}/cancel`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', mahasiswaLogin.csrf)
      .send({});

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'PENDING');

    const eventCount = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId: id, eventType: 'CANCELLED' },
    });

    assert.equal(eventCount, 0);
  });
  it('dosen menyelesaikan jadwal CONFIRMED melalui HTTP', async () => {
    const id = await createPendingSchedule('Test complete jadwal', 23);

    const confirm = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'CONFIRM' });

    assert.equal(confirm.status, 200);

    // Siapkan tahap skripsi agar transisi pertama bimbingan dapat diuji.
    await prisma.thesis.update({
      where: { id: thesis.id },
      data: { currentStage: 'SUPERVISOR_ASSIGNED' },
    });

    const res = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/complete`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({});

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'COMPLETED');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'COMPLETED');

    const savedThesis = await prisma.thesis.findUnique({
      where: { id: thesis.id },
    });

    assert.equal(savedThesis?.currentStage, 'GUIDANCE_IN_PROGRESS');

    const stageHistory = await prisma.thesisStageHistory.findFirst({
      where: {
        thesisId: thesis.id,
        sourceEvent: 'FIRST_GUIDANCE_COMPLETED',
      },
    });

    assert.ok(stageHistory);
    assert.equal(stageHistory?.stage, 'GUIDANCE_IN_PROGRESS');
    assert.equal(stageHistory?.actorId, dosen.id);

    const event = await prisma.guidanceScheduleEvent.findFirst({
      where: { scheduleId: id, eventType: 'COMPLETED' },
    });

    assert.ok(event);
    assert.equal(event?.actorId, dosen.id);
    assert.equal(event?.previousStatus, 'CONFIRMED');
    assert.equal(event?.newStatus, 'COMPLETED');
    assert.ok(event?.createdAt);

    const repeated = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/complete`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({});

    assert.equal(repeated.status, 409);
    assert.equal(repeated.body.error.code, 'INVALID_STATE_TRANSITION');

    const eventCount = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId: id, eventType: 'COMPLETED' },
    });

    assert.equal(eventCount, 1);
  });

  it('menolak dosen yang bukan pembimbing menyelesaikan jadwal', async () => {
    const id = await createPendingSchedule('Test complete dosen lain', 24);

    const confirm = await dosenLogin.agent
      .post(`${BASE}/schedules/${id}/decision`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLogin.csrf)
      .send({ action: 'CONFIRM' });

    assert.equal(confirm.status, 200);

    const res = await dosenLainLogin.agent
      .post(`${BASE}/schedules/${id}/complete`)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', dosenLainLogin.csrf)
      .send({});

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');

    const saved = await prisma.guidanceSchedule.findUnique({
      where: { id },
    });

    assert.equal(saved?.status, 'CONFIRMED');

    const eventCount = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId: id, eventType: 'COMPLETED' },
    });

    assert.equal(eventCount, 0);
  });
  it('dua konfirmasi bersamaan pada slot dosen yang sama hanya mengizinkan satu jadwal', async () => {
    const mahasiswaA = await makeUser(SUFFIX, 'guidance-race-a', 'MAHASISWA');
    const mahasiswaB = await makeUser(SUFFIX, 'guidance-race-b', 'MAHASISWA');

    const thesisA = await makeThesis(mahasiswaA.id, 'Skripsi Race A');
    const thesisB = await makeThesis(mahasiswaB.id, 'Skripsi Race B');

    await prisma.supervisorAssignment.createMany({
      data: [
        {
          thesisId: thesisA.id,
          supervisorId: dosen.id,
          assignedById: admin.id,
        },
        {
          thesisId: thesisB.id,
          supervisorId: dosen.id,
          assignedById: admin.id,
        },
      ],
    });

    const loginA = await loginAs(app, ORIGIN, mahasiswaA.email);
    const loginB = await loginAs(app, ORIGIN, mahasiswaB.email);

    const scheduledAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const [requestA, requestB] = await Promise.all([
      loginA.agent
        .post(`${BASE}/theses/${thesisA.id}/schedules`)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', loginA.csrf)
        .send({
          topic: 'Test concurrency A',
          scheduledAt,
          locationOrLink: 'Ruang bimbingan',
        }),
      loginB.agent
        .post(`${BASE}/theses/${thesisB.id}/schedules`)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', loginB.csrf)
        .send({
          topic: 'Test concurrency B',
          scheduledAt,
          locationOrLink: 'Ruang bimbingan',
        }),
    ]);

    assert.equal(requestA.status, 201);
    assert.equal(requestB.status, 201);

    const scheduleAId = requestA.body.data.id as string;
    const scheduleBId = requestB.body.data.id as string;

    const [confirmA, confirmB] = await Promise.all([
      dosenLogin.agent
        .post(`${BASE}/schedules/${scheduleAId}/decision`)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', dosenLogin.csrf)
        .send({ action: 'CONFIRM' }),
      dosenLogin.agent
        .post(`${BASE}/schedules/${scheduleBId}/decision`)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', dosenLogin.csrf)
        .send({ action: 'CONFIRM' }),
    ]);

    const responses = [confirmA, confirmB];
    const successResponses = responses.filter((res) => res.status === 200);
    const conflictResponses = responses.filter((res) => res.status === 409);

    assert.equal(successResponses.length, 1);
    assert.equal(conflictResponses.length, 1);
    assert.equal(conflictResponses[0].body.error.code, 'SCHEDULE_CONFLICT');
    // Pesan bentrok tidak memuat identitas mahasiswa lain (rbac-matrix aturan 9).
    const conflictMessage = String(conflictResponses[0].body.error.message);
    assert.ok(!conflictMessage.includes(mahasiswaA.name) && !conflictMessage.includes(mahasiswaB.name));

    const schedules = await prisma.guidanceSchedule.findMany({
      where: { id: { in: [scheduleAId, scheduleBId] } },
    });

    assert.equal(
      schedules.filter((schedule) => schedule.status === 'CONFIRMED').length,
      1,
    );
    assert.equal(
      schedules.filter((schedule) => schedule.status === 'PENDING').length,
      1,
    );

    const confirmedEventCount = await prisma.guidanceScheduleEvent.count({
      where: {
        scheduleId: { in: [scheduleAId, scheduleBId] },
        eventType: 'CONFIRMED',
      },
    });

    assert.equal(confirmedEventCount, 1);
  });
  it('konfirmasi dan penolakan bersamaan pada jadwal yang sama hanya mencatat satu keputusan', async () => {
    const scheduleId = await createPendingSchedule(
      'Test concurrent decision',
      31,
    );

    const [confirmResponse, rejectResponse] = await Promise.all([
      dosenLogin.agent
        .post(`${BASE}/schedules/${scheduleId}/decision`)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', dosenLogin.csrf)
        .send({ action: 'CONFIRM' }),
      dosenLogin.agent
        .post(`${BASE}/schedules/${scheduleId}/decision`)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', dosenLogin.csrf)
        .send({
          action: 'REJECT',
          reason: 'Jadwal tidak dapat disetujui',
        }),
    ]);

    const responses = [confirmResponse, rejectResponse];
    const successResponses = responses.filter((res) => res.status === 200);
    const conflictResponses = responses.filter((res) => res.status === 409);

    assert.equal(successResponses.length, 1);
    assert.equal(conflictResponses.length, 1);
    assert.equal(
      conflictResponses[0].body.error.code,
      'INVALID_STATE_TRANSITION',
    );

    const schedule = await prisma.guidanceSchedule.findUnique({
      where: { id: scheduleId },
    });

    assert.ok(schedule);
    assert.ok(
      schedule.status === 'CONFIRMED' || schedule.status === 'REJECTED',
    );

    const decisionEvents = await prisma.guidanceScheduleEvent.findMany({
      where: {
        scheduleId,
        eventType: { in: ['CONFIRMED', 'REJECTED'] },
      },
    });

    assert.equal(decisionEvents.length, 1);
    assert.equal(decisionEvents[0].newStatus, schedule.status);

    const totalEvents = await prisma.guidanceScheduleEvent.count({
      where: { scheduleId },
    });

    assert.equal(totalEvents, 2);
  });

  it('ADMIN dapat membaca detail jadwal dan daftar jadwal per skripsi', async () => {
    const id = await createPendingSchedule('Test baca admin', 40);

    const detail = await adminLogin.agent.get(`${BASE}/schedules/${id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.id, id);
    assert.ok(Array.isArray(detail.body.data.events));

    const list = await adminLogin.agent.get(`${BASE}/theses/${thesis.id}/schedules`);
    assert.equal(list.status, 200);
    assert.ok(list.body.data.some((item: { id: string }) => item.id === id));
  });

  it('daftar jadwal skripsi di luar scope atau yang tidak ada dibalas 404', async () => {
    const byOtherStudent = await mahasiswaLainLogin.agent.get(`${BASE}/theses/${thesis.id}/schedules`);
    assert.equal(byOtherStudent.status, 404);
    assert.equal(byOtherStudent.body.error.code, 'NOT_FOUND');

    const byOtherLecturer = await dosenLainLogin.agent.get(`${BASE}/theses/${thesis.id}/schedules`);
    assert.equal(byOtherLecturer.status, 404);

    const missing = await adminLogin.agent.get(`${BASE}/theses/00000000-0000-4000-8000-000000000000/schedules`);
    assert.equal(missing.status, 404);
  });

  it('aksi tulis pada jadwal di luar scope dibalas 404, bukan 403 atau 409', async () => {
    const id = await createPendingSchedule('Test scope aksi tulis', 41);

    const cancelByOtherLecturer = await postAs(dosenLainLogin, `/schedules/${id}/cancel`, { reason: 'Bukan bimbingan saya' });
    assert.equal(cancelByOtherLecturer.status, 404);
    assert.equal(cancelByOtherLecturer.body.error.code, 'NOT_FOUND');

    const respondByOtherLecturer = await postAs(dosenLainLogin, `/schedules/${id}/reschedule-response`, { action: 'ACCEPT' });
    assert.equal(respondByOtherLecturer.status, 404);

    const cancelByOtherStudent = await postAs(mahasiswaLainLogin, `/schedules/${id}/cancel`, { reason: 'Bukan jadwal saya' });
    assert.equal(cancelByOtherStudent.status, 404);

    const confirmByOtherLecturer = await postAs(dosenLainLogin, `/schedules/${id}/decision`, { action: 'CONFIRM' });
    assert.equal(confirmByOtherLecturer.status, 404);
  });

  it('VALIDATION_ERROR pada body membawa details per field', async () => {
    const create = await postAs(mahasiswaLogin, `/theses/${thesis.id}/schedules`, {
      topic: 'ab',
      scheduledAt: '2026-02-30T09:00:00+07:00',
    });
    assert.equal(create.status, 400);
    assert.equal(create.body.error.code, 'VALIDATION_ERROR');
    const fields = create.body.error.details.map((detail: { field: string }) => detail.field);
    assert.ok(fields.includes('topic'));
    assert.ok(fields.includes('scheduledAt'));

    const id = await createPendingSchedule('Test details action', 42);
    const decision = await postAs(dosenLogin, `/schedules/${id}/decision`, { action: 'SETUJU' });
    assert.equal(decision.status, 400);
    assert.equal(decision.body.error.details[0].field, 'action');

    const reschedule = await postAs(mahasiswaLogin, `/schedules/${id}/reschedule`, { proposedTime: inDays(-1) });
    assert.equal(reschedule.status, 400);
    assert.equal(reschedule.body.error.details[0].field, 'proposedTime');
  });

  it('usulan reschedule dari PENDING ke slot yang bentrok dibalas 409 SCHEDULE_CONFLICT', async () => {
    const confirmedId = await createPendingSchedule('Test slot terkonfirmasi', 43);
    const confirm = await postAs(dosenLogin, `/schedules/${confirmedId}/decision`, { action: 'CONFIRM' });
    assert.equal(confirm.status, 200);

    const pendingId = await createPendingSchedule('Test usulan bentrok', 44);
    const confirmedAt = new Date(confirm.body.data.scheduledAt).getTime();
    const res = await postAs(mahasiswaLogin, `/schedules/${pendingId}/reschedule`, {
      proposedTime: new Date(confirmedAt + 30 * 60 * 1000).toISOString(),
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'SCHEDULE_CONFLICT');

    const after = await mahasiswaLogin.agent.get(`${BASE}/schedules/${pendingId}`);
    assert.equal(after.body.data.status, 'PENDING');
  });

  it('aksi tulis jadwal pada skripsi CANCELLED dibalas 409 THESIS_CANCELLED (DCR-001)', async () => {
    const owner = await makeSupervisedStudent('guidance-cancelled', dosen.id);
    const created = await postAs(owner.login, `/theses/${owner.thesis.id}/schedules`, {
      topic: 'Sebelum skripsi dihentikan',
      scheduledAt: inDays(45),
    });
    assert.equal(created.status, 201);

    await prisma.thesis.update({ where: { id: owner.thesis.id }, data: { status: 'CANCELLED' } });
    const cancelledThesisId = owner.thesis.id;

    const confirm = await postAs(dosenLogin, `/schedules/${created.body.data.id}/decision`, { action: 'CONFIRM' });
    assert.equal(confirm.status, 409);
    assert.equal(confirm.body.error.code, 'THESIS_CANCELLED');

    const createAgain = await postAs(owner.login, `/theses/${owner.thesis.id}/schedules`, {
      topic: 'Setelah skripsi dihentikan',
      scheduledAt: inDays(46),
    });
    assert.equal(createAgain.status, 409);
    assert.equal(createAgain.body.error.code, 'THESIS_CANCELLED');

    await prisma.thesis.update({ where: { id: cancelledThesisId }, data: { status: 'COMPLETED' } });
    const onCompleted = await postAs(owner.login, `/schedules/${created.body.data.id}/cancel`, { reason: 'Skripsi sudah selesai' });
    assert.equal(onCompleted.status, 409);
    assert.equal(onCompleted.body.error.code, 'THESIS_COMPLETED');
  });

  it('daftar jadwal memakai meta pagination, membatasi q, dan menolak query di luar allowlist', async () => {
    const list = await mahasiswaLogin.agent.get(`${BASE}/schedules?page=1&pageSize=2`);
    assert.equal(list.status, 200);
    assert.equal(list.body.meta.page, 1);
    assert.equal(list.body.meta.pageSize, 2);
    assert.ok(list.body.data.length <= 2);

    const unknownParam = await mahasiswaLogin.agent.get(`${BASE}/theses/${thesis.id}/schedules?foo=1`);
    assert.equal(unknownParam.status, 400);
    assert.equal(unknownParam.body.error.details[0].field, 'foo');

    const longQuery = await mahasiswaLogin.agent.get(`${BASE}/schedules?q=${'a'.repeat(101)}`);
    assert.equal(longQuery.status, 400);
    assert.equal(longQuery.body.error.code, 'VALIDATION_ERROR');
  });

  it('field kepemilikan di body diabaikan dan selesai dari PENDING ditolak', async () => {
    const res = await postAs(mahasiswaLogin, `/theses/${thesis.id}/schedules`, {
      topic: 'Test field asing di body',
      scheduledAt: inDays(49),
      createdById: mahasiswaLain.id,
      thesisId: thesisLain.id,
      status: 'CONFIRMED',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.createdById, mahasiswa.id);
    assert.equal(res.body.data.thesisId, thesis.id);
    assert.equal(res.body.data.status, 'PENDING');

    const complete = await postAs(dosenLogin, `/schedules/${res.body.data.id}/complete`, {});
    assert.equal(complete.status, 409);
    assert.equal(complete.body.error.code, 'INVALID_STATE_TRANSITION');
  });

  it('usulan dari dosen yang sudah diganti tetap dapat dijawab mahasiswa', async () => {
    const owner = await makeSupervisedStudent('guidance-ganti', dosen.id);
    const created = await postAs(owner.login, `/theses/${owner.thesis.id}/schedules`, {
      topic: 'Usulan sebelum pergantian',
      scheduledAt: inDays(47),
    });
    assert.equal(created.status, 201);
    const id = created.body.data.id as string;

    assert.equal((await postAs(dosenLogin, `/schedules/${id}/decision`, { action: 'CONFIRM' })).status, 200);
    const proposal = await postAs(dosenLogin, `/schedules/${id}/reschedule`, { proposedTime: inDays(48) });
    assert.equal(proposal.status, 200);

    const assignment = await prisma.supervisorAssignment.findFirstOrThrow({
      where: { thesisId: owner.thesis.id, supervisorId: dosen.id, endedAt: null },
    });
    await prisma.$transaction([
      prisma.supervisorAssignment.update({
        where: { id: assignment.id },
        data: { endedAt: new Date(), endReason: 'Pergantian pembimbing untuk pengujian SBS-08' },
      }),
      prisma.supervisorAssignment.create({
        data: { thesisId: owner.thesis.id, supervisorId: dosenLain.id, assignedById: admin.id },
      }),
    ]);

    // Pembimbing baru bukan penerima usulan dosen.
    const byNewLecturer = await postAs(dosenLainLogin, `/schedules/${id}/reschedule-response`, { action: 'DECLINE' });
    assert.equal(byNewLecturer.status, 403);

    const byStudent = await postAs(owner.login, `/schedules/${id}/reschedule-response`, { action: 'DECLINE' });
    assert.equal(byStudent.status, 200);
    assert.equal(byStudent.body.data.status, 'CONFIRMED');
    assert.equal(byStudent.body.data.proposedAt, null);
  });

  it('slot jadwal CONFIRMED tetap dipesan selama usulan jadwal ulang belum dijawab (CLR-014)', async () => {
    const studentA = await makeSupervisedStudent('guidance-slot-a', dosen.id);
    const studentB = await makeSupervisedStudent('guidance-slot-b', dosen.id);
    const slot = inDays(50);
    const proposedTime = inDays(51);

    const createdA = await postAs(studentA.login, `/theses/${studentA.thesis.id}/schedules`, {
      topic: 'Slot A sebelum usulan',
      scheduledAt: slot,
    });
    const createdB = await postAs(studentB.login, `/theses/${studentB.thesis.id}/schedules`, {
      topic: 'Slot B pada waktu yang sama',
      scheduledAt: slot,
    });
    assert.equal(createdA.status, 201);
    assert.equal(createdB.status, 201);
    const idA = createdA.body.data.id as string;
    const idB = createdB.body.data.id as string;

    assert.equal((await postAs(dosenLogin, `/schedules/${idA}/decision`, { action: 'CONFIRM' })).status, 200);
    const proposal = await postAs(dosenLogin, `/schedules/${idA}/reschedule`, { proposedTime });
    assert.equal(proposal.status, 200);
    assert.equal(proposal.body.data.status, 'RESCHEDULE_PROPOSED');

    // Selama usulan belum dijawab, slot lama A tidak boleh dipakai jadwal lain.
    const confirmB = await postAs(dosenLogin, `/schedules/${idB}/decision`, { action: 'CONFIRM' });
    assert.equal(confirmB.status, 409);
    assert.equal(confirmB.body.error.code, 'SCHEDULE_CONFLICT');

    const requestB = await postAs(studentB.login, `/theses/${studentB.thesis.id}/schedules`, {
      topic: 'Slot B tiga puluh menit kemudian',
      scheduledAt: new Date(new Date(slot).getTime() + 30 * 60 * 1000).toISOString(),
    });
    assert.equal(requestB.status, 409);
    assert.equal(requestB.body.error.code, 'SCHEDULE_CONFLICT');

    // Usulan ditolak: A kembali ke slot lama tanpa jadwal ganda.
    const decline = await postAs(studentA.login, `/schedules/${idA}/reschedule-response`, { action: 'DECLINE' });
    assert.equal(decline.status, 200);
    assert.equal(decline.body.data.status, 'CONFIRMED');
    assert.equal(new Date(decline.body.data.scheduledAt).toISOString(), slot);

    const confirmedAtSlot = await prisma.guidanceSchedule.count({
      where: {
        status: 'CONFIRMED',
        scheduledAt: new Date(slot),
        thesisId: { in: [studentA.thesis.id, studentB.thesis.id] },
      },
    });
    assert.equal(confirmedAtSlot, 1);

    // Usulan berikutnya diterima: A pindah dan slot lama dilepas.
    assert.equal((await postAs(dosenLogin, `/schedules/${idA}/reschedule`, { proposedTime })).status, 200);
    const accept = await postAs(studentA.login, `/schedules/${idA}/reschedule-response`, { action: 'ACCEPT' });
    assert.equal(accept.status, 200);
    assert.equal(new Date(accept.body.data.scheduledAt).toISOString(), proposedTime);

    const confirmBAfter = await postAs(dosenLogin, `/schedules/${idB}/decision`, { action: 'CONFIRM' });
    assert.equal(confirmBAfter.status, 200);
    assert.equal(confirmBAfter.body.data.status, 'CONFIRMED');
  });

  it('mencabut akses dosen lama dan memberikan akses kepada dosen pengganti', async () => {
    const id = await createPendingSchedule('Test pergantian pembimbing', 32);

    const oldAccessBefore = await dosenLogin.agent
      .get(`${BASE}/schedules/${id}`);

    assert.equal(oldAccessBefore.status, 200);

    const oldAssignment = await prisma.supervisorAssignment.findFirst({
      where: {
        thesisId: thesis.id,
        supervisorId: dosen.id,
        endedAt: null,
      },
    });

    assert.ok(oldAssignment);

    await prisma.$transaction([
      prisma.supervisorAssignment.update({
        where: { id: oldAssignment.id },
        data: {
          endedAt: new Date(),
          endReason: 'Pergantian pembimbing untuk pengujian SBS-08',
        },
      }),
      prisma.supervisorAssignment.create({
        data: {
          thesisId: thesis.id,
          supervisorId: dosenLain.id,
          assignedById: admin.id,
        },
      }),
    ]);

    const oldAccessAfter = await dosenLogin.agent
      .get(`${BASE}/schedules/${id}`);

    assert.equal(oldAccessAfter.status, 404);
    assert.equal(oldAccessAfter.body.error.code, 'NOT_FOUND');

    const newAccess = await dosenLainLogin.agent
      .get(`${BASE}/schedules/${id}`);

    assert.equal(newAccess.status, 200);
    assert.equal(newAccess.body.data.id, id);
  });
});