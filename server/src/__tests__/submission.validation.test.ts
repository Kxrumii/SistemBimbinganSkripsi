import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateCreateSubmission } from '../modules/submission/submission.validation.js';

describe('validateCreateSubmission', () => {
  it('accepts a valid title and abstract', () => {
    const result = validateCreateSubmission({
      title: 'Sistem Informasi Akademik',
      abstract: 'Penelitian ini membahas sistem informasi.',
    });

    assert.equal(result.success, true);
    assert.deepEqual(result.data, {
      title: 'Sistem Informasi Akademik',
      abstract: 'Penelitian ini membahas sistem informasi.',
    });
    assert.deepEqual(result.errors, {});
  });

  it('rejects an empty title', () => {
    const result = validateCreateSubmission({ title: '' });

    assert.equal(result.success, false);
    assert.ok(result.errors.title);
  });

  it('rejects a title containing only whitespace', () => {
    const result = validateCreateSubmission({ title: '   ' });

    assert.equal(result.success, false);
    assert.ok(result.errors.title);
  });

  it('rejects a title shorter than 10 characters', () => {
    const result = validateCreateSubmission({ title: 'Skripsi' });

    assert.equal(result.success, false);
    assert.ok(result.errors.title);
  });

  it('accepts a title with exactly 10 characters', () => {
    const result = validateCreateSubmission({ title: 'Judul12345' });

    assert.equal(result.success, true);
  });

  it('accepts a title with exactly 255 characters', () => {
    const result = validateCreateSubmission({
      title: 'A'.repeat(255),
    });

    assert.equal(result.success, true);
  });

  it('rejects a title longer than 255 characters', () => {
    const result = validateCreateSubmission({
      title: 'A'.repeat(256),
    });

    assert.equal(result.success, false);
    assert.ok(result.errors.title);
  });

  it('allows an omitted abstract and normalizes it to null', () => {
    const result = validateCreateSubmission({
      title: 'Sistem Informasi Akademik',
    });

    assert.equal(result.success, true);
    assert.equal(result.data?.abstract, null);
  });

  it('normalizes a whitespace-only abstract to null', () => {
    const result = validateCreateSubmission({
      title: 'Sistem Informasi Akademik',
      abstract: '   ',
    });

    assert.equal(result.success, true);
    assert.equal(result.data?.abstract, null);
  });

  it('accepts an abstract with exactly 5000 characters', () => {
    const result = validateCreateSubmission({
      title: 'Sistem Informasi Akademik',
      abstract: 'A'.repeat(5000),
    });

    assert.equal(result.success, true);
  });

  it('rejects an abstract longer than 5000 characters', () => {
    const result = validateCreateSubmission({
      title: 'Sistem Informasi Akademik',
      abstract: 'A'.repeat(5001),
    });

    assert.equal(result.success, false);
    assert.ok(result.errors.abstract);
  });

  it('trims whitespace around the title and abstract', () => {
    const result = validateCreateSubmission({
      title: '  Sistem Informasi Akademik  ',
      abstract: '  Penelitian sistem informasi.  ',
    });

    assert.equal(result.success, true);
    assert.deepEqual(result.data, {
      title: 'Sistem Informasi Akademik',
      abstract: 'Penelitian sistem informasi.',
    });
  });
});