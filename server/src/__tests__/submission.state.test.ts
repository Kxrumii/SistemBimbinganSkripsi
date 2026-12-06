import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TitleSubmissionStatus } from '../generated/prisma/enums.js';
import {
  canTransitionSubmissionStatus,
  isActiveSubmissionStatus,
} from '../modules/submission/submission.state.js';

const ALL = Object.values(TitleSubmissionStatus);

describe('state machine TitleSubmission (CLR-005, CLR-012)', () => {
  it('menganggap DRAFT, SUBMITTED, dan UNDER_REVIEW sebagai status aktif', () => {
    const active = ALL.filter(isActiveSubmissionStatus);
    assert.deepEqual(active.sort(), ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW']);
  });

  it('hanya mengizinkan transisi yang tercatat', () => {
    const allowed = ALL.flatMap((from) =>
      ALL.filter((to) => canTransitionSubmissionStatus(from, to)).map((to) => `${from}->${to}`),
    );
    assert.deepEqual(allowed.sort(), [
      'DRAFT->SUBMITTED',
      'DRAFT->WITHDRAWN',
      'SUBMITTED->UNDER_REVIEW',
      'SUBMITTED->WITHDRAWN',
      'UNDER_REVIEW->APPROVED',
      'UNDER_REVIEW->REJECTED',
      'UNDER_REVIEW->WITHDRAWN',
    ]);
  });

  it('menolak keputusan langsung dari SUBMITTED (CLR-012)', () => {
    assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'APPROVED'), false);
    assert.equal(canTransitionSubmissionStatus('SUBMITTED', 'REJECTED'), false);
  });

  it('memperlakukan APPROVED, REJECTED, dan WITHDRAWN sebagai terminal', () => {
    for (const terminal of ['APPROVED', 'REJECTED', 'WITHDRAWN'] as const) {
      assert.equal(ALL.some((to) => canTransitionSubmissionStatus(terminal, to)), false);
    }
  });
});
