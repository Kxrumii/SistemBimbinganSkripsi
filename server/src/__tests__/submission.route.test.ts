import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

import { createErrorHandler } from '../middlewares/errorHandler.js';
import { createSubmissionRouter } from '../modules/submission/submission.route.js';

type Actor = {
  id: string;
  role: 'ADMIN' | 'DOSEN' | 'MAHASISWA';
};

type Call = {
  name: string;
  args: unknown[];
};

const result = {
  id: 'submission-1',
  title: 'Sistem Informasi Akademik',
  status: 'DRAFT',
};

async function startTestServer(actor: Actor | null) {
  const calls: Call[] = [];

  const record = (name: string) =>
    async (...args: unknown[]) => {
      calls.push({ name, args });
      return result;
    };

  const service = {
    createSubmission: record('createSubmission'),
    getAdminSubmission: record('getAdminSubmission'),
    getStudentSubmission: record('getStudentSubmission'),
    listAdminSubmissions: record('listAdminSubmissions'),
    listStudentSubmissions: record('listStudentSubmissions'),
    reviewSubmission: record('reviewSubmission'),
    startReviewSubmission: record('startReviewSubmission'),
    submitSubmission: record('submitSubmission'),
    updateSubmission: record('updateSubmission'),
    withdrawSubmission: record('withdrawSubmission'),
  } as unknown as Parameters<typeof createSubmissionRouter>[0]['service'];

  const app = express();

  app.use(express.json());

  app.use(
    createSubmissionRouter({
      originCheck: (_req, _res, next) => next(),
      authenticate: (_req, _res, next) => next(),
      csrfProtect: (_req, _res, next) => next(),
      getActor: () => actor,
      service,
    }),
  );

  app.use(createErrorHandler('test'));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const address = server.address();

  if (!address || typeof address === 'string') {
    throw new Error('Alamat server pengujian tidak tersedia');
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    calls,

    async request(
      method: string,
      path: string,
      body?: unknown,
    ) {
      return fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        ...(body !== undefined
          ? { body: JSON.stringify(body) }
          : {}),
      });
    },

    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    },
  };
}

test('menolak request jika actor tidak tersedia', async (t) => {
  const ctx = await startTestServer(null);
  t.after(() => ctx.close());

  const response = await ctx.request('GET', '/');

  assert.equal(response.status, 401);

  const body = await response.json() as {
    success: boolean;
    error: { code: string };
  };

  assert.equal(body.success, false);
  assert.equal(body.error.code, 'UNAUTHENTICATED');
  assert.equal(ctx.calls.length, 0);
});

test('mahasiswa dapat melihat daftar pengajuan miliknya', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'GET',
    '/?q=skripsi&status=DRAFT&page=2&pageSize=10',
  );

  assert.equal(response.status, 200);

  const body = await response.json() as {
    success: boolean;
    data: unknown;
  };

  assert.equal(body.success, true);
  assert.deepEqual(ctx.calls[0], {
    name: 'listStudentSubmissions',
    args: [
      'student-1',
      {
        status: 'DRAFT',
        search: 'skripsi',
        from: undefined,
        to: undefined,
        page: 2,
        pageSize: 10,
      },
    ],
  });
});

test('admin dapat melihat seluruh daftar pengajuan', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request('GET', '/?q=akademik');

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'listAdminSubmissions');
  assert.equal(ctx.calls[0]?.args[0], 'admin-1');
});

