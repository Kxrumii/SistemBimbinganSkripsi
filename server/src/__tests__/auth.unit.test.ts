import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Request, Response } from 'express';
import type { AppEnv } from '../config/env.js';
import { createAuthMiddlewares, requireRole } from '../middlewares/auth.js';
import { AppError } from '../utils/appError.js';
import {
  cookieOptions, deriveCsrfToken, signSessionToken, verifySessionToken,
} from '../utils/auth.js';
import { thesisScope } from '../utils/scope.js';

const config: AppEnv = {
  nodeEnv: 'test', apiHost: '127.0.0.1', apiPort: 3000,
  clientOrigin: 'http://localhost:5173', databaseUrl: 'postgresql://x', uploadDir: '/tmp',
  jwtSecret: 'a'.repeat(32), sessionTtlMs: 3_600_000,
};
const { originCheck, csrfProtect } = createAuthMiddlewares(config);

const fakeReq = (method: string, headers: Record<string, string> = {}, extra: object = {}) =>
  ({ method, get: (k: string) => headers[k.toLowerCase()], ...extra }) as unknown as Request;
const res = {} as Response;
const noop = () => {};
const statusOf = (code: number) => (e: unknown) => e instanceof AppError && e.statusCode === code;

describe('requireRole', () => {
  it('role salah -> 403', () => {
    const req = fakeReq('GET', {}, { auth: { user: { role: 'MAHASISWA' } } });
    assert.throws(() => requireRole('ADMIN')(req, res, noop), statusOf(403));
  });
  it('tanpa auth -> 401', () => {
    assert.throws(() => requireRole('ADMIN')(fakeReq('GET'), res, noop), statusOf(401));
  });
  it('role sesuai -> lanjut', () => {
    let called = false;
    const req = fakeReq('GET', {}, { auth: { user: { role: 'ADMIN' } } });
    requireRole('ADMIN')(req, res, () => { called = true; });
    assert.equal(called, true);
  });
});

describe('originCheck', () => {
  it('POST origin asing -> 403', () => {
    assert.throws(() => originCheck(fakeReq('POST', { origin: 'http://evil.com' }), res, noop), statusOf(403));
  });
  it('POST tanpa Origin/Referer -> 403', () => {
    assert.throws(() => originCheck(fakeReq('POST'), res, noop), statusOf(403));
  });
  it('POST Origin sah dan Referer sah -> lanjut', () => {
    let n = 0;
    originCheck(fakeReq('POST', { origin: config.clientOrigin }), res, () => { n++; });
    originCheck(fakeReq('POST', { referer: `${config.clientOrigin}/login` }), res, () => { n++; });
    assert.equal(n, 2);
  });
  it('GET tidak diperiksa', () => {
    let called = false;
    originCheck(fakeReq('GET'), res, () => { called = true; });
    assert.equal(called, true);
  });
});

describe('csrfProtect', () => {
  it('token tidak ada atau salah -> 403', () => {
    const auth = { csrfToken: 'benar' };
    assert.throws(() => csrfProtect(fakeReq('POST', {}, { auth }), res, noop), statusOf(403));
    assert.throws(
      () => csrfProtect(fakeReq('POST', { 'x-csrf-token': 'salah' }, { auth }), res, noop),
      statusOf(403),
    );
  });
  it('token benar -> lanjut', () => {
    let called = false;
    const req = fakeReq('POST', { 'x-csrf-token': 'abc' }, { auth: { csrfToken: 'abc' } });
    csrfProtect(req, res, () => { called = true; });
    assert.equal(called, true);
  });
});

describe('token dan cookie', () => {
  it('JWT round-trip dan menolak token yang dimodifikasi', () => {
    const token = signSessionToken(config, 'user-1', 'tok-1');
    assert.deepEqual(verifySessionToken(config, token), { sub: 'user-1', jti: 'tok-1' });
    assert.throws(() => verifySessionToken(config, `${token}x`));
  });
  it('token CSRF deterministik per sesi dan berbeda antar sesi', () => {
    assert.equal(deriveCsrfToken(config, 'a'), deriveCsrfToken(config, 'a'));
    assert.notEqual(deriveCsrfToken(config, 'a'), deriveCsrfToken(config, 'b'));
  });
  it('cookie development: HttpOnly, Lax, tanpa Secure', () => {
    assert.deepEqual(
      { h: cookieOptions(config).httpOnly, s: cookieOptions(config).sameSite, x: cookieOptions(config).secure },
      { h: true, s: 'lax', x: false },
    );
  });
  it('cookie production: Secure aktif', () => {
    const o = cookieOptions({ ...config, nodeEnv: 'production' });
    assert.deepEqual({ h: o.httpOnly, s: o.sameSite, x: o.secure }, { h: true, s: 'lax', x: true });
  });
});

describe('thesisScope', () => {
  it('MAHASISWA dibatasi studentId', () => {
    assert.deepEqual(thesisScope({ id: 'u1', role: 'MAHASISWA' }), { studentId: 'u1' });
  });
  it('DOSEN hanya assignment aktif', () => {
    assert.deepEqual(thesisScope({ id: 'd1', role: 'DOSEN' }), {
      supervisorAssignments: { some: { supervisorId: 'd1', endedAt: null } },
    });
  });
});