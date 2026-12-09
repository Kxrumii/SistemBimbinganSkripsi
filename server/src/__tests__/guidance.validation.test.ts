import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../utils/appError.js';
import { parseInput } from '../utils/validate.js';
import {
  cancelBodySchema,
  validateGuidanceRescheduleInput,
  validateGuidanceScheduleInput,
} from '../modules/guidance/guidance.validation.js';

function futureDateTime() {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}

const validInput = {
  topic: 'Bimbingan Bab 1',
  scheduledAt: futureDateTime(),
  locationOrLink: 'Ruang dosen',
};

function assertInvalidInput(action: () => unknown) {
  assert.throws(action, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, 400);
    assert.equal(error.code, 'VALIDATION_ERROR');
    return true;
  });
}

test('input jadwal valid diterima dan teks di-trim', () => {
  const result = validateGuidanceScheduleInput({
    ...validInput,
    topic: '  Bimbingan Bab 1  ',
    locationOrLink: '  Ruang dosen  ',
  });

  assert.equal(result.topic, 'Bimbingan Bab 1');
  assert.equal(result.locationOrLink, 'Ruang dosen');
  assert.ok(result.scheduledAt instanceof Date);
});

test('lokasi atau link boleh kosong', () => {
  const result = validateGuidanceScheduleInput({
    ...validInput,
    locationOrLink: '   ',
  });

  assert.equal(result.locationOrLink, null);
});

test('topik wajib diisi', () => {
  assertInvalidInput(() =>
    validateGuidanceScheduleInput({ ...validInput, topic: '   ' }),
  );
});

test('topik maksimal 200 karakter', () => {
  assertInvalidInput(() =>
    validateGuidanceScheduleInput({
      ...validInput,
      topic: 'a'.repeat(201),
    }),
  );
});

test('topik minimal 3 karakter', () => {
  assertInvalidInput(() =>
    validateGuidanceScheduleInput({
      ...validInput,
      topic: 'ab',
    }),
  );
});

test('lokasi atau link maksimal 255 karakter', () => {
  assertInvalidInput(() =>
    validateGuidanceScheduleInput({
      ...validInput,
      locationOrLink: 'a'.repeat(256),
    }),
  );
});

test('scheduledAt wajib memiliki timezone eksplisit', () => {
  assertInvalidInput(() =>
    validateGuidanceScheduleInput({
      ...validInput,
      scheduledAt: '2026-12-03T09:00:00',
    }),
  );
});

test('scheduledAt yang tidak valid ditolak', () => {
  assertInvalidInput(() =>
    validateGuidanceScheduleInput({
      ...validInput,
      scheduledAt: 'bukan-tanggal',
    }),
  );
});

test('input jadwal selain object ditolak', () => {
  assertInvalidInput(() => validateGuidanceScheduleInput(null));
});

test('reschedule menerima proposedTime dengan timezone', () => {
  const result = validateGuidanceRescheduleInput({
    proposedTime: futureDateTime(),
  });

  assert.ok(result.proposedAt instanceof Date);
});

test('reschedule tanpa proposedTime yang valid ditolak', () => {
  assertInvalidInput(() =>
    validateGuidanceRescheduleInput({
      proposedTime: '2026-12-04T10:00:00',
    }),
  );
});


function assertFieldError(action: () => unknown, field: string) {
  assert.throws(action, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'VALIDATION_ERROR');
    assert.ok(error.details?.some((detail) => detail.field === field));
    return true;
  });
}

test('tanggal kalender yang tidak mungkin ditolak dengan details', () => {
  assertFieldError(
    () =>
      validateGuidanceScheduleInput({
        topic: 'Bimbingan',
        scheduledAt: '2026-02-30T09:00:00+07:00',
      }),
    'scheduledAt',
  );
});

test('jam dan menit di luar batas ditolak dengan details', () => {
  assertFieldError(
    () =>
      validateGuidanceScheduleInput({
        topic: 'Bimbingan',
        scheduledAt: '2026-12-05T25:70:00+07:00',
      }),
    'scheduledAt',
  );
});

test('waktu reschedule di masa lalu ditolak pada field proposedTime', () => {
  assertFieldError(
    () => validateGuidanceRescheduleInput({ proposedTime: '2020-01-01T09:00:00+07:00' }),
    'proposedTime',
  );
});

test('alasan pembatalan yang valid diterima dan di-trim', () => {
  assert.deepEqual(
    parseInput(cancelBodySchema, { reason: '  Ada keperluan mendadak  ' }),
    { reason: 'Ada keperluan mendadak' },
  );
});

test('alasan pembatalan kosong, hanya spasi, atau tidak ada ditolak pada field reason', () => {
  for (const body of [{ reason: '' }, { reason: '   ' }, {}]) {
    assertFieldError(() => parseInput(cancelBodySchema, body), 'reason');
  }
});
