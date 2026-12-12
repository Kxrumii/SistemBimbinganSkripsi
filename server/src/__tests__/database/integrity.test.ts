import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import {
  DEFAULT_DEMO_PASSWORD,
  resolveDemoPassword,
  SEED_EMAIL_DOMAIN,
  SEED_IDS,
  seedDatabase,
} from '../../database/seed.js';
import { assertConstraintViolation, newPrismaClient, TEST_EMAIL_DOMAIN, TestDataFactory } from './helpers.js';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

describe('User dan AuthSession', () => {
  it('menolak email yang sudah terdaftar', async () => {
    const user = await factory.createUser('MAHASISWA');
    await assertConstraintViolation(
      prisma.user.create({
        data: { name: 'Duplikat', email: user.email, passwordHash: 'x', role: 'MAHASISWA', status: 'ACTIVE' },
      }),
      'User_email_key',
    );
  });

  it('mengizinkan identityNumber kosong pada banyak akun, tetapi menolak nilai yang sama', async () => {
    const first = await factory.createUser('DOSEN', 'dosen-a');
    await factory.createUser('DOSEN', 'dosen-b');
    const identityNumber = `NIDN-TEST-${randomUUID()}`;
    await prisma.user.update({ where: { id: first.id }, data: { identityNumber } });
    const second = await factory.createUser('DOSEN', 'dosen-c');
    await assertConstraintViolation(
      prisma.user.update({ where: { id: second.id }, data: { identityNumber } }),
      'User_identityNumber_key',
    );
  });

  it('menolak tokenId sesi yang sama', async () => {
    const user = await factory.createUser('MAHASISWA');
    const tokenId = randomUUID();
    const expiresAt = new Date(Date.now() + 60_000);
    await prisma.authSession.create({ data: { userId: user.id, tokenId, expiresAt } });
    await assertConstraintViolation(
      prisma.authSession.create({ data: { userId: user.id, tokenId, expiresAt } }),
      'AuthSession_tokenId_key',
    );
  });
});

