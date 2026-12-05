import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Request, Response } from 'express';
import request from 'supertest';
import { createApp } from '../app.js';
import type { AppEnv } from '../config/env.js';
import { z } from 'zod';
import { createAuthMiddlewares, requireRole } from '../middlewares/auth.js';
import { createErrorHandler } from '../middlewares/errorHandler.js';
import { AppError } from '../utils/appError.js';
import {
  cookieOptions, deriveCsrfToken, signSessionToken, verifySessionToken,
} from '../utils/auth.js';
import { thesisScope } from '../utils/scope.js';
import { parseInput } from '../utils/validate.js';

const config: AppEnv = {
  nodeEnv: 'test', apiHost: '127.0.0.1', apiPort: 3000,
  clientOrigin: 'http://localhost:5173', databaseUrl: 'postgresql://x', uploadDir: '/tmp',
  jwtSecret: 'a'.repeat(32), sessionTtlMs: 3_600_000, trustProxy: 1,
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
describe('kode error sesuai api-contract', () => {
  const codeOf = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      return e instanceof AppError ? e.code : 'BUKAN_APP_ERROR';
    }
    return 'TIDAK_DILEMPAR';
  };
  it('Origin tidak sah dan token CSRF hilang/salah memakai CSRF_INVALID', () => {
    assert.equal(codeOf(() => originCheck(fakeReq('POST', { origin: 'http://evil.test' }), res, noop)), 'CSRF_INVALID');
    assert.equal(codeOf(() => csrfProtect(fakeReq('POST', {}, { auth: { csrfToken: 'x' } }), res, noop)), 'CSRF_INVALID');
    assert.equal(
      codeOf(() => csrfProtect(fakeReq('POST', { 'x-csrf-token': 'y' }, { auth: { csrfToken: 'x' } }), res, noop)),
      'CSRF_INVALID',
    );
  });
});

describe('VALIDATION_ERROR details', () => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  it('parseInput mengisi details per field', () => {
    try {
      parseInput(schema, { email: 'bukan-email' });
      assert.fail('seharusnya melempar');
    } catch (e) {
      assert.ok(e instanceof AppError);
      assert.equal(e.statusCode, 400);
      assert.equal(e.code, 'VALIDATION_ERROR');
      assert.deepEqual(e.details?.map((d) => d.field).sort(), ['email', 'password']);
    }
  });
  it('errorHandler menyertakan details hanya bila ada', () => {
    const handler = createErrorHandler('test');
    const capture = () => {
      const out: { status?: number; body?: { error: Record<string, unknown> } } = {};
      const r = {
        status(code: number) { out.status = code; return this; },
        json(body: { error: Record<string, unknown> }) { out.body = body; return this; },
      } as unknown as Response;
      return { out, r };
    };
    const a = capture();
    handler(new AppError(400, 'VALIDATION_ERROR', 'x', [{ field: 'email', message: 'm' }]), fakeReq('POST'), a.r, noop);
    assert.deepEqual(a.out.body?.error.details, [{ field: 'email', message: 'm' }]);
    const b = capture();
    handler(new AppError(403, 'FORBIDDEN', 'x'), fakeReq('GET'), b.r, noop);
    assert.equal(b.out.status, 403);
    assert.equal('details' in (b.out.body?.error ?? {}), false);
  });
});

describe('rate limit login', () => {
  // Rantai production (lihat docs/deployment.md §5.1); IP dokumentasi RFC 5737.
  const attempt = (app: ReturnType<typeof createApp>, clientIp: string) =>
    request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', `${clientIp}, 127.0.0.1, 172.18.0.1`)
      .send({});

  it('percobaan ke-21 dalam 15 menit dari klien yang sama -> 429, klien lain tidak terdampak', async () => {
    // Limiter dilewati saat nodeEnv test, jadi uji memakai development.
    const app = createApp({ ...config, nodeEnv: 'development', trustProxy: ['loopback', 'uniquelocal'] });

    for (let i = 1; i <= 20; i++) {
      // Tanpa Origin -> 403 dari originCheck, tetapi tetap dihitung limiter yang berjalan lebih dulu.
      assert.equal((await attempt(app, '203.0.113.7')).status, 403, `percobaan ke-${i}`);
    }
    const blocked = await attempt(app, '203.0.113.7');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'TOO_MANY_REQUESTS');
    assert.ok(blocked.headers['ratelimit-policy'] ?? blocked.headers['ratelimit'], 'header RateLimit standar');

    assert.equal((await attempt(app, '198.51.100.9')).status, 403, 'klien lain belum kena limit');
  });
});
