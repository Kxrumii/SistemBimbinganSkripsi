import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { AppError } from '../../utils/appError.js';
import { GuidanceService } from '../../modules/guidance/guidance.service.js';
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

    const updated = await repository.updateSchedule(
      created.id,
      'PENDING',
      { status: 'CONFIRMED' },
    );

    assert.ok(updated);
    assert.equal(updated.id, created.id);
    assert.equal(updated.status, 'CONFIRMED');
  });

  it('dua konfirmasi jadwal bertabrakan bersamaan -> hanya satu berhasil', async () => {
      const admin = await factory.createUser('ADMIN');
      const dosen = await factory.createUser('DOSEN');

      const thesisA = await factory.createThesis();
      const thesisB = await factory.createThesis();

      // Kedua skripsi memiliki dosen pembimbing aktif yang sama.
      await prisma.supervisorAssignment.create({
        data: {
          thesisId: thesisA.thesis.id,
          supervisorId: dosen.id,
          assignedById: admin.id,
        },
      });

      await prisma.supervisorAssignment.create({
        data: {
          thesisId: thesisB.thesis.id,
          supervisorId: dosen.id,
          assignedById: admin.id,
        },
      });

      // Dua jadwal memiliki waktu yang sama dan masih berada di masa depan.
      const scheduledAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const scheduleA = await repository.createSchedule({
        thesisId: thesisA.thesis.id,
        createdById: thesisA.student.id,
        topic: 'Bimbingan mahasiswa A',
        scheduledAt,
        locationOrLink: null,
        status: 'PENDING',
      });

      const scheduleB = await repository.createSchedule({
        thesisId: thesisB.thesis.id,
        createdById: thesisB.student.id,
        topic: 'Bimbingan mahasiswa B',
        scheduledAt,
        locationOrLink: null,
        status: 'PENDING',
      });

      const service = new GuidanceService(repository);
      const actor = {
        id: dosen.id,
        role: 'DOSEN' as const,
      };

      // Kedua konfirmasi berjalan bersamaan melalui transaksi PostgreSQL.
      const results = await Promise.allSettled([
        service.confirm(actor, scheduleA.id),
        service.confirm(actor, scheduleB.id),
      ]);


      const succeeded = results.filter(
        (result) => result.status === 'fulfilled',
      );

      const failed = results.filter(
        (result) => result.status === 'rejected',
      );

      assert.equal(succeeded.length, 1);
      assert.equal(failed.length, 1);

      const error = failed[0];

      assert.ok(error?.status === 'rejected');
      assert.ok(error.reason instanceof AppError);
      assert.equal(error.reason.statusCode, 409);
      assert.equal(error.reason.code, 'SCHEDULE_CONFLICT');

      // Pastikan hanya satu jadwal yang benar-benar CONFIRMED.
      const schedules = await prisma.guidanceSchedule.findMany({
        where: {
          id: {
            in: [scheduleA.id, scheduleB.id],
          },
        },
      });

      assert.equal(
        schedules.filter((schedule) => schedule.status === 'CONFIRMED').length,
        1,
      );

      assert.equal(
        schedules.filter((schedule) => schedule.status === 'PENDING').length,
        1,
      );

      // Pastikan hanya satu event CONFIRMED yang tersimpan.
      const confirmedEvents = await prisma.guidanceScheduleEvent.count({
        where: {
          scheduleId: {
            in: [scheduleA.id, scheduleB.id],
          },
          eventType: 'CONFIRMED',
        },
      });

      assert.equal(confirmedEvents, 1);
  });

  it('menolak update jika status jadwal sudah berubah', async () => {
    const { student, thesis } = await createAssignedThesis();

    const created = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Pembahasan Bab 1',
      scheduledAt: new Date('2030-05-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    const firstUpdate = await repository.updateSchedule(
      created.id,
      'PENDING',
      { status: 'CONFIRMED' },
    );

    assert.ok(firstUpdate);
    assert.equal(firstUpdate.status, 'CONFIRMED');

    const staleUpdate = await repository.updateSchedule(
      created.id,
      'PENDING',
      { status: 'REJECTED' },
    );

    assert.equal(staleUpdate, null);

    const current = await repository.findScheduleById(created.id);

    assert.ok(current);
    assert.equal(current.status, 'CONFIRMED');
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

    assert.equal(await repository.getThesisStatus(thesis.id), 'ACTIVE');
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

    await repository.updateSchedule(
      scheduleA.id,
      'PENDING',
      { status: 'CONFIRMED' },
    );

    await repository.updateSchedule(
      scheduleB.id,
      'PENDING',
      { status: 'CONFIRMED' },
    );

    const schedules =
      await repository.findReservedSlotsByLecturer(dosen.id);

    assert.equal(schedules.length, 2);
    assert.ok(schedules.every((item) => item.status === 'CONFIRMED'));

    const withoutA =
      await repository.findReservedSlotsByLecturer(
        dosen.id,
        scheduleA.id,
      );

    assert.equal(withoutA.length, 1);
    assert.equal(withoutA[0]?.id, scheduleB.id);
  });

  it('tetap memesan slot jadwal CONFIRMED yang sedang diusulkan ulang (CLR-014)', async () => {
    const { dosen, student, thesis } = await createAssignedThesis();

    const fromConfirmed = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Usulan dari CONFIRMED',
      scheduledAt: new Date('2030-06-10T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.updateSchedule(fromConfirmed.id, 'PENDING', {
      status: 'CONFIRMED',
    });
    await repository.updateSchedule(fromConfirmed.id, 'CONFIRMED', {
      status: 'RESCHEDULE_PROPOSED',
      proposedAt: new Date('2030-06-11T09:00:00.000Z'),
    });
    await repository.createEvent({
      scheduleId: fromConfirmed.id,
      actorId: dosen.id,
      eventType: 'RESCHEDULE_PROPOSED',
      previousStatus: 'CONFIRMED',
      newStatus: 'RESCHEDULE_PROPOSED',
      reason: null,
      oldTime: fromConfirmed.scheduledAt,
      proposedTime: new Date('2030-06-11T09:00:00.000Z'),
      createdAt: new Date('2030-06-01T09:00:00.000Z'),
    });

    const fromPending = await repository.createSchedule({
      thesisId: thesis.id,
      createdById: student.id,
      topic: 'Usulan dari PENDING',
      scheduledAt: new Date('2030-06-12T09:00:00.000Z'),
      locationOrLink: null,
      status: 'PENDING',
    });

    await repository.updateSchedule(fromPending.id, 'PENDING', {
      status: 'RESCHEDULE_PROPOSED',
      proposedAt: new Date('2030-06-13T09:00:00.000Z'),
    });
    await repository.createEvent({
      scheduleId: fromPending.id,
      actorId: dosen.id,
      eventType: 'RESCHEDULE_PROPOSED',
      previousStatus: 'PENDING',
      newStatus: 'RESCHEDULE_PROPOSED',
      reason: null,
      oldTime: fromPending.scheduledAt,
      proposedTime: new Date('2030-06-13T09:00:00.000Z'),
      createdAt: new Date('2030-06-01T09:00:00.000Z'),
    });

    const slots = await repository.findReservedSlotsByLecturer(dosen.id);

    assert.deepEqual(
      slots.map((slot) => slot.id),
      [fromConfirmed.id],
    );
    // Slot dihitung pada waktu lama, bukan waktu usulan.
    assert.equal(
      slots[0]?.scheduledAt.toISOString(),
      '2030-06-10T09:00:00.000Z',
    );
    assert.equal(slots[0]?.status, 'CONFIRMED');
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
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    assert.deepEqual(daftarMahasiswa.items.map((item) => item.id), [jadwalPertama.id]);

    const daftarDosen = await repository.listSchedules({
      actor: { id: pertama.dosen.id, role: 'DOSEN' },
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    assert.deepEqual(daftarDosen.items.map((item) => item.id), [jadwalPertama.id]);

    const mahasiswaLain = await factory.createUser('MAHASISWA');
    const dosenLain = await factory.createUser('DOSEN');

    assert.equal((await repository.listSchedules({
      actor: { id: mahasiswaLain.id, role: 'MAHASISWA' },
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    })).items.length, 0);

    assert.equal((await repository.listSchedules({
      actor: { id: dosenLain.id, role: 'DOSEN' },
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    })).items.length, 0);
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
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
      status: 'CONFIRMED',
      from: new Date('2030-05-11T00:00:00.000Z'),
      to: new Date('2030-05-13T00:00:00.000Z'),
      q: 'evaluasi',
    });

    assert.equal(result.items.length, 1);
    assert.equal(result.items[0]?.id, jadwalConfirmed.id);
    assert.equal(result.items[0]?.student.id, student.id);
  });

  it('menerapkan pagination daftar jadwal dan menghitung total seluruh hasil', async () => {
    const { student, thesis } = await createAssignedThesis();

    const jadwal = [];

    for (let index = 1; index <= 5; index += 1) {
      const schedule = await repository.createSchedule({
        thesisId: thesis.id,
        createdById: student.id,
        topic: `Bimbingan Pagination ${index}`,
        scheduledAt: new Date(`2031-05-${String(index).padStart(2, '0')}T09:00:00.000Z`),
        locationOrLink: null,
        status: 'PENDING',
      });

      jadwal.push(schedule);
    }

    const halamanPertama = await repository.listSchedules({
      actor: { id: student.id, role: 'MAHASISWA' },
      page: 1,
      pageSize: 2,
      skip: 0,
      take: 2,
    });

    const halamanKedua = await repository.listSchedules({
      actor: { id: student.id, role: 'MAHASISWA' },
      page: 2,
      pageSize: 2,
      skip: 2,
      take: 2,
    });

    assert.equal(halamanPertama.totalItems, 5);
    assert.equal(halamanKedua.totalItems, 5);

    // Urutan terbaru lebih dulu (scheduledAt menurun).
    assert.deepEqual(
      halamanPertama.items.map((item) => item.id),
      [jadwal[4]?.id, jadwal[3]?.id],
    );

    assert.deepEqual(
      halamanKedua.items.map((item) => item.id),
      [jadwal[2]?.id, jadwal[1]?.id],
    );

    assert.equal(halamanPertama.items.length, 2);
    assert.equal(halamanKedua.items.length, 2);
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