describe('Riwayat akademik tidak ikut terhapus (ON DELETE RESTRICT)', () => {
  it('menolak penghapusan User yang masih memiliki pengajuan dan Thesis', async () => {
    const { student } = await factory.createThesis();
    await assertConstraintViolation(prisma.user.delete({ where: { id: student.id } }), '_studentId_fkey');
    assert.ok(await prisma.user.findUnique({ where: { id: student.id } }));
  });

  it('menolak penghapusan Thesis yang masih memiliki riwayat tahap', async () => {
    const { thesis } = await factory.createThesis();
    await prisma.thesisStageHistory.create({
      data: { thesisId: thesis.id, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED' },
    });
    await assertConstraintViolation(prisma.thesis.delete({ where: { id: thesis.id } }), 'ThesisStageHistory_thesisId_fkey');
  });
});

describe('Seed data sintetis', () => {
  const seedUserFilter = { email: { endsWith: `@${SEED_EMAIL_DOMAIN}` } };

  async function countSeedRecords() {
    const seedUsers = await prisma.user.findMany({ where: seedUserFilter, select: { id: true } });
    const userIds = seedUsers.map((user) => user.id);
    return {
      users: userIds.length,
      submissions: await prisma.titleSubmission.count({ where: { studentId: { in: userIds } } }),
      decisions: await prisma.submissionDecision.count({ where: { submission: { studentId: { in: userIds } } } }),
      theses: await prisma.thesis.count({ where: { studentId: { in: userIds } } }),
      assignments: await prisma.supervisorAssignment.count({ where: { thesis: { studentId: { in: userIds } } } }),
      stageHistories: await prisma.thesisStageHistory.count({ where: { thesis: { studentId: { in: userIds } } } }),
      schedules: await prisma.guidanceSchedule.count({ where: { thesis: { studentId: { in: userIds } } } }),
      scheduleEvents: await prisma.guidanceScheduleEvent.count({
        where: { schedule: { thesis: { studentId: { in: userIds } } } },
      }),
      notes: await prisma.lecturerNote.count({ where: { thesis: { studentId: { in: userIds } } } }),
    };
  }

  it('idempoten: menjalankan seed ulang tidak menambah data', async () => {
    await seedDatabase(prisma);
    const before = await countSeedRecords();
    await seedDatabase(prisma);
    const afterSecondRun = await countSeedRecords();
    assert.deepEqual(afterSecondRun, before);
    assert.equal(before.users, 21);
    assert.equal(before.theses, 10);
  });

  it('memenuhi aturan bisnis: satu pengajuan aktif dan satu pembimbing aktif', async () => {
    const activeSubmissions = await prisma.titleSubmission.groupBy({
      by: ['studentId'],
      where: { student: seedUserFilter, status: { in: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] } },
      _count: { _all: true },
    });
    for (const row of activeSubmissions) {
      assert.equal(row._count._all, 1);
    }
    const activeAssignments = await prisma.supervisorAssignment.count({
      where: { thesisId: SEED_IDS.theses.mhs5, endedAt: null },
    });
    assert.equal(activeAssignments, 1);
  });

  it('hanya memakai data sintetis dengan password ter-hash bcrypt', async () => {
    const users = await prisma.user.findMany({ where: { id: { in: Object.values(SEED_IDS.users) } } });
    assert.equal(users.length, 21);
    for (const user of users) {
      assert.ok(user.email.endsWith(`@${SEED_EMAIL_DOMAIN}`));
      assert.match(user.passwordHash, /^\$2[aby]\$\d{2}\$/);
      assert.ok(!user.email.endsWith(`@${TEST_EMAIL_DOMAIN}`));
    }
  });

  it('memuat skenario juknis: 8 sesi selesai, skripsi dihentikan, dan judul pengganti (CLR-009, DCR-001)', async () => {
    const completed = await prisma.guidanceSchedule.count({ where: { thesisId: SEED_IDS.theses.mhs1, status: 'COMPLETED' } });
    assert.equal(completed, 8);
    const cancelled = await prisma.thesis.findUniqueOrThrow({ where: { id: SEED_IDS.theses.mhs6 } });
    assert.equal(cancelled.status, 'CANCELLED');
    const cancelEvents = await prisma.thesisStageHistory.count({
      where: { thesisId: SEED_IDS.theses.mhs6, sourceEvent: 'THESIS_CANCELLED', note: { not: null } },
    });
    assert.equal(cancelEvents, 1);
    const draft = await prisma.titleSubmission.findUniqueOrThrow({ where: { id: SEED_IDS.submissions.mhs6Draft } });
    assert.equal(draft.status, 'DRAFT');
  });

  it('memakai tanggal relatif: mhs1 aktif, mhs5 tanpa aktivitas lebih dari 30 hari (CLR-009)', async () => {
    const cutoff = new Date(Date.now() - 30 * 86_400_000);
    const recentActivity = (thesisId: string) =>
      Promise.all([
        prisma.thesisStageHistory.count({ where: { thesisId, changedAt: { gte: cutoff } } }),
        prisma.guidanceScheduleEvent.count({ where: { schedule: { thesisId }, createdAt: { gte: cutoff } } }),
        prisma.revision.count({ where: { thesisId, uploadedAt: { gte: cutoff } } }),
      ]).then((counts) => counts.reduce((sum, count) => sum + count, 0));
    assert.ok((await recentActivity(SEED_IDS.theses.mhs1)) > 0);
    assert.ok((await recentActivity(SEED_IDS.theses.azmi)) > 0);
    assert.equal(await recentActivity(SEED_IDS.theses.mhs5), 0);
  });

  it('memuat skenario demo: sesi Azmi siap ditandai selesai dan tahap progres terwakili', async () => {
    const ready = await prisma.guidanceSchedule.findUniqueOrThrow({ where: { id: SEED_IDS.schedules.azmiReadyToComplete } });
    assert.equal(ready.status, 'CONFIRMED');
    assert.ok(ready.scheduledAt.getTime() < Date.now());
    const stages = await prisma.thesis.groupBy({
      by: ['currentStage'],
      where: { student: seedUserFilter, status: 'ACTIVE' },
      _count: { _all: true },
    });
    const present = new Set(stages.map((row) => row.currentStage));
    for (const stage of ['TITLE_APPROVED', 'SUPERVISOR_ASSIGNED', 'GUIDANCE_IN_PROGRESS'] as const) {
      assert.ok(present.has(stage), stage);
    }
    const pendingForAlden = await prisma.guidanceSchedule.count({
      where: { status: 'PENDING', thesis: { supervisorAssignments: { some: { supervisorId: SEED_IDS.users.alden, endedAt: null } } } },
    });
    assert.equal(pendingForAlden, 2);
    const submissions = await prisma.titleSubmission.findMany({
      where: { id: { in: [SEED_IDS.submissions.azkiyaDraft, SEED_IDS.submissions.mhs11Submitted] } },
      select: { status: true },
    });
    assert.deepEqual(submissions.map((row) => row.status).sort(), ['DRAFT', 'SUBMITTED']);
  });

  it('mewajibkan SEED_DEMO_PASSWORD di production', () => {
    assert.throws(() => resolveDemoPassword({ nodeEnv: 'production', demoPassword: '' }), /SEED_DEMO_PASSWORD is required/);
    assert.throws(() => resolveDemoPassword({ demoPassword: 'pendek' }), /at least 8 characters/);
    assert.equal(resolveDemoPassword({ nodeEnv: 'development', demoPassword: '' }), DEFAULT_DEMO_PASSWORD);
    assert.equal(resolveDemoPassword({ nodeEnv: 'production', demoPassword: 'RahasiaDemo123' }), 'RahasiaDemo123');
  });
});
