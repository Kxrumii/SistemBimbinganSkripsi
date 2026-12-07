import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../utils/appError.js';
import {
  proposeGuidanceReschedule,
  resolveGuidanceReschedule,
  type GuidanceRescheduleState,
} from '../modules/guidance/guidance.reschedule.js';

const oldTime = new Date('2026-12-03T02:00:00.000Z');
const newTime = new Date('2026-12-04T03:00:00.000Z');

function createState(
  overrides: Partial<GuidanceRescheduleState> = {},
): GuidanceRescheduleState {
  return {
    status: 'CONFIRMED',
    scheduledAt: oldTime,
    proposedAt: null,
    ...overrides,
  };
}

test('pengajuan reschedule tidak mengubah jadwal aktif', () => {
  const result = proposeGuidanceReschedule(
    createState(),
    newTime,
  );

  assert.equal(result.status, 'RESCHEDULE_PROPOSED');
  assert.equal(result.scheduledAt, oldTime);
  assert.equal(result.proposedAt, newTime);
  assert.equal(result.originalStatus, 'CONFIRMED');
});

test('reschedule dapat diajukan dari PENDING', () => {
  const result = proposeGuidanceReschedule(
    createState({ status: 'PENDING' }),
    newTime,
  );

  assert.equal(result.originalStatus, 'PENDING');
  assert.equal(result.scheduledAt, oldTime);
});

test('reschedule dari status terminal ditolak', () => {
  assert.throws(
    () =>
      proposeGuidanceReschedule(
        createState({ status: 'COMPLETED' }),
        newTime,
      ),
    (error: unknown) =>
      error instanceof AppError && error.statusCode === 409,
  );
});

test('waktu usulan yang sama dengan jadwal lama ditolak', () => {
  assert.throws(
    () => proposeGuidanceReschedule(createState(), oldTime),
    (error: unknown) =>
      error instanceof AppError && error.statusCode === 400,
  );
});

test('tanggal usulan yang tidak valid ditolak', () => {
  assert.throws(
    () => proposeGuidanceReschedule(createState(), new Date('invalid')),
    AppError,
  );
});

test('reschedule diterima menerapkan waktu baru', () => {
  const pending = proposeGuidanceReschedule(createState(), newTime);

  const result = resolveGuidanceReschedule(
    pending,
    pending.originalStatus,
    'ACCEPTED',
  );

  assert.equal(result.status, 'CONFIRMED');
  assert.equal(result.scheduledAt, newTime);
  assert.equal(result.proposedAt, null);
});

test('reschedule ditolak mempertahankan waktu lama', () => {
  const pending = proposeGuidanceReschedule(createState(), newTime);

  const result = resolveGuidanceReschedule(
    pending,
    pending.originalStatus,
    'REJECTED',
  );

  assert.equal(result.status, 'CONFIRMED');
  assert.equal(result.scheduledAt, oldTime);
  assert.equal(result.proposedAt, null);
});

test('reschedule yang ditolak mengembalikan status PENDING', () => {
  const pending = proposeGuidanceReschedule(
    createState({ status: 'PENDING' }),
    newTime,
  );

  const result = resolveGuidanceReschedule(
    pending,
    pending.originalStatus,
    'REJECTED',
  );

  assert.equal(result.status, 'PENDING');
  assert.equal(result.scheduledAt, oldTime);
});

test('keputusan ditolak jika tidak ada usulan reschedule', () => {
  assert.throws(
    () =>
      resolveGuidanceReschedule(
        createState(),
        'CONFIRMED',
        'ACCEPTED',
      ),
    (error: unknown) =>
      error instanceof AppError && error.statusCode === 409,
  );
});

test('keputusan ditolak jika waktu usulan tidak tersedia', () => {
  assert.throws(
    () =>
      resolveGuidanceReschedule(
        createState({
          status: 'RESCHEDULE_PROPOSED',
          proposedAt: null,
        }),
        'CONFIRMED',
        'ACCEPTED',
      ),
    (error: unknown) =>
      error instanceof AppError && error.statusCode === 409,
  );
});