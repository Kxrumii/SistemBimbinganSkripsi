import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

import { createErrorHandler } from '../middlewares/errorHandler.js';
import {
  createGuidanceRouter,
} from '../modules/guidance/guidance.route.js';
import type {
  GuidanceActor,
  GuidanceService,
} from '../modules/guidance/guidance.service.js';

const student: GuidanceActor = {
  id: 'student-1',
  role: 'MAHASISWA',
};

const lecturer: GuidanceActor = {
  id: 'lecturer-1',
  role: 'DOSEN',
};

type TestRouterOptions = Omit<
  Parameters<typeof createGuidanceRouter>[0],
  'originCheck' | 'csrfProtect'
> &
  Partial<
    Pick<
      Parameters<typeof createGuidanceRouter>[0],
      'originCheck' | 'csrfProtect'
    >
  >;

async function startTestServer(options: TestRouterOptions) {
  const app = express();

  app.use(express.json());

  app.use(
    createGuidanceRouter({
      ...options,

      authenticate: (req, res, next) => {
        const actor = options.getActor(req);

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

        options.authenticate(req, res, next);
      },

      originCheck:
        options.originCheck ?? ((_req, _res, next) => next()),

      csrfProtect:
        options.csrfProtect ?? ((_req, _res, next) => next()),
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

test('router meneruskan body reschedule kontrak API ke service', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
        input: unknown;
      }
    | undefined;

  const service = {
    proposeReschedule: async (
      actor: GuidanceActor,
      scheduleId: string,
      input: unknown,
    ) => {
      received = { actor, scheduleId, input };

      return {
        id: scheduleId,
        status: 'RESCHEDULE_PROPOSED',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000001/reschedule`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          proposedTime: '2026-12-10T09:00:00.000Z',
          reason: 'Ada perubahan jadwal kuliah',
        }),
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      message: string;
      data: {
        id: string;
        status: string;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.id, '00000000-0000-4000-8000-000000000001');
    assert.equal(body.data.status, 'RESCHEDULE_PROPOSED');

    assert.deepEqual(received, {
      actor: student,
      scheduleId: '00000000-0000-4000-8000-000000000001',
      input: {
        proposedTime: '2026-12-10T09:00:00.000Z',
        reason: 'Ada perubahan jadwal kuliah',
      },
    });
  } finally {
    await server.close();
  }
});

test('router menolak request jika actor tidak tersedia', async () => {
  const service = {} as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => null,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules`,
    );

    assert.equal(response.status, 401);
  } finally {
    await server.close();
  }
});


test('router meneruskan filter daftar jadwal ke service', async () => {
  let received:
    | {
        actor: GuidanceActor;
        filters: Record<string, unknown>;
      }
    | undefined;

  const service = {
    list: async (
      actor: GuidanceActor,
      filters: Record<string, unknown>,
    ) => {
      received = { actor, filters };
      return { data: [], meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules?status=CONFIRMED&from=2026-12-05T00:00:00.000Z&to=2026-12-10T00:00:00.000Z&q=Bab%201`,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: unknown[];
    };

    assert.equal(body.success, true);
    assert.deepEqual(body.data, []);

    assert.deepEqual(received, {
      actor: student,
      filters: {
        page: 1,
        pageSize: 20,
        skip: 0,
        take: 20,
status: 'CONFIRMED',
        from: new Date('2026-12-05T00:00:00.000Z'),
        to: new Date('2026-12-10T00:00:00.000Z'),
        q: 'Bab 1',
      },
    });
  } finally {
    await server.close();
  }
});

test('router meneruskan pagination daftar jadwal ke service dan response', async () => {
  let received:
    | {
        actor: GuidanceActor;
        filters: Record<string, unknown>;
      }
    | undefined;

  const service = {
    list: async (
      actor: GuidanceActor,
      filters: Record<string, unknown>,
    ) => {
      received = { actor, filters };

      return {
        data: [],
        meta: {
          page: 2,
          pageSize: 2,
          totalItems: 5,
          totalPages: 3,
        },
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules?page=2&pageSize=2&q=Bab`,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: unknown[];
      meta: {
        page: number;
        pageSize: number;
        totalItems: number;
        totalPages: number;
      };
    };

    assert.equal(body.success, true);
    assert.deepEqual(body.data, []);
    assert.deepEqual(body.meta, {
      page: 2,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
    });

    assert.deepEqual(received, {
      actor: student,
      filters: {
        page: 2,
        pageSize: 2,
        skip: 2,
        take: 2,
        status: undefined,
        from: undefined,
        to: undefined,
        q: 'Bab',
      },
    });
  } finally {
    await server.close();
  }
});
test('router meneruskan thesisId dan filter jadwal berdasarkan skripsi', async () => {
  let received:
    | {
        actor: GuidanceActor;
        filters: Record<string, unknown>;
      }
    | undefined;

  const service = {
    list: async (
      actor: GuidanceActor,
      filters: Record<string, unknown>,
    ) => {
      received = { actor, filters };
      return { data: [], meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/theses/10000000-0000-4000-8000-000000000001/schedules?status=PENDING`,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: unknown[];
    };

    assert.equal(body.success, true);
    assert.deepEqual(body.data, []);

    assert.deepEqual(received, {
      actor: student,
      filters: {
        page: 1,
        pageSize: 20,
        skip: 0,
        take: 20,
thesisId: '10000000-0000-4000-8000-000000000001',
        status: 'PENDING',
        from: undefined,
        to: undefined,
        q: undefined,
      },
    });
  } finally {
    await server.close();
  }
});


test('router meneruskan pengajuan jadwal dan mengembalikan status 201', async () => {
  let received:
    | {
        actor: GuidanceActor;
        thesisId: string;
        input: unknown;
      }
    | undefined;

  const service = {
    request: async (
      actor: GuidanceActor,
      thesisId: string,
      input: unknown,
    ) => {
      received = { actor, thesisId, input };

      return {
        id: '00000000-0000-4000-8000-000000000002',
        thesisId,
        topic: 'Bimbingan Bab 2',
        status: 'PENDING',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/theses/10000000-0000-4000-8000-000000000002/schedules`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          scheduledAt: '2026-12-10T09:00:00.000Z',
          topic: 'Bimbingan Bab 2',
          locationOrLink: 'Ruang dosen',
        }),
      },
    );

    assert.equal(response.status, 201);

    const body = await response.json() as {
      success: boolean;
      data: {
        id: string;
        thesisId: string;
        status: string;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.id, '00000000-0000-4000-8000-000000000002');
    assert.equal(body.data.thesisId, '10000000-0000-4000-8000-000000000002');
    assert.equal(body.data.status, 'PENDING');

    assert.deepEqual(received, {
      actor: student,
      thesisId: '10000000-0000-4000-8000-000000000002',
      input: {
        scheduledAt: '2026-12-10T09:00:00.000Z',
        topic: 'Bimbingan Bab 2',
        locationOrLink: 'Ruang dosen',
      },
    });
  } finally {
    await server.close();
  }
});


test('router meneruskan action CONFIRM ke service confirm', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
      }
    | undefined;

  const service = {
    confirm: async (
      actor: GuidanceActor,
      scheduleId: string,
    ) => {
      received = { actor, scheduleId };

      return {
        id: scheduleId,
        status: 'CONFIRMED',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => lecturer,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000003/decision`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'CONFIRM' }),
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: { status: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'CONFIRMED');

    assert.deepEqual(received, {
      actor: lecturer,
      scheduleId: '00000000-0000-4000-8000-000000000003',
    });
  } finally {
    await server.close();
  }
});

test('router meneruskan action REJECT beserta reason ke service reject', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
        reason: string | undefined;
      }
    | undefined;

  const service = {
    reject: async (
      actor: GuidanceActor,
      scheduleId: string,
      reason?: string,
    ) => {
      received = { actor, scheduleId, reason };

      return {
        id: scheduleId,
        status: 'REJECTED',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => lecturer,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000004/decision`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'REJECT',
          reason: 'Waktu dosen tidak tersedia',
        }),
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: { status: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'REJECTED');

    assert.deepEqual(received, {
      actor: lecturer,
      scheduleId: '00000000-0000-4000-8000-000000000004',
      reason: 'Waktu dosen tidak tersedia',
    });
  } finally {
    await server.close();
  }
});


test('router menolak action keputusan yang tidak valid', async () => {
  const service = {
    confirm: async () => {
      throw new Error('Service tidak boleh dipanggil');
    },
    reject: async () => {
      throw new Error('Service tidak boleh dipanggil');
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => lecturer,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000005/decision`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'DELETE' }),
      },
    );

    assert.equal(response.status, 400);

    const body = await response.json() as {
      success: boolean;
      error: { code: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  } finally {
    await server.close();
  }
});

test('router menolak filter status yang tidak valid', async () => {
  const service = {
    list: async () => [],
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules?status=UNKNOWN`,
    );

    assert.equal(response.status, 400);

    const body = await response.json() as {
      success: boolean;
      error: { code: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  } finally {
    await server.close();
  }
});


test('router memetakan action ACCEPT menjadi ACCEPTED', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
        decision: string;
      }
    | undefined;

  const service = {
    resolveReschedule: async (
      actor: GuidanceActor,
      scheduleId: string,
      decision: 'ACCEPTED' | 'REJECTED',
    ) => {
      received = { actor, scheduleId, decision };

      return {
        id: scheduleId,
        status: 'CONFIRMED',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000006/reschedule-response`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'ACCEPT' }),
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: { status: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'CONFIRMED');

    assert.deepEqual(received, {
      actor: student,
      scheduleId: '00000000-0000-4000-8000-000000000006',
      decision: 'ACCEPTED',
    });
  } finally {
    await server.close();
  }
});

test('router memetakan action DECLINE menjadi REJECTED', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
        decision: string;
      }
    | undefined;

  const service = {
    resolveReschedule: async (
      actor: GuidanceActor,
      scheduleId: string,
      decision: 'ACCEPTED' | 'REJECTED',
    ) => {
      received = { actor, scheduleId, decision };

      return {
        id: scheduleId,
        status: 'PENDING',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000007/reschedule-response`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'DECLINE' }),
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: { status: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'PENDING');

    assert.deepEqual(received, {
      actor: student,
      scheduleId: '00000000-0000-4000-8000-000000000007',
      decision: 'REJECTED',
    });
  } finally {
    await server.close();
  }
});


test('router meneruskan alasan pembatalan ke service cancel', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
        reason: string;
      }
    | undefined;

  const service = {
    cancel: async (
      actor: GuidanceActor,
      scheduleId: string,
      reason: string,
    ) => {
      received = { actor, scheduleId, reason };

      return {
        id: scheduleId,
        status: 'CANCELLED',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000008/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: 'Mahasiswa berhalangan hadir',
        }),
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: { status: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'CANCELLED');

    assert.deepEqual(received, {
      actor: student,
      scheduleId: '00000000-0000-4000-8000-000000000008',
      reason: 'Mahasiswa berhalangan hadir',
    });
  } finally {
    await server.close();
  }
});


