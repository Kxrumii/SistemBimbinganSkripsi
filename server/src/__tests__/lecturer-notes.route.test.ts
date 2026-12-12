import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

import { createErrorHandler } from '../middlewares/errorHandler.js';
import {
  createLecturerNotesRouter,
} from '../modules/lecturer-notes/lecturer-notes.route.js';
import type {
  LecturerNotesActor,
  LecturerNotesService,
} from '../modules/lecturer-notes/lecturer-notes.service.js';

const thesisId = '10000000-0000-4000-8000-000000000001';
const noteId = '20000000-0000-4000-8000-000000000001';

const student: LecturerNotesActor = {
  id: 'student-1',
  role: 'MAHASISWA',
};

const lecturer: LecturerNotesActor = {
  id: 'lecturer-1',
  role: 'DOSEN',
};

async function startTestServer(
  actor: LecturerNotesActor | null,
  service: LecturerNotesService,
) {
  const app = express();
  app.use(express.json());

  app.use(
    createLecturerNotesRouter({
      service,
      authenticate: (req, _res, next) => {
        if (actor) {
          req.auth = {
            user: {
              id: actor.id,
              name: 'Test User',
              email: 'test@example.com',
              role: actor.role,
              identityNumber: null,
            },
            sessionId: 'test-session',
            csrfToken: 'test-csrf',
          };
        }

        next();
      },
      originCheck: (_req, _res, next) => next(),
      csrfProtect: (_req, _res, next) => next(),
      getActor: () => actor,
    }),
  );

  app.use(createErrorHandler('test'));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const address = server.address();

  if (!address || typeof address === 'string') {
    throw new Error('Alamat server pengujian tidak tersedia');
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      }),
  };
}

test('GET catatan meneruskan thesisId dan filter tanggal ke service', async () => {
  let received:
    | {
        actor: LecturerNotesActor;
        thesisId: string;
        input: Record<string, unknown>;
      }
    | undefined;

  const service = {
    list: async (
      actor: LecturerNotesActor,
      receivedThesisId: string,
      input: Record<string, unknown>,
    ) => {
      received = {
        actor,
        thesisId: receivedThesisId,
        input,
      };

      return {
        data: [],
        meta: {
          page: 1,
          pageSize: 20,
          totalItems: 0,
          totalPages: 1,
        },
      };
    },
  } as unknown as LecturerNotesService;

  const server = await startTestServer(student, service);

  try {
    const response = await fetch(
      `${server.url}/theses/${thesisId}/notes?from=2026-12-01T00:00:00.000Z&to=2026-12-09T00:00:00.000Z`,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: unknown[];
      meta: { page: number; pageSize: number };
    };

    assert.equal(body.success, true);
    assert.deepEqual(body.data, []);
    assert.equal(body.meta.page, 1);
    assert.equal(body.meta.pageSize, 20);

    assert.deepEqual(received?.actor, student);
    assert.equal(received?.thesisId, thesisId);
    assert.deepEqual(received?.input.createdAt, {
      gte: new Date('2026-12-01T00:00:00.000Z'),
      lte: new Date('2026-12-09T00:00:00.000Z'),
    });

    // Tanggal saja pada `to` mencakup satu hari penuh.
    await fetch(`${server.url}/theses/${thesisId}/notes?to=2026-12-09`);
    assert.deepEqual(received?.input.createdAt, { lt: new Date('2026-12-10T00:00:00.000Z') });

    const reversed = await fetch(`${server.url}/theses/${thesisId}/notes?from=2026-12-10&to=2026-12-01`);
    assert.equal(reversed.status, 400);
    const reversedBody = await reversed.json() as { error: { code: string; details: Array<{ field: string }> } };
    assert.equal(reversedBody.error.code, 'VALIDATION_ERROR');
    assert.equal(reversedBody.error.details[0]?.field, 'to');
  } finally {
    await server.close();
  }
});

test('GET catatan menolak actor yang tidak tersedia', async () => {
  const service = {} as LecturerNotesService;
  const server = await startTestServer(null, service);

  try {
    const response = await fetch(
      `${server.url}/theses/${thesisId}/notes`,
    );

    assert.equal(response.status, 401);
  } finally {
    await server.close();
  }
});

test('POST catatan meneruskan isi dan relasi ke service', async () => {
  let received:
    | {
        actor: LecturerNotesActor;
        thesisId: string;
        input: unknown;
      }
    | undefined;

  const service = {
    create: async (
      actor: LecturerNotesActor,
      receivedThesisId: string,
      input: unknown,
    ) => {
      received = {
        actor,
        thesisId: receivedThesisId,
        input,
      };

      return {
        id: noteId,
        thesisId: receivedThesisId,
        authorId: actor.id,
        content: 'Perbaiki bagian metodologi',
        revisionId: null,
        scheduleId: null,
        correctsNoteId: null,
        createdAt: new Date('2026-12-09T08:00:00.000Z'),
        author: { name: 'Test User' },
      };
    },
  } as unknown as LecturerNotesService;

  const server = await startTestServer(lecturer, service);

  try {
    const response = await fetch(
      `${server.url}/theses/${thesisId}/notes`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: 'Perbaiki bagian metodologi',
        }),
      },
    );

    assert.equal(response.status, 201);

    const body = await response.json() as {
      success: boolean;
      data: { id: string; content: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.id, noteId);
    assert.equal(body.data.content, 'Perbaiki bagian metodologi');

    assert.deepEqual(received, {
      actor: lecturer,
      thesisId,
      input: {
        content: 'Perbaiki bagian metodologi',
      },
    });
  } finally {
    await server.close();
  }
});

test('POST catatan menolak mahasiswa melalui pemeriksaan role', async () => {
  const service = {
    create: async () => {
      throw new Error('Service tidak boleh dipanggil');
    },
  } as unknown as LecturerNotesService;

  const server = await startTestServer(student, service);

  try {
    const response = await fetch(
      `${server.url}/theses/${thesisId}/notes`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: 'Catatan dari mahasiswa',
        }),
      },
    );

    assert.equal(response.status, 403);
  } finally {
    await server.close();
  }
});

test('POST catatan menolak isi kosong dan isi lebih dari 5000 karakter', async () => {
  const service = {
    create: async () => {
      throw new Error('Service tidak boleh dipanggil');
    },
  } as unknown as LecturerNotesService;

  const server = await startTestServer(lecturer, service);

  try {
    for (const content of ['', '   ', 'a'.repeat(5001)]) {
      const response = await fetch(
        `${server.url}/theses/${thesisId}/notes`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ content }),
        },
      );

      assert.equal(response.status, 400);
      const body = await response.json() as {
        success: boolean;
        error: { code: string };
      };

      assert.equal(body.success, false);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    }
  } finally {
    await server.close();
  }
});

test('POST catatan menolak thesisId yang bukan UUID', async () => {
  const service = {
    create: async () => {
      throw new Error('Service tidak boleh dipanggil');
    },
  } as unknown as LecturerNotesService;

  const server = await startTestServer(lecturer, service);

  try {
    const response = await fetch(
      `${server.url}/theses/bukan-uuid/notes`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: 'Catatan bimbingan',
        }),
      },
    );

    assert.equal(response.status, 400);
  } finally {
    await server.close();
  }
});