test('dosen tidak dapat mengakses daftar pengajuan', async (t) => {
  const ctx = await startTestServer({
    id: 'lecturer-1',
    role: 'DOSEN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request('GET', '/');

  assert.equal(response.status, 403);
  assert.equal(ctx.calls.length, 0);
});

test('mahasiswa dapat membuat pengajuan judul', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request('POST', '/', {
    title: 'Sistem Informasi Akademik',
    abstract: 'Deskripsi penelitian',
  });

  assert.equal(response.status, 201);
  assert.equal(ctx.calls[0]?.name, 'createSubmission');
  assert.deepEqual(ctx.calls[0]?.args, [
    'student-1',
    {
      title: 'Sistem Informasi Akademik',
      abstract: 'Deskripsi penelitian',
    },
  ]);
});

test('admin tidak dapat membuat pengajuan mahasiswa', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request('POST', '/', {
    title: 'Sistem Informasi Akademik',
  });

  assert.equal(response.status, 403);
  assert.equal(ctx.calls.length, 0);
});

test('mahasiswa melihat detail pengajuannya sendiri', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'GET',
    '/submission-1',
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'getStudentSubmission');
  assert.deepEqual(ctx.calls[0]?.args, [
    'student-1',
    'submission-1',
  ]);
});

test('admin melihat detail pengajuan melalui service admin', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'GET',
    '/submission-1',
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'getAdminSubmission');
});

test('mahasiswa dapat memperbarui pengajuan', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'PATCH',
    '/submission-1',
    {
      title: 'Judul Penelitian Terbaru',
    },
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'updateSubmission');
  assert.deepEqual(ctx.calls[0]?.args, [
    'student-1',
    'submission-1',
    { title: 'Judul Penelitian Terbaru' },
  ]);
});

test('mahasiswa dapat mengajukan submission', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'POST',
    '/submission-1/submit',
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'submitSubmission');
});

test('mahasiswa dapat menarik pengajuan dengan catatan', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'POST',
    '/submission-1/withdraw',
    { note: 'Ingin memperbaiki topik penelitian' },
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'withdrawSubmission');
  assert.deepEqual(ctx.calls[0]?.args, [
    'student-1',
    'submission-1',
    { note: 'Ingin memperbaiki topik penelitian' },
  ]);
});

test('mahasiswa tidak dapat memulai review', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'POST',
    '/submission-1/start-review',
  );

  assert.equal(response.status, 403);
  assert.equal(ctx.calls.length, 0);
});

test('admin dapat memulai review', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'POST',
    '/submission-1/start-review',
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'startReviewSubmission');
});

test('admin dapat memberikan keputusan review', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'PATCH',
    '/submission-1/review',
    {
      decision: 'APPROVED',
    },
  );

  assert.equal(response.status, 200);
  assert.equal(ctx.calls[0]?.name, 'reviewSubmission');
  assert.deepEqual(ctx.calls[0]?.args, [
    'admin-1',
    'submission-1',
    { decision: 'APPROVED' },
  ]);
});

test('mahasiswa tidak dapat memberikan keputusan review', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'PATCH',
    '/submission-1/review',
    {
      decision: 'APPROVED',
    },
  );

  assert.equal(response.status, 403);
  assert.equal(ctx.calls.length, 0);
});

test('menolak filter status yang tidak dikenal', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'GET',
    '/?status=UNKNOWN',
  );

  assert.equal(response.status, 400);

  const body = await response.json() as {
    success: boolean;
    error: { code: string };
  };

  assert.equal(body.success, false);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.equal(ctx.calls.length, 0);
});

test('menolak parameter page yang bukan bilangan bulat', async (t) => {
  const ctx = await startTestServer({
    id: 'admin-1',
    role: 'ADMIN',
  });
  t.after(() => ctx.close());

  const response = await ctx.request(
    'GET',
    '/?page=abc',
  );

  assert.equal(response.status, 400);
  assert.equal(ctx.calls.length, 0);
});

test('menolak body request yang bukan object', async (t) => {
  const ctx = await startTestServer({
    id: 'student-1',
    role: 'MAHASISWA',
  });
  t.after(() => ctx.close());


  const invalidResponse = await ctx.request(
    'POST',
    '/',
    ['bukan', 'object'],
  );

  assert.equal(invalidResponse.status, 400);
  assert.equal(ctx.calls.length, 0);
});