test('router meneruskan penyelesaian bimbingan ke service complete', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
      }
    | undefined;

  const service = {
    complete: async (
      actor: GuidanceActor,
      scheduleId: string,
    ) => {
      received = { actor, scheduleId };

      return {
        id: scheduleId,
        status: 'COMPLETED',
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => lecturer,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000009/complete`,
      {
        method: 'POST',
      },
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: { status: string };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.status, 'COMPLETED');

    assert.deepEqual(received, {
      actor: lecturer,
      scheduleId: '00000000-0000-4000-8000-000000000009',
    });
  } finally {
    await server.close();
  }
});


test('router meneruskan permintaan detail jadwal ke service', async () => {
  let received:
    | {
        actor: GuidanceActor;
        scheduleId: string;
      }
    | undefined;

  const service = {
    getDetail: async (
      actor: GuidanceActor,
      scheduleId: string,
    ) => {
      received = { actor, scheduleId };

      return {
        id: scheduleId,
        topic: 'Bimbingan Bab 1',
        status: 'CONFIRMED',
        events: [
          {
            type: 'CREATED',
          },
          {
            type: 'CONFIRMED',
          },
        ],
      };
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/00000000-0000-4000-8000-000000000010`,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      success: boolean;
      data: {
        id: string;
        status: string;
        events: Array<{ type: string }>;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.data.id, '00000000-0000-4000-8000-000000000010');
    assert.equal(body.data.status, 'CONFIRMED');
    assert.equal(body.data.events.length, 2);

    assert.deepEqual(received, {
      actor: student,
      scheduleId: '00000000-0000-4000-8000-000000000010',
    });
  } finally {
    await server.close();
  }
});





test('router menolak pagination dan query yang tidak valid', async () => {
  const service = {
    list: async () => {
      throw new Error('Service tidak boleh dipanggil');
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const invalidQueries = [
      'pageSize=101',
      `q=${'a'.repeat(101)}`,
      'foo=bar',
      'page=0',
      'pageSize=2&pageSize=3',
    ];

    for (const query of invalidQueries) {
      const response = await fetch(
        `${server.url}/schedules?${query}`,
      );

      assert.equal(response.status, 400, query);

      const body = await response.json() as {
        success: boolean;
        error: { code: string };
      };

      assert.equal(body.success, false, query);
      assert.equal(body.error.code, 'VALIDATION_ERROR', query);
    }
  } finally {
    await server.close();
  }
});
