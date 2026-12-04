import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../utils/appError.js';
import {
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
    assert.equal(error.code, 'INVALID_GUIDANCE_INPUT');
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

test('reschedule menerima proposedAt dengan timezone', () => {
  const result = validateGuidanceRescheduleInput({
    proposedAt: futureDateTime(),
  });

  assert.ok(result.proposedAt instanceof Date);
});

test('reschedule tanpa proposedAt yang valid ditolak', () => {
  assertInvalidInput(() =>
    validateGuidanceRescheduleInput({
      proposedAt: '2026-12-04T10:00:00',
    }),
  );
});


test('tanggal kalender yang tidak mungkin ditolak', () => {
  assert.throws(
    () =>
      validateGuidanceScheduleInput({
        topic: 'Bimbingan',
        scheduledAt: '2026-02-30T09:00:00+07:00',
      }),
    /scheduledAt tidak valid/,
  );
});

test('jam dan menit di luar batas ditolak', () => {
  assert.throws(
    () =>
      validateGuidanceScheduleInput({
        topic: 'Bimbingan',
        scheduledAt: '2026-12-05T25:70:00+07:00',
      }),
    /scheduledAt tidak valid/,
  );
});