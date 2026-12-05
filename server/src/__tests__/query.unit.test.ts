import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError, type AppErrorDetail } from '../utils/appError.js';
import { listMeta, parseListQuery, rejectQueryParams, type ListQuerySpec } from '../utils/query.js';
import { parseThesisListQuery } from '../modules/monitoring/validation.js';

const spec: ListQuerySpec = {
  enums: {
    stage: ['TITLE_APPROVED', 'GUIDANCE_IN_PROGRESS', 'COMPLETED'],
    status: ['ACTIVE', 'COMPLETED'],
    role: ['ADMIN', 'DOSEN', 'MAHASISWA'],
  },
  dates: ['from', 'to'],
  text: ['supervisorId'],
  sorts: ['newest', 'oldest', 'name'],
};

const statusOf = (code: number) => (e: unknown) =>
  e instanceof AppError && e.statusCode === code && e.code === 'VALIDATION_ERROR';
const messageOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof AppError) return e.message;
    throw e;
  }
  throw new Error('tidak melempar AppError');
};

describe('parseListQuery', () => {
  it('query kosong -> default page 1, pageSize 20, tanpa filter', () => {
    const q = parseListQuery({}, spec);
    assert.equal(q.page, 1);
    assert.equal(q.pageSize, 20);
    assert.equal(q.skip, 0);
    assert.equal(q.take, 20);
    assert.equal(q.q, undefined);
    assert.equal(q.sort, undefined);
    assert.deepEqual(q.filters, {});
    assert.deepEqual(q.dates, {});
  });

  it('page/pageSize valid dihitung jadi skip/take', () => {
    const q = parseListQuery({ page: '3', pageSize: '50' }, spec);
    assert.equal(q.page, 3);
    assert.equal(q.pageSize, 50);
    assert.equal(q.skip, 100);
    assert.equal(q.take, 50);
  });

  it('batas pageSize 1 dan 100 diterima', () => {
    assert.equal(parseListQuery({ pageSize: '1' }, spec).pageSize, 1);
    assert.equal(parseListQuery({ pageSize: '100' }, spec).pageSize, 100);
  });

  it('page tidak valid -> 400 (0, negatif, desimal, teks, tidak aman)', () => {
    for (const bad of ['0', '-1', '1.5', 'abc', '99999999999999999999']) {
      assert.throws(() => parseListQuery({ page: bad }, spec), statusOf(400), `page=${bad}`);
    }
  });

  it('pageSize di luar 1-100 -> 400', () => {
    for (const bad of ['0', '101', '-5']) {
      assert.throws(() => parseListQuery({ pageSize: bad }, spec), statusOf(400), `pageSize=${bad}`);
    }
  });

  it('q dipangkas; kosong dianggap tidak dikirim; > 100 karakter -> 400', () => {
    assert.equal(parseListQuery({ q: '  judul  ' }, spec).q, 'judul');
    assert.equal(parseListQuery({ q: '   ' }, spec).q, undefined);
    assert.throws(() => parseListQuery({ q: 'x'.repeat(101) }, spec), statusOf(400));
  });

  it('parameter di luar allowlist -> 400 dan nama field disebut', () => {
    assert.throws(() => parseListQuery({ password: 'x' }, spec), statusOf(400));
    assert.match(messageOf(() => parseListQuery({ password: 'x' }, spec)), /password/);
  });

  it('sort hanya lolos bila ada di allowlist endpoint', () => {
    assert.equal(parseListQuery({ sort: 'newest' }, spec).sort, 'newest');
    assert.throws(() => parseListQuery({ sort: 'password' }, spec), statusOf(400));
    // endpoint tanpa daftar sort menolak sort apa pun
    assert.throws(() => parseListQuery({ sort: 'newest' }, {}), statusOf(400));
  });

  it('filter enum: nilai sah diterima, salah -> 400', () => {
    const q = parseListQuery({ stage: 'GUIDANCE_IN_PROGRESS', status: 'ACTIVE' }, spec);
    assert.deepEqual(q.filters, { stage: 'GUIDANCE_IN_PROGRESS', status: 'ACTIVE' });
    assert.throws(() => parseListQuery({ stage: 'SELESAI' }, spec), statusOf(400));
    assert.throws(() => parseListQuery({ role: 'superuser' }, spec), statusOf(400));
  });

  it('filter tanggal: ISO-8601 diterima, bukan tanggal -> 400', () => {
    const q = parseListQuery({ from: '2026-01-01', to: '2026-01-31T23:59:59Z' }, spec);
    assert.equal(q.dates.from?.toISOString(), '2026-01-01T00:00:00.000Z');
    assert.equal(q.dates.to?.toISOString(), '2026-01-31T23:59:59.000Z');
    assert.throws(() => parseListQuery({ from: 'kemarin' }, spec), statusOf(400));
    assert.throws(() => parseListQuery({ from: '31/01/2026' }, spec), statusOf(400));
  });

  it('filter teks > 100 karakter -> 400', () => {
    assert.equal(parseListQuery({ supervisorId: 'abc' }, spec).filters.supervisorId, 'abc');
    assert.throws(() => parseListQuery({ supervisorId: 'x'.repeat(101) }, spec), statusOf(400));
  });

  it('param berulang (bukan string tunggal) -> 400', () => {
    assert.throws(() => parseListQuery({ page: ['1', '2'] }, spec), statusOf(400));
  });

  it('beberapa field invalid disebutkan sekaligus dalam satu pesan', () => {
    const message = messageOf(() => parseListQuery({ page: 'x', stage: 'NOPE', unknown: '1' }, spec));
    assert.match(message, /page/);
    assert.match(message, /stage/);
    assert.match(message, /unknown/);
  });

  it('tanpa spec, query berisi filter apapun -> 400 kecuali param umum', () => {
    const q = parseListQuery({ page: '2', pageSize: '10', q: 'skripsi' });
    assert.equal(q.page, 2);
    assert.deepEqual(q.filters, {});
    assert.throws(() => parseListQuery({ stage: 'COMPLETED' }), statusOf(400));
  });
});

