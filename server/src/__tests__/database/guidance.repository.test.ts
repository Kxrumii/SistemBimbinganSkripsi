import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { PrismaGuidanceRepository } from '../../modules/guidance/guidance.repository.js';
import { newPrismaClient, TestDataFactory } from './helpers.js';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);
const repository = new PrismaGuidanceRepository(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

async function createAssignedThesis() {
  const admin = await factory.createUser('ADMIN');
  const dosen = await factory.createUser('DOSEN');
  const { student, thesis } = await factory.createThesis();

  await prisma.supervisorAssignment.create({
    data: {
      thesisId: thesis.id,
      supervisorId: dosen.id,
      assignedById: admin.id,
    },
  });

  return { admin, dosen, student, thesis };
}

describe('PrismaGuidanceRepository', () => {
  it('membuat dan membaca jadwal bimbingan', async () => {
    const { student, thesis } = await createAssignedThesis();

    const created = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: 'Ruang dosen',
      status: 'PENDING',
    });

    const found = await repository.findScheduleById(created.id);

    assert.ok(found);
    assert.equal(found.id, created.id);
    assert.equal(found.thesisId, thesis.id);
    assert.equal(found.createdById, student.id);
    assert.equal(found.topic, 'Pembahasan Bab 1');
    assert.equal(found.status, 'PENDING');
  });

  it('memperbarui jadwal bimbingan', async () => {
    const { student, thesis } = await createAssignedThesis();

    const created = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    const updated = await repository.updateSchedule(created.id, {
        status: 'CONFIRMED',
    });

    assert.equal(updated.id, created.id);
    assert.equal(updated.status, 'CONFIRMED');
  });

  it('menyimpan event jadwal bimbingan', async () => {
    const { student, thesis } = await createAssignedThesis();

    const schedule = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.createEvent({
      scheduleId: schedule.id,
      actorId: student.id,
      eventType: 'CREATED',
      previousStatus: null,
      newStatus: 'PENDING',
      reason: null,
      oldTime: null,
      proposedTime: null,
      createdAt: new Date(),
    });

    const events = await prisma.guidanceScheduleEvent.findMany({
      where: { scheduleId: schedule.id },
    });

    assert.equal(events.length, 1);
    assert.equal(events[0]?.eventType, 'CREATED');
    assert.equal(events[0]?.actorId, student.id);
  });

  it('memeriksa kepemilikan mahasiswa dan status Thesis', async () => {
    const { student, thesis } = await createAssignedThesis();
    const mahasiswaLain = await factory.createUser('MAHASISWA');

    assert.equal(
      await repository.isStudentOwner(thesis.id, student.id),
      true,
    );

    assert.equal(
      await repository.isStudentOwner(thesis.id, mahasiswaLain.id),
      false,
    );

    assert.equal(await repository.isThesisActive(thesis.id), true);
  });

  it('memeriksa pembimbing aktif pada Thesis', async () => {
    const { dosen, thesis } = await createAssignedThesis();
    const dosenLain = await factory.createUser('DOSEN');

    assert.equal(
      await repository.isActiveSupervisor(thesis.id, dosen.id),
      true,
    );

    assert.equal(
      await repository.isActiveSupervisor(thesis.id, dosenLain.id),
      false,
    );

    assert.equal(
      await repository.getActiveSupervisorId(thesis.id),
      dosen.id,
    );
  });

    it('memajukan tahap Thesis setelah bimbingan pertama selesai tanpa membuat riwayat duplikat', async () => {
    const { dosen, thesis } = await createAssignedThesis();

    await prisma.thesis.update({
      where: { id: thesis.id },
      data: {
        currentStage: 'SUPERVISOR_ASSIGNED',
      },
    });

    const advanced =
      await repository.advanceThesisToGuidanceStageIfNeeded(
        thesis.id,
        dosen.id,
      );

    assert.equal(advanced, true);

    const updatedThesis = await prisma.thesis.findUnique({
      where: { id: thesis.id },
    });

    assert.equal(
      updatedThesis?.currentStage,
      'GUIDANCE_IN_PROGRESS',
    );

    const histories = await prisma.thesisStageHistory.findMany({
      where: { thesisId: thesis.id },
    });

    assert.equal(histories.length, 1);
    assert.equal(
      histories[0]?.stage,
      'GUIDANCE_IN_PROGRESS',
    );
    assert.equal(
      histories[0]?.sourceEvent,
      'FIRST_GUIDANCE_COMPLETED',
    );
    assert.equal(histories[0]?.actorId, dosen.id);

    const advancedAgain =
      await repository.advanceThesisToGuidanceStageIfNeeded(
        thesis.id,
        dosen.id,
      );

    assert.equal(advancedAgain, false);

    const historiesAfterSecondCall =
      await prisma.thesisStageHistory.findMany({
        where: { thesisId: thesis.id },
      });

    assert.equal(historiesAfterSecondCall.length, 1);
  });

  it('mengambil jadwal CONFIRMED milik dosen dan mendukung pengecualian ID', async () => {
    const { dosen, student, thesis } = await createAssignedThesis();

    const scheduleA = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Bimbingan A',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    const scheduleB = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Bimbingan B',
      scheduledAt: new Date('2030-05-12T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.updateSchedule(scheduleA.id, {
      status: 'CONFIRMED',
    });

    await repository.updateSchedule(scheduleB.id, {
      status: 'CONFIRMED',
    });

    const schedules =
      await repository.findConfirmedSchedulesByLecturer(dosen.id);

    assert.equal(schedules.length, 2);
    assert.ok(schedules.every((item) => item.status === 'CONFIRMED'));

    const withoutA =
      await repository.findConfirmedSchedulesByLecturer(
        dosen.id,
        scheduleA.id,
      );

    assert.equal(withoutA.length, 1);
    assert.equal(withoutA[0]?.id, scheduleB.id);
  });

  it('mengambil event usulan reschedule paling baru', async () => {
    const { student, dosen, thesis } = await createAssignedThesis();

    const schedule = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.createEvent({
      scheduleId: schedule.id,
      actorId: student.id,
      eventType: 'RESCHEDULE_PROPOSED',
      previousStatus: 'PENDING',
      newStatus: 'RESCHEDULE_PROPOSED',
      reason: null,
      oldTime: schedule.scheduledAt,
      proposedTime: new Date('2030-05-11T09:00:00.000Z'),
      createdAt: new Date('2030-05-01T09:00:00.000Z'),
    });

    await repository.createEvent({
      scheduleId: schedule.id,
      actorId: dosen.id,
      eventType: 'RESCHEDULE_PROPOSED',
      previousStatus: 'PENDING',
      newStatus: 'RESCHEDULE_PROPOSED',
      reason: null,
      oldTime: schedule.scheduledAt,
      proposedTime: new Date('2030-05-12T09:00:00.000Z'),
      createdAt: new Date('2030-05-02T09:00:00.000Z'),
    });

    const latest =
      await repository.findLatestRescheduleProposalEvent(schedule.id);

    assert.ok(latest);
    assert.equal(latest.actorId, dosen.id);
    assert.equal(latest.previousStatus, 'PENDING');
  });

  it('membatalkan perubahan jika transaksi gagal', async () => {
    const { student, thesis } = await createAssignedThesis();
    let createdScheduleId = '';

    await assert.rejects(
      repository.transaction(async (tx) => {
        const schedule = await tx.createSchedule({
          thesisId: thesis.id,
          createdById: student.id,
          topic: 'Transaksi harus rollback',
          scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
          locationOrLink: null,
          status: 'PENDING',
        });

        createdScheduleId = schedule.id;
        throw new Error('Simulasi kegagalan transaksi');
      }),
      /Simulasi kegagalan transaksi/,
    );

    const schedule = await prisma.guidanceSchedule.findUnique({
      where: { id: createdScheduleId },
    });

    assert.equal(schedule, null);
  });


  it('membatasi daftar jadwal berdasarkan kepemilikan mahasiswa dan pembimbing aktif', async () => {
    const pertama = await createAssignedThesis();
    const kedua = await createAssignedThesis();

    const jadwalPertama = await repository.createSchedule({
      thesisId: pertama.thesis.id,
      createdById: pertama.student.id,
      topic: 'Bimbingan Mahasiswa Pertama',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.createSchedule({
      thesisId: kedua.thesis.id,
      createdById: kedua.student.id,
      topic: 'Bimbingan Mahasiswa Kedua',
      scheduledAt: new Date('2030-05-11T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    const daftarMahasiswa = await repository.listSchedules({
      actor: { id: pertama.student.id, role: 'MAHASISWA' },
    });
    assert.deepEqual(daftarMahasiswa.map((item) => item.id), [jadwalPertama.id]);

    const daftarDosen = await repository.listSchedules({
      actor: { id: pertama.dosen.id, role: 'DOSEN' },
    });
    assert.deepEqual(daftarDosen.map((item) => item.id), [jadwalPertama.id]);

    const mahasiswaLain = await factory.createUser('MAHASISWA');
    const dosenLain = await factory.createUser('DOSEN');

    assert.equal((await repository.listSchedules({
      actor: { id: mahasiswaLain.id, role: 'MAHASISWA' },
    })).length, 0);

    assert.equal((await repository.listSchedules({
      actor: { id: dosenLain.id, role: 'DOSEN' },
    })).length, 0);
  });

  it('menerapkan filter status, tanggal, dan pencarian daftar jadwal', async () => {
    const { student, thesis } = await createAssignedThesis();

    await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    const jadwalConfirmed = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Evaluasi Bab 2',
      scheduledAt: new Date('2030-05-12T09:00:00.000Z'),
      locationOrLink: null,
      status: 'CONFIRMED',
    });

    const result = await repository.listSchedules({
      actor: { id: student.id, role: 'MAHASISWA' },
      status: 'CONFIRMED',
      from: new Date('2030-05-11T00:00:00.000Z'),
      to: new Date('2030-05-13T00:00:00.000Z'),
      q: 'evaluasi',
    });

    assert.equal(result.length, 1);
    assert.equal(result[0]?.id, jadwalConfirmed.id);
    assert.equal(result[0]?.student.id, student.id);
  });

  it('mengambil detail beserta riwayat event dan membatasi aksesnya', async () => {
    const { student, dosen, thesis } = await createAssignedThesis();

    const schedule = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.createEvent({
      scheduleId: schedule.id,
      actorId: student.id,
      eventType: 'CREATED',
      previousStatus: null,
      newStatus: 'PENDING',
      reason: null,
      oldTime: null,
      proposedTime: null,
      createdAt: new Date('2030-05-01T09:00:00.000Z'),
    });

    const detailMahasiswa = await repository.findScheduleDetail(
      schedule.id, { id: student.id, role: 'MAHASISWA' },
    );

    assert.ok(detailMahasiswa);
    assert.equal(detailMahasiswa.id, schedule.id);
    assert.equal(detailMahasiswa.student.id, student.id);
    assert.equal(detailMahasiswa.events.length, 1);
    assert.equal(detailMahasiswa.events[0]?.eventType, 'CREATED');
    assert.equal(detailMahasiswa.events[0]?.actorName, student.name);

    const detailDosen = await repository.findScheduleDetail(
      schedule.id, { id: dosen.id, role: 'DOSEN' },
    );
    assert.ok(detailDosen);

    const mahasiswaLain = await factory.createUser('MAHASISWA');
    const dosenLain = await factory.createUser('DOSEN');

    assert.equal(await repository.findScheduleDetail(
      schedule.id, { id: mahasiswaLain.id, role: 'MAHASISWA' },
    ), null);

    assert.equal(await repository.findScheduleDetail(
      schedule.id, { id: dosenLain.id, role: 'DOSEN' },
    ), null);
  });
});