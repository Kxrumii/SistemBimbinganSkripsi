import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../utils/appError.js';
import {
  GuidanceService,
  type GuidanceActor,
  type GuidanceRepository,
  type GuidanceScheduleRecord,
  type GuidanceSchedulePatch,
  type GuidanceScheduleListRecord,
  type GuidanceScheduleDetailRecord,
} from '../modules/guidance/guidance.service.js';

const student: GuidanceActor = {
  id: 'student-1',
  role: 'MAHASISWA',
};

const lecturer: GuidanceActor = {
  id: 'lecturer-1',
  role: 'DOSEN',
};

const scheduleId = 'schedule-1';
const thesisId = 'thesis-1';

function makeSchedule(
  overrides: Partial<GuidanceScheduleRecord> = {},
): GuidanceScheduleRecord {
  return {
    id: scheduleId,
    thesisId,
    createdById: student.id,
    topic: 'Bimbingan Bab 1',
    scheduledAt: new Date('2026-12-05T02:00:00.000Z'),
    proposedAt: null,
    locationOrLink: 'Ruang dosen',
    status: 'PENDING',
    ...overrides,
  };
}

function createRepository(
  initialSchedule: GuidanceScheduleRecord | null = makeSchedule(),
) {
  let schedule = initialSchedule
    ? { ...initialSchedule }
    : null;

  const events: Array<Record<string, unknown>> = [];
  const updates: GuidanceSchedulePatch[] = [];

  let studentOwner = true;
  let thesisActive = true;
  let activeSupervisor = true;
  let supervisorId: string | null = lecturer.id;

  let confirmedSchedules: Array<{
    id: string;
    lecturerId: string;
    scheduledAt: Date;
    status: 'CONFIRMED';
  }> = [];

  let failEvent = false;
  let thesisStage: 'SUPERVISOR_ASSIGNED' | 'GUIDANCE_IN_PROGRESS' =
    'SUPERVISOR_ASSIGNED';

  const stageHistories: Array<Record<string, unknown>> = [];

  let mockSchedules: Awaited<
    ReturnType<GuidanceRepository['listSchedules']>
  > = [];

  let mockDetail: Awaited<
    ReturnType<GuidanceRepository['findScheduleDetail']>
  > = null;

  const repository: GuidanceRepository = {
    async transaction(work) {
      const previousSchedule = schedule
        ? { ...schedule }
        : null;
      const previousEvents = events.length;
      const previousUpdates = updates.length;

      try {
        return await work(repository);
      } catch (error) {
        schedule = previousSchedule;
        events.splice(previousEvents);
        updates.splice(previousUpdates);
        throw error;
      }
    },

    async findScheduleById(id) {
      return schedule?.id === id ? { ...schedule } : null;
    },

    async createSchedule(input) {
      const created = makeSchedule({
        ...input,
        id: scheduleId,
      });
      schedule = created;
      return { ...created };
    },

    async updateSchedule(_id, patch) {
      if (!schedule) {
        throw new Error('Schedule tidak tersedia');
      }

      updates.push({ ...patch });
      schedule = { ...schedule, ...patch };
      return { ...schedule };
    },

    async createEvent(event) {
      if (failEvent) {
        throw new Error('Simulasi kegagalan event');
      }

      events.push(event);
      return event;
    },

    async isStudentOwner(_thesisId, studentId) {
      return studentOwner && studentId === student.id;
    },

    async isThesisActive() {
      return thesisActive;
    },

    async advanceThesisToGuidanceStageIfNeeded(
      _thesisId,
      actorId,
    ) {
      if (thesisStage !== 'SUPERVISOR_ASSIGNED') {
        return false;
      }

      thesisStage = 'GUIDANCE_IN_PROGRESS';

      stageHistories.push({
        thesisId,
        actorId,
        stage: 'GUIDANCE_IN_PROGRESS',
        sourceEvent: 'FIRST_GUIDANCE_COMPLETED',
      });

      return true;
    },

    async isActiveSupervisor(_thesisId, lecturerId) {
      return activeSupervisor && lecturerId === lecturer.id;
    },

    async getActiveSupervisorId() {
      return supervisorId;
    },

    async findConfirmedSchedulesByLecturer() {
      return confirmedSchedules;
    },

    async findLatestRescheduleProposalEvent() {
      const proposal = [...events]
        .reverse()
        .find((event) => event.eventType === 'RESCHEDULE_PROPOSED');

      if (!proposal) return null;

      return {
        actorId: String(proposal.actorId),
        previousStatus: proposal.previousStatus as
          | 'PENDING'
          | 'CONFIRMED'
          | null,
      };
    },

    async listSchedules(_query) {
      return mockSchedules;
    },

    async findScheduleDetail(id, actor) {
      if (
        mockDetail?.id === id &&
        (actor.role === 'ADMIN' ||
          (actor.role === 'MAHASISWA' && actor.id === student.id) ||
          (actor.role === 'DOSEN' && actor.id === lecturer.id))
      ) {
        return mockDetail;
      }

      return null;
    },
  };

  return {
    repository,
    events,
    updates,
    stageHistories,
    getThesisStage: () => thesisStage,
    getSchedule: () => schedule,
    setStudentOwner: (value: boolean) => {
      studentOwner = value;
    },
    setThesisActive: (value: boolean) => {
      thesisActive = value;
    },
    setActiveSupervisor: (value: boolean) => {
      activeSupervisor = value;
    },
    setSupervisorId: (value: string | null) => {
      supervisorId = value;
    },
    setConfirmedSchedules: (value: typeof confirmedSchedules) => {
      confirmedSchedules = value;
    },
    setFailEvent: (value: boolean) => {
      failEvent = value;
    },
    setMockSchedules: (value: typeof mockSchedules) => {
      mockSchedules = value;
    },
    setMockDetail: (value: typeof mockDetail) => {
      mockDetail = value;
    },
  };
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

test('mahasiswa dapat melihat daftar jadwal miliknya', async () => {
  const mock = createRepository();
  const service = new GuidanceService(mock.repository);

  const schedules: GuidanceScheduleListRecord[] = [
    {
      ...makeSchedule(),
      student: {
        id: student.id,
        name: 'Mahasiswa Test',
      },
    },
  ];

  mock.setMockSchedules(schedules);

  const result = await service.list(student, {
    status: 'PENDING',
  });

  assert.deepEqual(result, schedules);
});

test('filter tanggal mulai yang melewati tanggal akhir ditolak', async () => {
  const service = new GuidanceService(createRepository().repository);

  await assertAppError(
    () => service.list(student, {
      from: new Date('2026-12-10T00:00:00.000Z'),
      to: new Date('2026-12-05T00:00:00.000Z'),
    }),
    400,
    'INVALID_GUIDANCE_INPUT',
  );
});

test('detail jadwal beserta event berhasil dikembalikan', async () => {
  const mock = createRepository();
  const service = new GuidanceService(mock.repository);

  const detail: GuidanceScheduleDetailRecord = {
    ...makeSchedule(),
    student: {
      id: student.id,
      name: 'Mahasiswa Test',
    },
    events: [],
  };

  mock.setMockDetail(detail);

  const result = await service.getDetail(student, scheduleId);

  assert.deepEqual(result, detail);
});

test('detail jadwal yang tidak ditemukan menghasilkan 404', async () => {
  const service = new GuidanceService(createRepository().repository);

  await assertAppError(
    () => service.getDetail(student, 'schedule-tidak-ada'),
    404,
    'GUIDANCE_NOT_FOUND',
  );
});

test('mahasiswa berhasil mengajukan jadwal dan event CREATED tercatat', async () => {
  const mock = createRepository(null);
  const service = new GuidanceService(mock.repository);

  const result = await service.request(student, thesisId, {
    topic: 'Bimbingan Bab 1',
    scheduledAt: '2026-12-05T09:00:00+07:00',
    locationOrLink: 'Ruang dosen',
  });

  assert.equal(result.status, 'PENDING');
  assert.equal(mock.events.length, 1);
  assert.equal(mock.events[0].eventType, 'CREATED');
  assert.equal(mock.events[0].newStatus, 'PENDING');
});

test('mahasiswa tidak dapat mengajukan jadwal untuk skripsi orang lain', async () => {
  const mock = createRepository(null);
  mock.setStudentOwner(false);
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.request(student, thesisId, {
      topic: 'Bimbingan',
      scheduledAt: '2026-12-05T09:00:00+07:00',
    }),
    403,
    'FORBIDDEN',
  );

  assert.equal(mock.events.length, 0);
});

