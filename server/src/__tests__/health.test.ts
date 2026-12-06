import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import request from 'supertest';
import { createApp } from '../app.js';
import { loadEnv, type AppEnv } from '../config/env.js';
import { createErrorHandler, redactSensitiveMessage } from '../middlewares/errorHandler.js';

const TEST_CONFIG: AppEnv = {
  nodeEnv: 'test',
  apiHost: '127.0.0.1',
  apiPort: 3000,
  clientOrigin: 'http://localhost:5173',
  databaseUrl: 'postgresql://test_user:test_pass@localhost:5432/sbs_test?schema=public',
  uploadDir: './storage/revisions',
  jwtSecret: 'test-only-secret-minimal-32-characters-long',
  sessionTtlMs: 3_600_000,
  trustProxy: 1,
};

describe('loadEnv validation', () => {
  it('parses valid environment configuration with default API_HOST 127.0.0.1', () => {
    const config = loadEnv({
      JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
      NODE_ENV: 'production',
      API_PORT: '4000',
      CLIENT_ORIGIN: 'https://sbs.example.test',
      DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
      UPLOAD_DIR: '/app/storage/revisions',
    });

    assert.equal(config.nodeEnv, 'production');
    assert.equal(config.apiHost, '127.0.0.1');
    assert.equal(config.apiPort, 4000);
    assert.equal(config.clientOrigin, 'https://sbs.example.test');
    assert.equal(config.uploadDir, '/app/storage/revisions');
  });

  it('accepts explicit API_HOST for container binding and rejects invalid API_HOST', () => {
    const containerConfig = loadEnv({
      JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
      API_HOST: '0.0.0.0',
      DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
      UPLOAD_DIR: '/app/storage/revisions',
    });
    assert.equal(containerConfig.apiHost, '0.0.0.0');
    // Default harus sama dengan alamat Vite (bind 127.0.0.1) agar Origin check lolos
    assert.equal(containerConfig.clientOrigin, 'http://127.0.0.1:5173');

    assert.throws(
      () =>
        loadEnv({
          JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
          API_HOST: 'http://127.0.0.1',
          DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
          UPLOAD_DIR: '/app/storage/revisions',
        }),
      /API_HOST must be a valid bind IP or hostname/,
    );
  });

  it('rejects missing DATABASE_URL without leaking secrets', () => {
    assert.throws(
      () =>
        loadEnv({
          JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
          NODE_ENV: 'development',
          API_PORT: '3000',
          CLIENT_ORIGIN: 'http://localhost:5173',
          UPLOAD_DIR: './storage/revisions',
        }),
      /DATABASE_URL is required/,
    );
  });

  it('rejects wildcard CLIENT_ORIGIN and invalid API_PORT', () => {
    assert.throws(
      () =>
        loadEnv({
          JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
          API_PORT: '99999',
          CLIENT_ORIGIN: '*',
          DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
          UPLOAD_DIR: './storage/revisions',
        }),
      /API_PORT.*CLIENT_ORIGIN/,
    );
  });

  it('requires JWT_SECRET of at least 32 characters without echoing it', () => {
    const base = { DATABASE_URL: 'postgresql://u:p@db:5432/sbs', UPLOAD_DIR: './storage/revisions' };
    assert.throws(() => loadEnv(base), /JWT_SECRET must be at least 32 characters/);
    assert.throws(
      () => loadEnv({ ...base, JWT_SECRET: 'pendek-rahasia' }),
      (err: unknown) =>
        err instanceof Error &&
        /JWT_SECRET must be at least 32 characters/.test(err.message) &&
        !err.message.includes('pendek-rahasia'),
    );
  });

  it('defaults SESSION_TTL_MS to 8 hours and rejects values below 60000', () => {
    const base = {
      DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
      UPLOAD_DIR: './storage/revisions',
      JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
    };
    assert.equal(loadEnv(base).sessionTtlMs, 28_800_000);
    assert.throws(() => loadEnv({ ...base, SESSION_TTL_MS: '1000' }), /SESSION_TTL_MS must be an integer/);
  });

  it('parses TRUST_PROXY as hop count or subnet list and rejects trust-all values', () => {
    const base = {
      DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
      UPLOAD_DIR: './storage/revisions',
      JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
    };
    assert.equal(loadEnv(base).trustProxy, 1);
    assert.equal(loadEnv({ ...base, TRUST_PROXY: '3' }).trustProxy, 3);
    assert.equal(loadEnv({ ...base, TRUST_PROXY: '0' }).trustProxy, 0);
    assert.deepEqual(loadEnv({ ...base, TRUST_PROXY: 'loopback, uniquelocal' }).trustProxy, [
      'loopback',
      'uniquelocal',
    ]);
    assert.deepEqual(loadEnv({ ...base, TRUST_PROXY: '127.0.0.1,10.0.0.0/8,fd00::/8' }).trustProxy, [
      '127.0.0.1',
      '10.0.0.0/8',
      'fd00::/8',
    ]);

    // Entri kosong di akhir diabaikan.
    assert.deepEqual(loadEnv({ ...base, TRUST_PROXY: 'loopback,' }).trustProxy, ['loopback']);

    for (const invalid of ['true', '*', '', ',', 'anything', '11', '10.0.0.0/33', '10.0.0.0/8/1']) {
      assert.throws(() => loadEnv({ ...base, TRUST_PROXY: invalid }), /TRUST_PROXY must be/, invalid);
    }
  });

  it('applies TRUST_PROXY to the Express app', () => {
    const app = createApp({ ...TEST_CONFIG, trustProxy: ['loopback', 'uniquelocal'] });
    assert.deepEqual(app.get('trust proxy'), ['loopback', 'uniquelocal']);
  });
});

