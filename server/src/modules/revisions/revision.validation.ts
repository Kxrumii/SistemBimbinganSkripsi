import path from 'node:path';
import zlib from 'node:zlib';
import { z } from 'zod';
import { AppError } from '../../utils/appError.js';
import { parseListQuery, type ListQuery } from '../../utils/query.js';
import {
  ALLOWED_REVISION_EXTENSIONS,
  ALLOWED_REVISION_MIME_TYPES,
  MAX_REVISION_FILE_SIZE_BYTES,
  type RevisionUploadInputFile,
} from './revision.types.js';

export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOCX_MAIN_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

export interface RevisionListQuery extends ListQuery {
  uploadedAt?: { gte?: Date; lt?: Date; lte?: Date };
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Query riwayat revisi. `from`/`to` menyaring `uploadedAt`. Tanggal saja
 * (`YYYY-MM-DD`) pada `to` dihitung inklusif satu hari penuh (UTC), sama seperti
 * daftar pengajuan judul. Waktu lengkap ISO-8601 dipakai apa adanya.
 */
export function parseRevisionListQuery(raw: unknown): RevisionListQuery {
  const query: RevisionListQuery = parseListQuery(raw, {
    dates: ['from', 'to'],
  });

  const { from, to } = query.dates;
  if (!from && !to) return query;

  if (from && to && from > to) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Parameter from tidak boleh lebih besar dari to',
      [
        {
          field: 'from',
          message: 'Tanggal from tidak boleh lebih besar dari to',
        },
      ],
    );
  }

  const rawTo = (raw as Record<string, unknown>)['to'];
  const toIsDateOnly = typeof rawTo === 'string' && DATE_ONLY.test(rawTo.trim());

  query.uploadedAt = {
    ...(from ? { gte: from } : {}),
    ...(to ? (toIsDateOnly ? { lt: new Date(to.getTime() + ONE_DAY_MS) } : { lte: to }) : {}),
  };
  return query;
}

export const revisionIdParamSchema = z.object({
  id: z.uuid({ error: 'Harus berupa UUID yang valid' }),
});

export function parseSummaryOfChanges(rawSummary: unknown): string | null {
  if (rawSummary === undefined || rawSummary === null || rawSummary === '') {
    return null;
  }
  if (typeof rawSummary !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'summaryOfChanges harus berupa teks', [
      { field: 'summaryOfChanges', message: 'Harus berupa teks' },
    ]);
  }
  const trimmed = rawSummary.trim();
  if (trimmed.length > 2000) {
    throw new AppError(400, 'VALIDATION_ERROR', 'summaryOfChanges maksimal 2000 karakter', [
      { field: 'summaryOfChanges', message: 'Maksimal 2000 karakter' },
    ]);
  }
  return trimmed.length > 0 ? trimmed : null;
}

// --- Struktur PDF ---------------------------------------------------------

const PDF_TRAILER_WINDOW_BYTES = 1024;

/**
 * PDF wajib diawali `%PDF-` dan memiliki penanda `%%EOF` di bagian akhir.
 * Berkas yang terpotong saat diunggah atau hanya berganti nama ditolak.
 */
export function hasValidPdfStructure(buffer: Buffer): boolean {
  if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-', 'ascii'))) {
    return false;
  }
  const tail = buffer.subarray(Math.max(0, buffer.length - PDF_TRAILER_WINDOW_BYTES));
  return tail.includes(Buffer.from('%%EOF', 'ascii'));
}

// --- Struktur DOCX (ZIP Office Open XML) ----------------------------------

const ZIP_LOCAL_HEADER_SIGNATURE = 0x04034b50;
const ZIP_CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIR_SIGNATURE = 0x06054b50;
const ZIP_EOCD_MIN_LENGTH = 22;
const ZIP_MAX_COMMENT_LENGTH = 0xffff;
const ZIP_MAX_ENTRIES = 5000;
const CONTENT_TYPES_MAX_BYTES = 1024 * 1024;

interface ZipEntry {
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function findEndOfCentralDirectory(buffer: Buffer): number {
  const lowest = Math.max(0, buffer.length - ZIP_EOCD_MIN_LENGTH - ZIP_MAX_COMMENT_LENGTH);
  for (let offset = buffer.length - ZIP_EOCD_MIN_LENGTH; offset >= lowest; offset -= 1) {
    if (buffer.readUInt32LE(offset) === ZIP_END_OF_CENTRAL_DIR_SIGNATURE) {
      return offset;
    }
  }
  return -1;
}

/** Membaca daftar entri dari central directory. `null` bila struktur ZIP tidak valid. */
function readZipEntries(buffer: Buffer): Map<string, ZipEntry> | null {
  if (buffer.length < ZIP_EOCD_MIN_LENGTH || buffer.readUInt32LE(0) !== ZIP_LOCAL_HEADER_SIGNATURE) {
    return null;
  }

  const eocd = findEndOfCentralDirectory(buffer);
  if (eocd === -1) {
    return null;
  }

  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const directorySize = buffer.readUInt32LE(eocd + 12);
  const directoryOffset = buffer.readUInt32LE(eocd + 16);

  // ZIP64 dan arsip multi-disk tidak dipakai berkas DOCX berukuran ≤ 10 MiB.
  if (
    totalEntries === 0 ||
    totalEntries > ZIP_MAX_ENTRIES ||
    directoryOffset === 0xffffffff ||
    directoryOffset + directorySize > eocd
  ) {
    return null;
  }

  const entries = new Map<string, ZipEntry>();
  let cursor = directoryOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > eocd || buffer.readUInt32LE(cursor) !== ZIP_CENTRAL_HEADER_SIGNATURE) {
      return null;
    }

    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const nameEnd = cursor + 46 + nameLength;