test('mahasiswa tidak dapat mengajukan jadwal untuk skripsi yang sudah selesai', async () => {
  const mock = createRepository(null);
  mock.setThesisActive(false);
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.request(student, thesisId, {
      topic: 'Bimbingan Bab 1',
      scheduledAt: '2026-12-05T09:00:00+07:00',
    }),
    409,
    'THESIS_NOT_ACTIVE',
  );

  assert.equal(mock.events.length, 0);
});

test('dosen tidak dapat mengelola jadwal skripsi yang sudah selesai', async () => {
  const mock = createRepository();
  mock.setThesisActive(false);
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.confirm(lecturer, scheduleId),
    409,
    'THESIS_NOT_ACTIVE',
  );

  assert.equal(mock.events.length, 0);
});

test('dosen berhasil mengonfirmasi jadwal', async () => {
  const mock = createRepository();
  const service = new GuidanceService(mock.repository);

  const result = await service.confirm(lecturer, scheduleId);

  assert.equal(result.status, 'CONFIRMED');
  assert.equal(mock.events[0].eventType, 'CONFIRMED');
});

test('dosen yang bukan pembimbing aktif tidak dapat mengonfirmasi', async () => {
  const mock = createRepository();
  mock.setActiveSupervisor(false);
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.confirm(lecturer, scheduleId),
    403,
    'FORBIDDEN',
  );

  assert.equal(mock.events.length, 0);
});