describe('Client IP behind the production proxy chain', () => {
  // Rantai production: Cloudflare -> cloudflared (loopback) -> Nginx host -> container web -> api.
  // Header yang tiba di api: "<klien>, <cloudflared>, <gateway Docker>", socket dari container web.
  const chain = '203.0.113.7, 127.0.0.1, 172.18.0.1';

  async function clientIpFor(trustProxyEnv: string, forwardedFor: string): Promise<string> {
    const { trustProxy } = loadEnv({
      DATABASE_URL: 'postgresql://u:p@db:5432/sbs',
      UPLOAD_DIR: './storage/revisions',
      JWT_SECRET: 'test-only-secret-minimal-32-characters-long',
      TRUST_PROXY: trustProxyEnv,
    });
    const probe = express();
    probe.set('trust proxy', trustProxy);
    probe.get('/ip', (req, res) => {
      res.json({ ip: req.ip });
    });
    const res = await request(probe).get('/ip').set('X-Forwarded-For', forwardedFor);
    return (res.body as { ip: string }).ip;
  }

  it('default hop count 1 collapses every visitor into the Docker gateway', async () => {
    assert.equal(await clientIpFor('1', chain), '172.18.0.1');
  });

  it('loopback,uniquelocal resolves the real client IP', async () => {
    assert.equal(await clientIpFor('loopback,uniquelocal', chain), '203.0.113.7');
  });

  it('hop count 3 resolves the real client IP', async () => {
    assert.equal(await clientIpFor('3', chain), '203.0.113.7');
  });

  it('ignores a spoofed X-Forwarded-For prefix sent by the client', async () => {
    const spoofed = `198.51.100.9, ${chain}`;
    assert.equal(await clientIpFor('loopback,uniquelocal', spoofed), '203.0.113.7');
    assert.equal(await clientIpFor('3', spoofed), '203.0.113.7');
  });
});

