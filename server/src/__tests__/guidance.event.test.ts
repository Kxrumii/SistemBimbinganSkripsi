import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGuidanceEvent,
} from '../modules/guidance/guidance.event.js';

test('berhasil membuat event perubahan status', () => {
  const event = createGuidanceEvent({
    scheduleId: 'schedule-1',
    actorId: 'lecturer-1',
    eventType: 'CONFIRMED',
    previousStatus: 'PENDING',
    newStatus: 'CONFIRMED',
  });

  assert.equal(event.scheduleId, 'schedule-1');
  assert.equal(event.actorId, 'lecturer-1');
  assert.equal(event.eventType, 'CONFIRMED');
  assert.equal(event.previousStatus, 'PENDING');
  assert.equal(event.newStatus, 'CONFIRMED');
  assert.equal(event.reason, null);
  assert.equal(event.oldTime, null);
  assert.equal(event.proposedTime, null);
  assert.ok(event.createdAt instanceof Date);
});

test('berhasil menyimpan alasan pembatalan', () => {
  const event = createGuidanceEvent({
    scheduleId: 'schedule-1',
    actorId: 'student-1',
    eventType: 'CANCELLED',
    previousStatus: 'PENDING',
    newStatus: 'CANCELLED',
    reason: ' Ada keperluan mendadak ',
  });

  assert.equal(event.reason, 'Ada keperluan mendadak');
});

test('pembatalan tanpa alasan ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: 'student-1',
        eventType: 'CANCELLED',
        previousStatus: 'PENDING',
        newStatus: 'CANCELLED',
      }),
    /Alasan pembatalan wajib diisi/,
  );
});

test('ID jadwal kosong ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: ' ',
        actorId: 'student-1',
        eventType: 'CREATED',
        previousStatus: null,
        newStatus: 'PENDING',
      }),
    /ID jadwal wajib diisi/,
  );
});

test('ID pelaku kosong ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: ' ',
        eventType: 'CREATED',
        previousStatus: null,
        newStatus: 'PENDING',
      }),
    /ID pelaku perubahan wajib diisi/,
  );
});

test('waktu event dapat ditentukan secara eksplisit', () => {
  const createdAt = new Date('2026-12-01T09:00:00+07:00');
  const oldTime = new Date('2026-12-03T09:00:00+07:00');
  const proposedTime = new Date('2026-12-04T10:00:00+07:00');

  const event = createGuidanceEvent({
    scheduleId: 'schedule-1',
    actorId: 'lecturer-1',
    eventType: 'RESCHEDULE_PROPOSED',
    previousStatus: 'CONFIRMED',
    newStatus: 'RESCHEDULE_PROPOSED',
    oldTime,
    proposedTime,
    createdAt,
  });

  assert.equal(event.createdAt, createdAt);
  assert.equal(event.oldTime, oldTime);
  assert.equal(event.proposedTime, proposedTime);
});

test('event CREATED harus memiliki status awal null dan status baru PENDING', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: 'student-1',
        eventType: 'CREATED',
        previousStatus: 'PENDING',
        newStatus: 'PENDING',
      }),
    /Jenis event tidak sesuai/,
  );
});

test('event RESCHEDULE_ACCEPTED mencatat transisi ke CONFIRMED', () => {
  const event = createGuidanceEvent({
    scheduleId: 'schedule-1',
    actorId: 'student-1',
    eventType: 'RESCHEDULE_ACCEPTED',
    previousStatus: 'RESCHEDULE_PROPOSED',
    newStatus: 'CONFIRMED',
  });

  assert.equal(event.previousStatus, 'RESCHEDULE_PROPOSED');
  assert.equal(event.newStatus, 'CONFIRMED');
});

test('event RESCHEDULE_DECLINED dapat mengembalikan status ke PENDING', () => {
  const event = createGuidanceEvent({
    scheduleId: 'schedule-1',
    actorId: 'lecturer-1',
    eventType: 'RESCHEDULE_DECLINED',
    previousStatus: 'RESCHEDULE_PROPOSED',
    newStatus: 'PENDING',
  });

  assert.equal(event.previousStatus, 'RESCHEDULE_PROPOSED');
  assert.equal(event.newStatus, 'PENDING');
});

test('event RESCHEDULE_DECLINED dapat mengembalikan status ke CONFIRMED', () => {
  const event = createGuidanceEvent({
    scheduleId: 'schedule-1',
    actorId: 'lecturer-1',
    eventType: 'RESCHEDULE_DECLINED',
    previousStatus: 'RESCHEDULE_PROPOSED',
    newStatus: 'CONFIRMED',
  });

  assert.equal(event.previousStatus, 'RESCHEDULE_PROPOSED');
  assert.equal(event.newStatus, 'CONFIRMED');
});

test('event dengan jenis dan status yang tidak cocok ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: 'lecturer-1',
        eventType: 'COMPLETED',
        previousStatus: 'CONFIRMED',
        newStatus: 'PENDING',
      }),
    /Jenis event tidak sesuai/,
  );
});

test('tanggal createdAt yang tidak valid ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: 'lecturer-1',
        eventType: 'CONFIRMED',
        previousStatus: 'PENDING',
        newStatus: 'CONFIRMED',
        createdAt: new Date('tanggal-salah'),
      }),
    /Waktu event tidak valid/,
  );
});

test('oldTime yang tidak valid ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: 'lecturer-1',
        eventType: 'RESCHEDULE_PROPOSED',
        previousStatus: 'CONFIRMED',
        newStatus: 'RESCHEDULE_PROPOSED',
        oldTime: new Date('tanggal-salah'),
      }),
    /Tanggal atau waktu jadwal tidak valid/,
  );
});

test('proposedTime yang tidak valid ditolak', () => {
  assert.throws(
    () =>
      createGuidanceEvent({
        scheduleId: 'schedule-1',
        actorId: 'lecturer-1',
        eventType: 'RESCHEDULE_PROPOSED',
        previousStatus: 'CONFIRMED',
        newStatus: 'RESCHEDULE_PROPOSED',
        proposedTime: new Date('tanggal-salah'),
      }),
    /Tanggal atau waktu jadwal tidak valid/,
  );
});