test('jadwal yang bentrok tidak dapat dikonfirmasi', async () => {
  const mock = createRepository();
  mock.setConfirmedSchedules([
    {
      id: 'schedule-other',
      lecturerId: lecturer.id,
      scheduledAt: new Date('2026-12-05T02:30:00.000Z'),
      status: 'CONFIRMED',
    },
  ]);

  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.confirm(lecturer, scheduleId),
    409,
    'GUIDANCE_SCHEDULE_CONFLICT',
  );

  assert.equal(mock.events.length, 0);
});

test('dosen berhasil menolak jadwal dan alasan tercatat', async () => {
  const mock = createRepository();
  const service = new GuidanceService(mock.repository);

  const result = await service.reject(
    lecturer,
    scheduleId,
    'Jadwal tidak sesuai',
  );

  assert.equal(result.status, 'REJECTED');
  assert.equal(mock.events[0].reason, 'Jadwal tidak sesuai');
});

test('mahasiswa berhasil mengusulkan reschedule pada jadwal PENDING', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'PENDING' }),
  );
  const service = new GuidanceService(mock.repository);

  const result = await service.proposeReschedule(
    student,
    scheduleId,
    {
      proposedAt: '2026-12-06T09:00:00+07:00',
    },
  );

  assert.equal(result.status, 'RESCHEDULE_PROPOSED');
  assert.equal(mock.events.length, 1);
  assert.equal(
    mock.events[0].eventType,
    'RESCHEDULE_PROPOSED',
  );
});

test('dosen pembimbing aktif dapat mengusulkan reschedule pada jadwal PENDING', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'PENDING' }),
  );
  const service = new GuidanceService(mock.repository);

  const result = await service.proposeReschedule(
    lecturer,
    scheduleId,
    { proposedAt: '2026-12-06T09:00:00+07:00' },
  );

  assert.equal(result.status, 'RESCHEDULE_PROPOSED');
  assert.equal(mock.events[0].eventType, 'RESCHEDULE_PROPOSED');
});

test('mahasiswa berhasil mengusulkan reschedule tanpa mengubah waktu aktif', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'CONFIRMED' }),
  );
  const service = new GuidanceService(mock.repository);

  const oldTime = mock.getSchedule()!.scheduledAt.getTime();

  const result = await service.proposeReschedule(
    student,
    scheduleId,
    { proposedAt: '2026-12-06T09:00:00+07:00' },
  );

  assert.equal(result.status, 'RESCHEDULE_PROPOSED');
  assert.equal(result.scheduledAt.getTime(), oldTime);
  assert.ok(result.proposedAt instanceof Date);
  assert.equal(mock.events[0].eventType, 'RESCHEDULE_PROPOSED');
});

test('pengusul reschedule tidak dapat menyetujui usulannya sendiri', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'CONFIRMED' }),
  );
  const service = new GuidanceService(mock.repository);

  await service.proposeReschedule(student, scheduleId, {
    proposedAt: '2026-12-06T09:00:00+07:00',
  });

  await assertAppError(
    () => service.resolveReschedule(student, scheduleId, 'ACCEPTED'),
    403,
    'FORBIDDEN',
  );

  assert.equal(mock.getSchedule()!.status, 'RESCHEDULE_PROPOSED');
});

