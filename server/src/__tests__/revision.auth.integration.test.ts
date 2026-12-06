import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import type { AppEnv } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { UserRole } from '../generated/prisma/enums.js';
import { createErrorHandler } from '../middlewares/errorHandler.js';
import { createRevisionRouter } from '../modules/revisions/revision.routes.js';
import {
  COOKIE_NAME,
  deriveCsrfToken,
  signSessionToken,
} from '../utils/auth.js';

const config: AppEnv = {
  nodeEnv: 'test',
  apiHost: '127.0.0.1',
  apiPort: 3000,
  clientOrigin: 'http://localhost:5173',
  databaseUrl: 'postgresql://test:test@localhost:5432/test',
  uploadDir: '/tmp/sbs-test-uploads',
  jwtSecret: 'test-only-secret-minimal-32-characters-long',
  sessionTtlMs: 3_600_000,
  trustProxy: 1,
};

const USER_ID = 'user-test-1';
const TOKEN_ID = 'session-token-test-1';
const THESIS_ID = '00000000-0000-4000-8000-000000000001';

function createTestApp(role: UserRole = 'MAHASISWA') {
  const token = signSessionToken(config, USER_ID, TOKEN_ID);
  const csrfToken = deriveCsrfToken(config, TOKEN_ID);
  let thesisQuery: unknown;

  const fakePrisma = {
    authSession: {
      findUnique: async () => ({
        id: 'session-test-1',
        tokenId: TOKEN_ID,
        userId: USER_ID,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        user: {
          id: USER_ID,
          name: 'Pengguna Test',
          email: 'test@example.com',
          role,
          status: 'ACTIVE',
        },
      }),
    },
    thesis: {
      findMany: async (args: unknown) => {
        thesisQuery = args;
        return [
          {
            id: THESIS_ID,
            title: 'Skripsi Pengguna Test',
            status: 'ACTIVE',
          },
        ];
      },
    },
  } as unknown as PrismaClient;

  const app = express();
  app.use(cookieParser());
  app.use(createRevisionRouter(fakePrisma, config.uploadDir, config));
  app.use(createErrorHandler('test'));

  return {
    app,
    token,
    csrfToken,
    getThesisQuery: () => thesisQuery,
  };
}

describe('Revision route authentication integration', () => {
  it('menolak GET tanpa sesi meskipun header identitas palsu dikirim', async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .get(`/theses/${THESIS_ID}/revisions`)
      .set('x-user-id', USER_ID)
      .set('x-user-role', 'ADMIN');

    assert.equal(response.status, 401);

    const body = response.body as {
      success: boolean;
      error: { code: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'UNAUTHENTICATED');
  });

  it('menolak Origin asing sebelum autentikasi dan multipart', async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .post(`/theses/${THESIS_ID}/revisions`)
      .set('Origin', 'http://evil.example')
      .set('Content-Type', 'multipart/form-data')
      .send('invalid multipart body');

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'CSRF_INVALID');
  });

  it('menolak role DOSEN sebelum middleware multipart dijalankan', async () => {
    const { app, token, csrfToken } = createTestApp('DOSEN');

    const response = await request(app)
      .post(`/theses/${THESIS_ID}/revisions`)
      .set('Origin', config.clientOrigin)
      .set('Cookie', `${COOKIE_NAME}=${token}`)
      .set('x-csrf-token', csrfToken)
      .set('Content-Type', 'application/json')
      .send('{}');

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'FORBIDDEN');
  });

  it('menolak mahasiswa dengan token CSRF yang tidak dikirim', async () => {
    const { app, token } = createTestApp('MAHASISWA');

    const response = await request(app)
      .post(`/theses/${THESIS_ID}/revisions`)
      .set('Origin', config.clientOrigin)
      .set('Cookie', `${COOKIE_NAME}=${token}`)
      .set('Content-Type', 'application/json')
      .send('{}');

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'CSRF_INVALID');
  });

  it('mahasiswa dengan sesi dan CSRF sah dapat mencapai middleware multipart', async () => {
    const { app, token, csrfToken } = createTestApp('MAHASISWA');

    const response = await request(app)
      .post(`/theses/${THESIS_ID}/revisions`)
      .set('Origin', config.clientOrigin)
      .set('Cookie', `${COOKIE_NAME}=${token}`)
      .set('x-csrf-token', csrfToken)
      .set('Content-Type', 'application/json')
      .send('{}');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('mahasiswa dengan sesi valid dapat mengambil daftar skripsinya', async () => {
    const { app, token } = createTestApp('MAHASISWA');

    const response = await request(app)
      .get('/theses/mine')
      .set('Cookie', `${COOKIE_NAME}=${token}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.data, [
      {
        id: THESIS_ID,
        title: 'Skripsi Pengguna Test',
        status: 'ACTIVE',
      },
    ]);
  });

  it('mengambil skripsi berdasarkan ID mahasiswa dari sesi, bukan input browser', async () => {
    const { app, token, getThesisQuery } = createTestApp('MAHASISWA');

    await request(app)
      .get('/theses/mine')
      .query({ studentId: 'user-palsu' })
      .set('Cookie', `${COOKIE_NAME}=${token}`);

    assert.deepEqual(getThesisQuery(), {
      where: {
        studentId: USER_ID,
      },
      select: {
        id: true,
        title: true,
        status: true,
      },
    });
  });

  it('menolak dosen mengakses daftar skripsi mahasiswa', async () => {
    const { app, token } = createTestApp('DOSEN');

    const response = await request(app)
      .get('/theses/mine')
      .set('Cookie', `${COOKIE_NAME}=${token}`);

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'FORBIDDEN');
  });

  it('menolak pengguna tanpa sesi mengakses daftar skripsi mahasiswa', async () => {
    const { app } = createTestApp();

    const response = await request(app).get('/theses/mine');

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'UNAUTHENTICATED');
  });
});