describe('VALIDATION_ERROR details', () => {
  const detailsOf = (fn: () => unknown): AppErrorDetail[] => {
    try {
      fn();
    } catch (e) {
      if (e instanceof AppError) return e.details ?? [];
      throw e;
    }
    throw new Error('tidak melempar AppError');
  };
  const messageOfField = (query: Record<string, unknown>, field: string): string | undefined =>
    detailsOf(() => parseListQuery(query, spec)).find((d) => d.field === field)?.message;

  it('setiap field invalid memuat pesan penyebabnya sendiri', () => {
    const details = detailsOf(() => parseListQuery({ page: 'x', stage: 'NOPE', unknown: '1' }, spec));
    assert.deepEqual(
      details.map((d) => [d.field, d.message]),
      [
        ['unknown', 'Tidak dikenal oleh endpoint ini'],
        ['page', 'Harus bilangan bulat positif'],
        ['stage', 'Nilai tidak valid'],
      ],
    );
  });

  it('pesan per jenis validasi', () => {
    assert.equal(messageOfField({ pageSize: '999' }, 'pageSize'), 'Harus bilangan bulat antara 1 dan 100');
    assert.equal(messageOfField({ q: 'x'.repeat(101) }, 'q'), 'Maksimal 100 karakter');
    assert.equal(messageOfField({ sort: 'password' }, 'sort'), 'Tidak diizinkan endpoint ini');
    assert.equal(messageOfField({ from: 'kemarin' }, 'from'), 'Harus tanggal/waktu ISO-8601');
    assert.equal(messageOfField({ supervisorId: 'x'.repeat(101) }, 'supervisorId'), 'Maksimal 100 karakter');
    assert.equal(messageOfField({ stage: 'SELESAI' }, 'stage'), 'Nilai tidak valid');
  });

  it('param berulang -> nilai tunggal, dan field tidak diduplikasi', () => {
    const details = detailsOf(() => parseListQuery({ page: ['1', '2'], stage: 'SELESAI' }, spec));
    assert.equal(details.find((d) => d.field === 'page')?.message, 'Harus berupa nilai tunggal');
    const fields = details.map((d) => d.field);
    assert.deepEqual(fields, [...new Set(fields)]);
  });
});

