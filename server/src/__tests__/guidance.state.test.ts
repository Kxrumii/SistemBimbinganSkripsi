import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canTransitionGuidanceStatus,
  hasValidCancellationReason,
} from '../modules/guidance/guidance.state.js';

test('PENDING dapat dikonfirmasi', () => {
  assert.equal(
    canTransitionGuidanceStatus('PENDING', 'CONFIRMED'),
    true,
  );
});

test('PENDING dapat ditolak', () => {
  assert.equal(
    canTransitionGuidanceStatus('PENDING', 'REJECTED'),
    true,
  );
});

test('PENDING tidak dapat langsung diselesaikan', () => {
  assert.equal(
    canTransitionGuidanceStatus('PENDING', 'COMPLETED'),
    false,
  );
});

test('CONFIRMED dapat mengajukan reschedule', () => {
  assert.equal(
    canTransitionGuidanceStatus('CONFIRMED', 'RESCHEDULE_PROPOSED'),
    true,
  );
});

test('RESCHEDULE_PROPOSED yang ditolak dapat kembali ke CONFIRMED', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'CONFIRMED',
      {
        originalStatus: 'CONFIRMED',
        rescheduleDecision: 'REJECTED',
      },
    ),
    true,
  );
});

test('RESCHEDULE_PROPOSED tidak dapat kembali ke status yang salah', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'PENDING',
      { originalStatus: 'CONFIRMED',
        rescheduleDecision: 'REJECTED'
       },
    ),
    false,
  );
});

test('Status terminal tidak dapat berubah lagi', () => {
  assert.equal(
    canTransitionGuidanceStatus('COMPLETED', 'CANCELLED'),
    false,
  );

  assert.equal(
    canTransitionGuidanceStatus('REJECTED', 'CONFIRMED'),
    false,
  );

  assert.equal(
    canTransitionGuidanceStatus('CANCELLED', 'PENDING'),
    false,
  );
});

test('Alasan pembatalan yang valid diterima', () => {
  assert.equal(
    hasValidCancellationReason('Ada keperluan mendadak'),
    true,
  );
});

test('Alasan pembatalan kosong ditolak', () => {
  assert.equal(hasValidCancellationReason(''), false);
});

test('Alasan pembatalan yang hanya berisi spasi ditolak', () => {
  assert.equal(hasValidCancellationReason('   '), false);
});

test('RESCHEDULE_PROPOSED yang diterima menjadi CONFIRMED', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'CONFIRMED',
      {
        originalStatus: 'PENDING',
        rescheduleDecision: 'ACCEPTED',
      },
    ),
    true,
  );
});

test('RESCHEDULE_PROPOSED tanpa originalStatus tidak dapat diterima', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'CONFIRMED',
      { rescheduleDecision: 'ACCEPTED' },
    ),
    false,
  );
});

test('RESCHEDULE_PROPOSED yang ditolak dapat kembali ke PENDING', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'PENDING',
      {
        originalStatus: 'PENDING',
        rescheduleDecision: 'REJECTED',
      },
    ),
    true,
  );
});

test('RESCHEDULE_PROPOSED tanpa keputusan ditolak', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'CONFIRMED',
    ),
    false,
  );
});

test('RESCHEDULE_PROPOSED tidak boleh kembali ke status yang berbeda', () => {
  assert.equal(
    canTransitionGuidanceStatus(
      'RESCHEDULE_PROPOSED',
      'CONFIRMED',
      {
        originalStatus: 'PENDING',
        rescheduleDecision: 'REJECTED',
      },
    ),
    false,
  );
});