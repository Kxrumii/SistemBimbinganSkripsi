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

async function startTestServer(
  options: Parameters<typeof createGuidanceRouter>[0],
) {
  const app = express();

    app.use(express.json());
    app.use(createGuidanceRouter(options));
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

test('router memetakan proposedTime dari kontrak API ke proposedAt service', async () => {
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
      `${server.url}/schedules/schedule-1/reschedule`,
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
    assert.equal(body.data.id, 'schedule-1');
    assert.equal(body.data.status, 'RESCHEDULE_PROPOSED');

    assert.deepEqual(received, {
      actor: student,
      scheduleId: 'schedule-1',
      input: {
        proposedAt: '2026-12-10T09:00:00.000Z',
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
      return [];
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
      return [];
    },
  } as unknown as GuidanceService;

  const server = await startTestServer({
    service,
    authenticate: (_req, _res, next) => next(),
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/theses/thesis-1/schedules?status=PENDING`,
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
        thesisId: 'thesis-1',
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
        id: 'schedule-2',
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
      `${server.url}/theses/thesis-2/schedules`,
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
    assert.equal(body.data.id, 'schedule-2');
    assert.equal(body.data.thesisId, 'thesis-2');
    assert.equal(body.data.status, 'PENDING');

    assert.deepEqual(received, {
      actor: student,
      thesisId: 'thesis-2',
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
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/schedule-3/decision`,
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
      actor: student,
      scheduleId: 'schedule-3',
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
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/schedule-4/decision`,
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
      actor: student,
      scheduleId: 'schedule-4',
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
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/schedule-5/decision`,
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
    assert.equal(body.error.code, 'INVALID_GUIDANCE_INPUT');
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
    assert.equal(body.error.code, 'INVALID_GUIDANCE_INPUT');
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
      `${server.url}/schedules/schedule-6/reschedule-response`,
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
      scheduleId: 'schedule-6',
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
      `${server.url}/schedules/schedule-7/reschedule-response`,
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
      scheduleId: 'schedule-7',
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
      `${server.url}/schedules/schedule-8/cancel`,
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
      scheduleId: 'schedule-8',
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
    getActor: () => student,
  });

  try {
    const response = await fetch(
      `${server.url}/schedules/schedule-9/complete`,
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
      actor: student,
      scheduleId: 'schedule-9',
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
      `${server.url}/schedules/schedule-10`,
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
    assert.equal(body.data.id, 'schedule-10');
    assert.equal(body.data.status, 'CONFIRMED');
    assert.equal(body.data.events.length, 2);

    assert.deepEqual(received, {
      actor: student,
      scheduleId: 'schedule-10',
    });
  } finally {
    await server.close();
  }
});