describe('parseListQuery: filter UUID', () => {
  const uuidSpec: ListQuerySpec = { uuids: ['supervisorId'] };
  const validId = '00000000-0000-4000-8000-000000000201';

  it('UUID valid -> masuk filters', () => {
    const q = parseListQuery({ supervisorId: validId }, uuidSpec);
    assert.deepEqual(q.filters, { supervisorId: validId });
  });

  it('bukan UUID -> 400 VALIDATION_ERROR dengan details field supervisorId', () => {
    assert.throws(
      () => parseListQuery({ supervisorId: 'bukan-uuid' }, uuidSpec),
      (e: unknown) =>
        statusOf(400)(e) &&
        JSON.stringify((e as AppError).details) ===
          JSON.stringify([{ field: 'supervisorId', message: 'Harus berupa UUID' }]),
    );
  });

  it('nilai kosong -> dianggap tidak dikirim', () => {
    assert.deepEqual(parseListQuery({ supervisorId: '  ' }, uuidSpec).filters, {});
  });
});

describe('rejectQueryParams', () => {
  const detailsOf = (fn: () => unknown): AppErrorDetail[] => {
    try {
      fn();
    } catch (e) {
      if (e instanceof AppError) return e.details ?? [];
      throw e;
    }
    throw new Error('tidak melempar AppError');
  };

  it('query kosong -> lolos tanpa error', () => {
    assert.equal(rejectQueryParams({}), undefined);
    assert.equal(rejectQueryParams(undefined), undefined);
  });

  it('setiap param yang dikirim -> 400 dengan details per field', () => {
    const details = detailsOf(() => rejectQueryParams({ foo: '1', page: '1', q: 'a', pageSize: '10' }));
    assert.deepEqual(
      details.map((d) => [d.field, d.message]),
      [
        ['foo', 'Endpoint ini tidak menerima query parameter'],
        ['page', 'Endpoint ini tidak menerima query parameter'],
        ['q', 'Endpoint ini tidak menerima query parameter'],
        ['pageSize', 'Endpoint ini tidak menerima query parameter'],
      ],
    );
  });

  it('param dengan nilai kosong tetap ditolak (paramnya dikirim)', () => {
    const details = detailsOf(() => rejectQueryParams({ foo: '' }));
    assert.deepEqual(details, [{ field: 'foo', message: 'Endpoint ini tidak menerima query parameter' }]);
  });
});

describe('listMeta', () => {
  it('menghitung totalPages dari totalItems', () => {
    assert.deepEqual(listMeta({ page: 1, pageSize: 20 }, 57), {
      page: 1, pageSize: 20, totalItems: 57, totalPages: 3,
    });
    assert.equal(listMeta({ page: 2, pageSize: 20 }, 40).totalPages, 2);
  });

  it('data kosong tetap minimal 1 halaman', () => {
    assert.equal(listMeta({ page: 1, pageSize: 20 }, 0).totalPages, 1);
  });
});

describe('parseThesisListQuery: filter inactive (CLR-009)', () => {
  it('hanya menerima nilai true', () => {
    assert.deepEqual(parseThesisListQuery({ inactive: 'true' }).filters, { inactive: 'true' });
    assert.deepEqual(parseThesisListQuery({}).filters, {});
  });

  it('nilai lain -> 400 VALIDATION_ERROR dengan field inactive', () => {
    for (const value of ['false', 'TRUE', '1', 'yes']) {
      assert.throws(
        () => parseThesisListQuery({ inactive: value }),
        (e: unknown) => statusOf(400)(e) && (e as AppError).details?.[0]?.field === 'inactive',
        value,
      );
    }
  });

  it('tetap bisa digabung dengan filter lain', () => {
    const q = parseThesisListQuery({ inactive: 'true', status: 'ACTIVE', q: 'judul' });
    assert.deepEqual(q.filters, { inactive: 'true', status: 'ACTIVE' });
    assert.equal(q.q, 'judul');
  });
});
