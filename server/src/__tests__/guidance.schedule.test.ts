import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GUIDANCE_SLOT_DURATION_MINUTES,
  hasScheduleOverlap,
  isGuidanceScheduleOverdue,
  getEffectiveScheduleTime,
  type GuidanceScheduleSlot,
} from '../modules/guidance/guidance.schedule.js';

const now = new Date('2026-12-01T08:00:00+07:00');

const existingSchedule: GuidanceScheduleSlot = {
  id: 'schedule-1',
  lecturerId: 'lecturer-1',
  scheduledAt: new Date('2026-12-01T09:00:00+07:00'),
  status: 'CONFIRMED',
};

const candidate: GuidanceScheduleSlot = {
  id: 'schedule-2',
  lecturerId: 'lecturer-1',
  scheduledAt: new Date('2026-12-01T09:30:00+07:00'),
  status: 'CONFIRMED',
};

test('durasi reservasi slot adalah 60 menit', () => {
  assert.equal(GUIDANCE_SLOT_DURATION_MINUTES, 60);
});

test('jadwal dosen yang bertumpang tindih ditolak', () => {
  assert.equal(
    hasScheduleOverlap(candidate, [existingSchedule], now),
    true,
  );
});

test('jadwal dosen yang berbeda tidak dianggap bentrok', () => {
  assert.equal(
    hasScheduleOverlap(
      { ...candidate, lecturerId: 'lecturer-2' },
      [existingSchedule],
      now,
    ),
    false,
  );
});

test('jadwal yang berurutan tanpa tumpang tindih diterima', () => {
  assert.equal(
    hasScheduleOverlap(
      {
        ...candidate,
        scheduledAt: new Date('2026-12-01T10:00:00+07:00'),
      },
      [existingSchedule],
      now,
    ),
    false,
  );
});

test('jadwal selain CONFIRMED tidak dianggap bentrok', () => {
  assert.equal(
    hasScheduleOverlap(
      candidate,
      [{ ...existingSchedule, status: 'PENDING' }],
      now,
    ),
    false,
  );
});

test('jadwal yang sedang diedit tidak dihitung sebagai bentrok', () => {
  assert.equal(
    hasScheduleOverlap(
      { ...candidate, id: 'schedule-1' },
      [existingSchedule],
      now,
    ),
    false,
  );
});

test('jadwal kandidat PENDING tidak diperiksa sebagai bentrok', () => {
  assert.equal(
    hasScheduleOverlap(
      { ...candidate, status: 'PENDING' },
      [existingSchedule],
      now,
    ),
    false,
  );
});

test('jadwal yang mulai sebelum slot sebelumnya selesai ditolak', () => {
  assert.equal(
    hasScheduleOverlap(
      {
        ...candidate,
        scheduledAt: new Date('2026-12-01T09:59:00+07:00'),
      },
      [existingSchedule],
      now,
    ),
    true,
  );
});

test('jadwal overdue tidak menyebabkan bentrok', () => {
  const overdueSchedule: GuidanceScheduleSlot = {
    ...existingSchedule,
    scheduledAt: new Date('2026-12-01T07:00:00+07:00'),
  };

  assert.equal(
    hasScheduleOverlap(candidate, [overdueSchedule], now),
    false,
  );
});

test('jadwal RESCHEDULE_PROPOSED menggunakan proposedAt sebagai waktu efektif', () => {
  const schedule: GuidanceScheduleSlot = {
    ...existingSchedule,
    status: 'RESCHEDULE_PROPOSED',
    scheduledAt: new Date('2026-12-01T07:00:00+07:00'),
    proposedAt: new Date('2026-12-01T10:00:00+07:00'),
  };

  assert.equal(
    getEffectiveScheduleTime(schedule).getTime(),
    new Date('2026-12-01T10:00:00+07:00').getTime(),
  );
  assert.equal(isGuidanceScheduleOverdue(schedule, now), false);
});

test('jadwal RESCHEDULE_PROPOSED overdue berdasarkan proposedAt', () => {
  const schedule: GuidanceScheduleSlot = {
    ...existingSchedule,
    status: 'RESCHEDULE_PROPOSED',
    scheduledAt: new Date('2026-12-01T10:00:00+07:00'),
    proposedAt: new Date('2026-12-01T07:00:00+07:00'),
  };

  assert.equal(isGuidanceScheduleOverdue(schedule, now), true);
});

test('tanggal jadwal kandidat yang tidak valid ditolak', () => {
  assert.throws(
    () =>
      hasScheduleOverlap(
        {
          ...candidate,
          scheduledAt: new Date('tanggal-salah'),
        },
        [existingSchedule],
        now,
      ),
    /Tanggal atau waktu jadwal tidak valid/,
  );
});

test('tanggal jadwal yang sudah ada dan tidak valid ditolak', () => {
  assert.throws(
    () =>
      hasScheduleOverlap(
        candidate,
        [
          {
            ...existingSchedule,
            scheduledAt: new Date('tanggal-salah'),
          },
        ],
        now,
      ),
    /Tanggal atau waktu jadwal tidak valid/,
  );
});

test('tanggal kandidat PENDING yang tidak valid tetap ditolak', () => {
  assert.throws(
    () =>
      hasScheduleOverlap(
        {
          ...candidate,
          status: 'PENDING',
          scheduledAt: new Date('tanggal-salah'),
        },
        [existingSchedule],
        now,
      ),
    /Tanggal atau waktu jadwal tidak valid/,
  );
});

test('scheduledAt yang bukan objek Date ditolak', () => {
  assert.throws(
    () =>
      hasScheduleOverlap(
        {
          ...candidate,
          scheduledAt: '2026-12-01T09:30:00+07:00' as unknown as Date,
        },
        [existingSchedule],
        now,
      ),
    /Tanggal atau waktu jadwal tidak valid/,
  );
});