    if (nameEnd > eocd) {
      return null;
    }

    const name = buffer.subarray(cursor + 46, nameEnd).toString('utf8');
    entries.set(name, { method, compressedSize, uncompressedSize, localHeaderOffset });
    cursor = nameEnd + extraLength + commentLength;
  }

  return entries;
}

function readZipEntryContent(buffer: Buffer, entry: ZipEntry, maxBytes: number): Buffer | null {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== ZIP_LOCAL_HEADER_SIGNATURE) {
    return null;
  }
  if (entry.uncompressedSize > maxBytes) {
    return null;
  }

  const dataStart = offset + 30 + buffer.readUInt16LE(offset + 26) + buffer.readUInt16LE(offset + 28);
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buffer.length) {
    return null;
  }

  const data = buffer.subarray(dataStart, dataEnd);
  try {
    if (entry.method === 0) {
      return Buffer.from(data);
    }
    if (entry.method === 8) {
      // maxOutputLength mencegah zip bomb pada entri yang di-inflate.
      return zlib.inflateRawSync(data, { maxOutputLength: maxBytes });
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * DOCX adalah ZIP Office Open XML dengan dokumen Word utama. Arsip ZIP biasa,
 * dokumen makro (`.docm`) yang berganti nama, dan ZIP rusak ditolak (ADR-011).
 */
export function hasValidDocxStructure(buffer: Buffer): boolean {
  const entries = readZipEntries(buffer);
  if (!entries) {
    return false;
  }

  const contentTypesEntry = entries.get('[Content_Types].xml');
  if (!contentTypesEntry || !entries.has('word/document.xml') || entries.has('word/vbaProject.bin')) {
    return false;
  }

  const contentTypes = readZipEntryContent(buffer, contentTypesEntry, CONTENT_TYPES_MAX_BYTES);
  if (!contentTypes) {
    return false;
  }

  const xml = contentTypes.toString('utf8');
  return xml.includes(DOCX_MAIN_CONTENT_TYPE) && !/macroEnabled/i.test(xml);
}

// --- Validasi berkas unggahan ---------------------------------------------

export function validateRevisionFile(file: RevisionUploadInputFile | undefined): {
  ext: '.pdf' | '.docx';
  mimeType: string;
  sanitizedOriginalName: string;
} {
  if (!file || !file.buffer || file.size <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Berkas revisi wajib diunggah', [
      { field: 'file', message: 'Berkas wajib diunggah dan tidak boleh kosong' },
    ]);
  }

  if (file.size > MAX_REVISION_FILE_SIZE_BYTES) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      `Ukuran berkas melebihi batas maksimal ${MAX_REVISION_FILE_SIZE_BYTES} byte (10 MiB)`,
    );
  }

  const baseName = path.basename(file.originalname.trim());

  if ([...baseName].length > 255) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Nama berkas maksimal 255 karakter', [
      { field: 'file', message: 'Nama berkas maksimal 255 karakter' },
    ]);
  }

  const ext = path.extname(baseName).toLowerCase();

  if (!ALLOWED_REVISION_EXTENSIONS.includes(ext as (typeof ALLOWED_REVISION_EXTENSIONS)[number])) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Hanya berkas .pdf dan .docx yang diizinkan');
  }

  if (!ALLOWED_REVISION_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_REVISION_MIME_TYPES)[number])) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Tipe MIME berkas tidak sesuai dengan PDF atau DOCX');
  }

  if (ext === '.pdf') {
    if (file.mimetype !== 'application/pdf' || !hasValidPdfStructure(file.buffer)) {
      throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Berkas bukan PDF yang valid atau rusak');
    }
    return {
      ext: '.pdf',
      mimeType: 'application/pdf',
      sanitizedOriginalName: baseName || 'revisi.pdf',
    };
  }

  if (file.mimetype !== DOCX_MIME_TYPE || !hasValidDocxStructure(file.buffer)) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Berkas bukan dokumen Word (.docx) yang valid atau rusak');
  }

  return {
    ext: '.docx',
    mimeType: DOCX_MIME_TYPE,
    sanitizedOriginalName: baseName || 'revisi.docx',
  };
}