test('penerima dapat menyetujui reschedule dan waktu baru diterapkan', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'CONFIRMED' }),
  );
  const service = new GuidanceService(mock.repository);

  await service.proposeReschedule(student, scheduleId, {
    proposedAt: '2026-12-06T09:00:00+07:00',
  });

  const result = await service.resolveReschedule(
    lecturer,
    scheduleId,
    'ACCEPTED',
  );

  assert.equal(result.status, 'CONFIRMED');
  assert.equal(
    result.scheduledAt.toISOString(),
    '2026-12-06T02:00:00.000Z',
  );
  assert.equal(result.proposedAt, null);
  assert.equal(mock.events[1].eventType, 'RESCHEDULE_ACCEPTED');
});

test('penerima menolak reschedule dan waktu lama dipertahankan', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'CONFIRMED' }),
  );
  const service = new GuidanceService(mock.repository);

  const oldTime = mock.getSchedule()!.scheduledAt.getTime();

  await service.proposeReschedule(student, scheduleId, {
    proposedAt: '2026-12-06T09:00:00+07:00',
  });

  const result = await service.resolveReschedule(
    lecturer,
    scheduleId,
    'REJECTED',
  );

  assert.equal(result.status, 'CONFIRMED');
  assert.equal(result.scheduledAt.getTime(), oldTime);
  assert.equal(result.proposedAt, null);
  assert.equal(mock.events[1].eventType, 'RESCHEDULE_DECLINED');
});

test('pembatalan tanpa alasan ditolak', async () => {
  const mock = createRepository();
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.cancel(student, scheduleId, '   '),
    400,
    'INVALID_GUIDANCE_INPUT',
  );

  assert.equal(mock.events.length, 0);
});

test('dosen tidak dapat membatalkan jadwal PENDING', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'PENDING' }),
  );
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () =>
      service.cancel(
        lecturer,
        scheduleId,
        'Ada keperluan mendadak',
      ),
    403,
    'FORBIDDEN',
  );

  assert.equal(mock.getSchedule()!.status, 'PENDING');
  assert.equal(mock.events.length, 0);
});

test('mahasiswa berhasil membatalkan jadwal dengan alasan', async () => {
  const mock = createRepository();
  const service = new GuidanceService(mock.repository);

  const result = await service.cancel(
    student,
    scheduleId,
    'Ada keperluan mendadak',
  );

  assert.equal(result.status, 'CANCELLED');
  assert.equal(mock.events[0].reason, 'Ada keperluan mendadak');
});

test('dosen berhasil menyelesaikan jadwal CONFIRMED', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'CONFIRMED' }),
  );
  const service = new GuidanceService(mock.repository);

  const result = await service.complete(lecturer, scheduleId);

  assert.equal(result.status, 'COMPLETED');
  assert.equal(mock.events[0].eventType, 'COMPLETED');
  assert.equal(
    mock.getThesisStage(),
    'GUIDANCE_IN_PROGRESS',
  );
  assert.equal(mock.stageHistories.length, 1);
  assert.equal(
    mock.stageHistories[0].sourceEvent,
    'FIRST_GUIDANCE_COMPLETED',
  );
});

test('status terminal tidak dapat diubah kembali', async () => {
  const mock = createRepository(
    makeSchedule({ status: 'COMPLETED' }),
  );
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.cancel(student, scheduleId, 'Membatalkan'),
    409,
    'INVALID_GUIDANCE_TRANSITION',
  );

  assert.equal(mock.events.length, 0);
});

test('jadwal tidak ditemukan menghasilkan 404', async () => {
  const mock = createRepository(null);
  const service = new GuidanceService(mock.repository);

  await assertAppError(
    () => service.confirm(lecturer, scheduleId),
    404,
    'GUIDANCE_NOT_FOUND',
  );

  assert.equal(mock.events.length, 0);
});

test('perubahan jadwal dibatalkan jika pencatatan event gagal', async () => {
  const mock = createRepository();
  mock.setFailEvent(true);
  const service = new GuidanceService(mock.repository);

  await assert.rejects(
    () => service.confirm(lecturer, scheduleId),
    /Simulasi kegagalan event/,
  );

  assert.equal(mock.getSchedule()!.status, 'PENDING');
  assert.equal(mock.events.length, 0);
});