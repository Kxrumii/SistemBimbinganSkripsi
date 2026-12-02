import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canTransitionSubmissionStatus,
  getSubmissionDecisionType,
  SUBMISSION_DECISION_TYPES,
  SUBMISSION_STATUSES,
  isActiveSubmissionStatus,
  isTerminalSubmissionStatus,
} from '../modules/submission/submission.state.js';

test('should contain all six submission statuses', () => {
  assert.deepEqual(SUBMISSION_STATUSES, [
    'DRAFT',
    'SUBMITTED',
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'WITHDRAWN',
  ]);
});

test('should identify active submission statuses', () => {
  assert.equal(isActiveSubmissionStatus('DRAFT'), true);
  assert.equal(isActiveSubmissionStatus('SUBMITTED'), true);
  assert.equal(isActiveSubmissionStatus('UNDER_REVIEW'), true);
});

test('should not identify terminal statuses as active', () => {
  assert.equal(isActiveSubmissionStatus('APPROVED'), false);
  assert.equal(isActiveSubmissionStatus('REJECTED'), false);
  assert.equal(isActiveSubmissionStatus('WITHDRAWN'), false);
});

test('should identify terminal submission statuses', () => {
  assert.equal(isTerminalSubmissionStatus('APPROVED'), true);
  assert.equal(isTerminalSubmissionStatus('REJECTED'), true);
  assert.equal(isTerminalSubmissionStatus('WITHDRAWN'), true);
});

test('should not identify active statuses as terminal', () => {
  assert.equal(isTerminalSubmissionStatus('DRAFT'), false);
  assert.equal(isTerminalSubmissionStatus('SUBMITTED'), false);
  assert.equal(isTerminalSubmissionStatus('UNDER_REVIEW'), false);
});


test('should allow only valid submission status transitions', () => {
  assert.equal(canTransitionSubmissionStatus('DRAFT', 'SUBMITTED'), true);
  assert.equal(canTransitionSubmissionStatus('DRAFT', 'WITHDRAWN'), true);

  assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'UNDER_REVIEW'), true);
  assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'APPROVED'), false);
  assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'REJECTED'), false);
  assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'WITHDRAWN'), true);

  assert.equal(canTransitionSubmissionStatus('UNDER_REVIEW', 'APPROVED'), true);
  assert.equal(canTransitionSubmissionStatus('UNDER_REVIEW', 'REJECTED'), true);
  assert.equal(canTransitionSubmissionStatus('UNDER_REVIEW', 'WITHDRAWN'), true);
});

test('should reject invalid submission status transitions', () => {
  assert.equal(canTransitionSubmissionStatus('DRAFT', 'APPROVED'), false);
  assert.equal(canTransitionSubmissionStatus('DRAFT', 'REJECTED'), false);
  assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'DRAFT'), false);
  assert.equal(canTransitionSubmissionStatus('UNDER_REVIEW', 'SUBMITTED'), false);
  assert.equal(canTransitionSubmissionStatus('APPROVED', 'DRAFT'), false);
  assert.equal(canTransitionSubmissionStatus('REJECTED', 'SUBMITTED'), false);
  assert.equal(canTransitionSubmissionStatus('WITHDRAWN', 'DRAFT'), false);
});

test('should identify terminal statuses as submission decisions', () => {
  assert.deepEqual(SUBMISSION_DECISION_TYPES, [
    'APPROVED',
    'REJECTED',
    'WITHDRAWN',
  ]);

  assert.equal(getSubmissionDecisionType('APPROVED'), 'APPROVED');
  assert.equal(getSubmissionDecisionType('REJECTED'), 'REJECTED');
  assert.equal(getSubmissionDecisionType('WITHDRAWN'), 'WITHDRAWN');
});

test('should return null for non-terminal submission decisions', () => {
  assert.equal(getSubmissionDecisionType('DRAFT'), null);
  assert.equal(getSubmissionDecisionType('SUBMITTED'), null);
  assert.equal(getSubmissionDecisionType('UNDER_REVIEW'), null);
});