describe('Express API foundation', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;

  before(async () => {
    const app = createApp(TEST_CONFIG);
    await new Promise<void>((resolve) => {
      const server = app.listen(0, TEST_CONFIG.apiHost, () => {
        const address = server.address() as AddressInfo;
        assert.equal(address.address, '127.0.0.1');
        baseUrl = `http://${address.address}:${address.port}`;
        closeServer = () =>
          new Promise<void>((done, fail) => {
            server.close((err) => (err ? fail(err) : done()));
          });
        resolve();
      });
    });
  });

  after(async () => {
    if (closeServer) {
      await closeServer();
    }
  });

  it('GET /api/v1/health returns safe 200 payload', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      message: string;
      data: { status: string; service: string; timestamp: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
    assert.equal(body.data.service, 'sbs-api');
    assert.ok(!Number.isNaN(Date.parse(body.data.timestamp)));

    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('test_pass'), false);
    assert.equal(serialized.includes('storage/revisions'), false);
    assert.equal(serialized.includes('postgresql://'), false);
  });

  it('returns 404 JSON on unknown API route', async () => {
    const res = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
  });

  it('maps client body errors to 400 VALIDATION_ERROR without logging them as server errors', async () => {
    const cases: Array<[string, Record<string, string>, string, string]> = [
      ['malformed JSON', {}, '{"broken": ', 'Format JSON pada body request tidak valid'],
      ['body over 1 MB', {}, JSON.stringify({ a: 'x'.repeat(1_100_000) }), 'Ukuran body request melebihi batas'],
      ['unsupported Content-Encoding', { 'Content-Encoding': 'x-unknown' }, '{}', 'Content-Encoding body request tidak didukung'],
    ];
    const logs: unknown[][] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };
    try {
      for (const [label, headers, payload, message] of cases) {
        const res = await fetch(`${baseUrl}/api/v1/health`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: payload,
        });
        assert.equal(res.status, 400, label);
        const body = (await res.json()) as {
          success: boolean;
          error: { code: string; message: string; details?: Array<{ field: string; message: string }> };
        };
        assert.equal(body.success, false, label);
        assert.equal(body.error.code, 'VALIDATION_ERROR', label);
        assert.deepEqual(body.error.details, [{ field: 'body', message }], label);
      }
    } finally {
      console.error = origError;
    }
    assert.equal(logs.length, 0, 'kesalahan klien tidak dicatat sebagai error server');
  });
});

describe('Error logging safeguards', () => {
  it('redacts connection strings, bearer tokens, and secrets', () => {
    const raw =
      'Failed connecting postgresql://u:SuperSecret99@db:5432/sbs with Bearer tok123 and password=my_pw';
    const safe = redactSensitiveMessage(raw);
    assert.equal(safe.includes('SuperSecret99'), false);
    assert.equal(safe.includes('tok123'), false);
    assert.equal(safe.includes('my_pw'), false);
    assert.ok(safe.includes('[REDACTED]'));
  });

  it('keeps production 500 responses and logs free of raw error messages or secrets', () => {
    const logs: unknown[][] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };

    try {
      let capturedStatus = 0;
      let capturedBody: unknown = null;
      const fakeRes = {
        status(code: number) {
          capturedStatus = code;
          return this;
        },
        json(payload: unknown) {
          capturedBody = payload;
        },
      };
      const fakeReq = { method: 'GET', path: '/api/v1/health' };
      const handler = createErrorHandler('production');
      handler(
        new Error('Connect failed: postgresql://sbs_user:SuperSecret99@db:5432/sbs'),
        fakeReq as never,
        fakeRes as never,
        (() => {}) as never,
      );

      assert.equal(capturedStatus, 500);
      assert.deepEqual(capturedBody, {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Terjadi kesalahan internal pada server',
        },
      });
      const serializedLogs = JSON.stringify(logs);
      assert.equal(serializedLogs.includes('SuperSecret99'), false);
      assert.equal(serializedLogs.includes('Connect failed'), false);
      assert.equal(serializedLogs.includes('postgresql://'), false);
    } finally {
      console.error = origError;
    }
  });

  it('redacts sensitive details in development error logs', () => {
    const logs: unknown[][] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };

    try {
      const fakeRes = {
        status() {
          return this;
        },
        json() {},
      };
      const fakeReq = { method: 'POST', path: '/api/v1/test' };
      const handler = createErrorHandler('development');
      handler(
        new Error('Database error at postgresql://sbs_user:SuperSecret99@db:5432/sbs'),
        fakeReq as never,
        fakeRes as never,
        (() => {}) as never,
      );

      const serializedLogs = JSON.stringify(logs);
      assert.equal(serializedLogs.includes('SuperSecret99'), false);
      assert.ok(serializedLogs.includes('[REDACTED]'));
    } finally {
      console.error = origError;
    }
  });
});
