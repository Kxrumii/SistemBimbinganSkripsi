import path from 'node:path';
import { AppError } from '../../utils/appError.js';
import {
  ALLOWED_REVISION_EXTENSIONS,
  ALLOWED_REVISION_MIME_TYPES,
  MAX_REVISION_FILE_SIZE_BYTES,
  type RevisionUploadInputFile,
} from './revision.types.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertValidUuid(value: string, fieldName = 'id'): string {
  const trimmed = value.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} harus berupa UUID yang valid`);
  }
  return trimmed;
}

export function parseDateRangeFilter(query: {
  from?: unknown;
  to?: unknown;
}): { from?: Date; to?: Date } {
  const result: { from?: Date; to?: Date } = {};

  if (query.from !== undefined) {
    if (typeof query.from !== 'string' || query.from.trim() === '') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parameter from harus berupa tanggal ISO yang valid');
    }
    const parsedFrom = new Date(query.from);
    if (Number.isNaN(parsedFrom.getTime())) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parameter from tidak valid');
    }
    result.from = parsedFrom;
  }

  if (query.to !== undefined) {
    if (typeof query.to !== 'string' || query.to.trim() === '') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parameter to harus berupa tanggal ISO yang valid');
    }
    const parsedTo = new Date(query.to);
    if (Number.isNaN(parsedTo.getTime())) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parameter to tidak valid');
    }
    result.to = parsedTo;
  }

  if (result.from && result.to && result.from > result.to) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Parameter from tidak boleh lebih besar dari to');
  }

  return result;
}

export function parseSummaryOfChanges(rawSummary: unknown): string | null {
  if (rawSummary === undefined || rawSummary === null || rawSummary === '') {
    return null;
  }
  if (typeof rawSummary !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'summaryOfChanges harus berupa teks');
  }
  const trimmed = rawSummary.trim();
  if (trimmed.length > 2000) {
    throw new AppError(400, 'VALIDATION_ERROR', 'summaryOfChanges maksimal 2000 karakter');
  }
  return trimmed.length > 0 ? trimmed : null;
}

function hasPdfSignature(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).equals(Buffer.from('%PDF-', 'ascii'));
}

function hasZipSignature(buffer: Buffer): boolean {
  if (buffer.length < 4) {
    return false;
  }
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

export function validateRevisionFile(file: RevisionUploadInputFile | undefined): {
  ext: '.pdf' | '.docx';
  mimeType: string;
  sanitizedOriginalName: string;
} {
  if (!file || !file.buffer || file.size <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Berkas revisi wajib diunggah');
  }

  if (file.size > MAX_REVISION_FILE_SIZE_BYTES) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      `Ukuran berkas melebihi batas maksimal ${MAX_REVISION_FILE_SIZE_BYTES} byte (10 MiB)`,
    );
  }

  const baseName = path.basename(file.originalname.trim());
  const ext = path.extname(baseName).toLowerCase();

  if (!ALLOWED_REVISION_EXTENSIONS.includes(ext as (typeof ALLOWED_REVISION_EXTENSIONS)[number])) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Hanya berkas .pdf dan .docx yang diizinkan');
  }

  if (!ALLOWED_REVISION_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_REVISION_MIME_TYPES)[number])) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Tipe MIME berkas tidak sesuai dengan PDF atau DOCX');
  }

  if (ext === '.pdf') {
    if (file.mimetype !== 'application/pdf' || !hasPdfSignature(file.buffer)) {
      throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Signature atau tipe berkas PDF tidak valid');
    }
    return {
      ext: '.pdf',
      mimeType: 'application/pdf',
      sanitizedOriginalName: baseName || 'revisi.pdf',
    };
  }

  const expectedDocxMime =
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (file.mimetype !== expectedDocxMime || !hasZipSignature(file.buffer)) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Signature atau tipe berkas DOCX tidak valid');
  }

  return {
    ext: '.docx',
    mimeType: expectedDocxMime,
    sanitizedOriginalName: baseName || 'revisi.docx',
  };
}