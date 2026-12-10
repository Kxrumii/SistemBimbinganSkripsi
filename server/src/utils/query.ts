import { z } from 'zod';
import { AppError, type AppErrorDetail } from './appError.js';

/**
 * Parser query string daftar dengan allowlist (api-contract §1, ADR-009).
 * Hanya parameter umum + filter yang dideklarasikan endpoint yang diterima;
 * parameter asing atau nilai tidak valid membalas 400 VALIDATION_ERROR.
 */

const COMMON_PARAMS = new Set(['page', 'pageSize', 'q', 'sort']);
const MAX_Q_LENGTH = 100;
const MAX_FILTER_LENGTH = 100;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const POSITIVE_INT = /^[1-9]\d*$/;
const UUID = z.uuid();
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export interface ListQuerySpec {
  /** Filter enum: nama parameter -> nilai yang diizinkan (mis. `stage`, `status`, `role`). */
  readonly enums?: Readonly<Record<string, readonly string[]>>;
  /** Filter tanggal ISO-8601 (mis. `from`, `to`); nilai kosong dianggap tidak dikirim. */
  readonly dates?: readonly string[];
  /** Filter teks bebas (mis. `supervisorId`), maksimum 100 karakter. */
  readonly text?: readonly string[];
  /** Filter ID (mis. `supervisorId`) yang wajib berformat UUID. */
  readonly uuids?: readonly string[];
  /** Allowlist nilai `sort` endpoint ini; tanpa daftar ini `sort` ditolak. */
  readonly sorts?: readonly string[];
}

export interface ListQuery {
  /** Halaman aktif (≥ 1, default 1). */
  page: number;
  /** Baris per halaman (1–100, default 20). */
  pageSize: number;
  /** Offset untuk Prisma `skip`. */
  skip: number;
  /** Batas baris untuk Prisma `take`. */
  take: number;
  /** Teks pencarian (dipangkas, maksimum 100 karakter). */
  q?: string;
  /** Nilai sort yang lolos allowlist endpoint. */
  sort?: string;
  /** Filter enum/teks tervalidasi; hanya berisi parameter yang benar-benar dikirim. */
  filters: Record<string, string>;
  /** Filter tanggal tervalidasi; hanya berisi parameter yang benar-benar dikirim. */
  dates: Record<string, Date>;
}

export interface ListMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

/**
 * Melempar 400 VALIDATION_ERROR dengan daftar field bermasalah.
 * `message` tetap menyebut setiap field (format lama, dipakai klien untuk pesan),
 * `details` memberi pesan per penyebab sesuai api-contract §1.
 */
function invalid(details: AppErrorDetail[]): never {
  const fields = [...new Set(details.map((detail) => detail.field))];
  throw new AppError(
    400,
    'VALIDATION_ERROR',
    `Input tidak valid: ${fields.join(', ')}`,
    [...new Map(details.map((detail) => [detail.field, detail])).values()],
  );
}

/**
 * Membaca satu parameter sebagai string.
 * Mengembalikan `undefined` bila tidak dikirim atau kosong (dianggap tidak dikirim),
 * atau menandai field tidak valid bila nilainya bukan string tunggal (mis. param berulang).
 */
