import { AppError } from './appError.js';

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
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export interface ListQuerySpec {
  /** Filter enum: nama parameter -> nilai yang diizinkan (mis. `stage`, `status`, `role`). */
  readonly enums?: Readonly<Record<string, readonly string[]>>;
  /** Filter tanggal ISO-8601 (mis. `from`, `to`); nilai kosong dianggap tidak dikirim. */
  readonly dates?: readonly string[];
  /** Filter teks bebas (mis. `supervisorId`), maksimum 100 karakter. */
  readonly text?: readonly string[];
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

function invalid(fields: string[]): never {
  throw new AppError(400, 'VALIDATION_ERROR', `Input tidak valid: ${[...new Set(fields)].join(', ')}`);
}

/**
 * Membaca satu parameter sebagai string.
 * Mengembalikan `undefined` bila tidak dikirim atau kosong (dianggap tidak dikirim),
 * atau menandai field tidak valid bila nilainya bukan string tunggal (mis. param berulang).
 */
function readString(query: Record<string, unknown>, key: string, invalidFields: string[]): string | undefined {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    invalidFields.push(key);
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

export function parseListQuery(raw: unknown, spec: ListQuerySpec = {}): ListQuery {
  const query = (raw ?? {}) as Record<string, unknown>;
  const enums = spec.enums ?? {};
  const dateFilters = spec.dates ?? [];
  const textFilters = spec.text ?? [];
  const sorts = spec.sorts ?? [];
  const allowed = new Set([...COMMON_PARAMS, ...Object.keys(enums), ...dateFilters, ...textFilters]);
  const invalidFields: string[] = [];

  for (const key of Object.keys(query)) {
    if (query[key] === undefined) continue;
    if (!allowed.has(key)) invalidFields.push(key);
  }

  let page = 1;
  const pageRaw = readString(query, 'page', invalidFields);
  if (pageRaw !== undefined) {
    const value = Number(pageRaw);
    if (!POSITIVE_INT.test(pageRaw) || !Number.isSafeInteger(value)) invalidFields.push('page');
    else page = value;
  }

  let pageSize = DEFAULT_PAGE_SIZE;
  const pageSizeRaw = readString(query, 'pageSize', invalidFields);
  if (pageSizeRaw !== undefined) {
    const value = Number(pageSizeRaw);
    if (!POSITIVE_INT.test(pageSizeRaw) || value > MAX_PAGE_SIZE || !Number.isSafeInteger(value)) {
      invalidFields.push('pageSize');
    } else pageSize = value;
  }

  const q = readString(query, 'q', invalidFields);
  if (q !== undefined && q.length > MAX_Q_LENGTH) invalidFields.push('q');

  let sort: string | undefined;
  const sortRaw = readString(query, 'sort', invalidFields);
  if (sortRaw !== undefined) {
    if (!sorts.includes(sortRaw)) invalidFields.push('sort');
    else sort = sortRaw;
  }

  const filters: Record<string, string> = {};
  for (const [name, values] of Object.entries(enums)) {
    const value = readString(query, name, invalidFields);
    if (value === undefined) continue;
    if (!values.includes(value)) invalidFields.push(name);
    else filters[name] = value;
  }

  for (const name of textFilters) {
    const value = readString(query, name, invalidFields);
    if (value === undefined) continue;
    if (value.length > MAX_FILTER_LENGTH) invalidFields.push(name);
    else filters[name] = value;
  }

  const dates: Record<string, Date> = {};
  for (const name of dateFilters) {
    const value = readString(query, name, invalidFields);
    if (value === undefined) continue;
    if (!ISO_DATE.test(value) || Number.isNaN(Date.parse(value))) invalidFields.push(name);
    else dates[name] = new Date(value);
  }

  if (invalidFields.length > 0) invalid(invalidFields);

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