function readString(query: Record<string, unknown>, key: string, invalidDetails: AppErrorDetail[]): string | undefined {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    invalidDetails.push({ field: key, message: 'Harus berupa nilai tunggal' });
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * Menolak seluruh query parameter pada endpoint yang tidak menerimanya
 * (mis. `GET /dashboard/summary` yang hanya membaca sesi — api-contract §4).
 * Setiap parameter yang dikirim memicu 400 VALIDATION_ERROR berdetails per field.
 */
export function rejectQueryParams(raw: unknown): void {
  const query = (raw ?? {}) as Record<string, unknown>;
  const details: AppErrorDetail[] = [];
  for (const key of Object.keys(query)) {
    if (query[key] === undefined) continue;
    details.push({ field: key, message: 'Endpoint ini tidak menerima query parameter' });
  }
  if (details.length > 0) invalid(details);
}

export function parseListQuery(raw: unknown, spec: ListQuerySpec = {}): ListQuery {
  const query = (raw ?? {}) as Record<string, unknown>;
  const enums = spec.enums ?? {};
  const dateFilters = spec.dates ?? [];
  const textFilters = spec.text ?? [];
  const uuidFilters = spec.uuids ?? [];
  const sorts = spec.sorts ?? [];
  const allowed = new Set([...COMMON_PARAMS, ...Object.keys(enums), ...dateFilters, ...textFilters, ...uuidFilters]);
  const invalidDetails: AppErrorDetail[] = [];

  for (const key of Object.keys(query)) {
    if (query[key] === undefined) continue;
    if (!allowed.has(key)) invalidDetails.push({ field: key, message: 'Tidak dikenal oleh endpoint ini' });
  }

  let page = 1;
  const pageRaw = readString(query, 'page', invalidDetails);
  if (pageRaw !== undefined) {
    const value = Number(pageRaw);
    if (!POSITIVE_INT.test(pageRaw) || !Number.isSafeInteger(value)) {
      invalidDetails.push({ field: 'page', message: 'Harus bilangan bulat positif' });
    } else page = value;
  }

  let pageSize = DEFAULT_PAGE_SIZE;
  const pageSizeRaw = readString(query, 'pageSize', invalidDetails);
  if (pageSizeRaw !== undefined) {
    const value = Number(pageSizeRaw);
    if (!POSITIVE_INT.test(pageSizeRaw) || value > MAX_PAGE_SIZE || !Number.isSafeInteger(value)) {
      invalidDetails.push({ field: 'pageSize', message: 'Harus bilangan bulat antara 1 dan 100' });
    } else pageSize = value;
  }

  const q = readString(query, 'q', invalidDetails);
  if (q !== undefined && q.length > MAX_Q_LENGTH) {
    invalidDetails.push({ field: 'q', message: 'Maksimal 100 karakter' });
  }

  let sort: string | undefined;
  const sortRaw = readString(query, 'sort', invalidDetails);
  if (sortRaw !== undefined) {
    if (!sorts.includes(sortRaw)) invalidDetails.push({ field: 'sort', message: 'Tidak diizinkan endpoint ini' });
    else sort = sortRaw;
  }

  const filters: Record<string, string> = {};
  for (const [name, values] of Object.entries(enums)) {
    const value = readString(query, name, invalidDetails);
    if (value === undefined) continue;
    if (!values.includes(value)) invalidDetails.push({ field: name, message: 'Nilai tidak valid' });
    else filters[name] = value;
  }

  for (const name of textFilters) {
    const value = readString(query, name, invalidDetails);
    if (value === undefined) continue;
    if (value.length > MAX_FILTER_LENGTH) {
      invalidDetails.push({ field: name, message: 'Maksimal 100 karakter' });
    } else filters[name] = value;
  }

  for (const name of uuidFilters) {
    const value = readString(query, name, invalidDetails);
    if (value === undefined) continue;
    if (!UUID.safeParse(value).success) invalidDetails.push({ field: name, message: 'Harus berupa UUID' });
    else filters[name] = value;
  }

  const dates: Record<string, Date> = {};
  for (const name of dateFilters) {
    const value = readString(query, name, invalidDetails);
    if (value === undefined) continue;
    if (!ISO_DATE.test(value) || Number.isNaN(Date.parse(value))) {
      invalidDetails.push({ field: name, message: 'Harus tanggal/waktu ISO-8601' });
    } else dates[name] = new Date(value);
  }

  if (invalidDetails.length > 0) invalid(invalidDetails);

  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize, q, sort, filters, dates };
}

/** Meta pagination sesuai kontrak response daftar (api-contract §1). */
export function listMeta(query: Pick<ListQuery, 'page' | 'pageSize'>, totalItems: number): ListMeta {
  return {
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
  };
}

/** Rentang waktu siap pakai untuk filter Prisma (`gte`, `lt`/`lte`). */
export interface DateRange {
  gte?: Date;
  lt?: Date;
  lte?: Date;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Mengubah `from`/`to` hasil `parseListQuery` menjadi rentang waktu. `to` berupa
 * tanggal saja (`YYYY-MM-DD`) dihitung inklusif satu hari penuh (UTC); waktu
 * lengkap ISO-8601 dipakai apa adanya. `from` setelah `to` dibalas 400.
 */
export function dateRangeFilter(raw: unknown, query: Pick<ListQuery, 'dates'>): DateRange | undefined {
  const { from, to } = query.dates;
  if (!from && !to) return undefined;

  if (from && to && from > to) invalid([{ field: 'to', message: 'Tidak boleh lebih awal dari from' }]);

  const rawTo = (raw as Record<string, unknown>)['to'];
  const toIsDateOnly = typeof rawTo === 'string' && DATE_ONLY.test(rawTo.trim());

  return {
    ...(from ? { gte: from } : {}),
    ...(to ? (toIsDateOnly ? { lt: new Date(to.getTime() + ONE_DAY_MS) } : { lte: to }) : {}),
  };
}
