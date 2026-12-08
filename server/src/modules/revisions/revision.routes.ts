import { Router, type NextFunction, type Request, type Response } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { AppEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import { asyncHandler, createAuthMiddlewares, requireRole } from '../../middlewares/auth.js';
import { sendList } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import { AppError } from '../../utils/appError.js';
import { createRevisionController } from './revision.controller.js';
import { listRevisionsByThesis } from './revision.service.js';
import {
  parseRevisionListQuery,
  revisionIdParamSchema,
} from './revision.validation.js';
import { MAX_REVISION_FILE_SIZE_BYTES } from './revision.types.js';

function decodeExtendedFilename(value: string): string | undefined {
  const match = /^UTF-8'[^']*'(.+)$/i.exec(value.replace(/^"|"$/g, ''));
  if (!match) {
    return undefined;
  }
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return undefined;
  }
}

function parseMultipartFieldHeader(headerBlock: string): {
  name?: string;
  filename?: string;
  contentType?: string;
} {
  const lines = headerBlock.split('\r\n');
  let name: string | undefined;
  let filename: string | undefined;
  let contentType: string | undefined;

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.startsWith('content-disposition:')) {
      const nameMatch = /;\s*name="([^"]*)"/i.exec(line);
      if (nameMatch) {
        name = nameMatch[1];
      }
      // filename* (RFC 5987) diutamakan; filename biasa dikirim browser
      // sebagai byte UTF-8 mentah sehingga header di-decode sebagai UTF-8.
      const extendedMatch = /;\s*filename\*=([^;]+)/i.exec(line);
      const fileMatch = /;\s*filename="([^"]*)"/i.exec(line);
      const extendedName = extendedMatch ? decodeExtendedFilename(extendedMatch[1]!.trim()) : undefined;
      if (extendedName !== undefined) {
        filename = extendedName;
      } else if (fileMatch) {
        filename = fileMatch[1];
      }
    } else if (lower.startsWith('content-type:')) {
      contentType = line.slice('content-type:'.length).trim().split(';')[0]?.trim();
    }
  }

  return { name, filename, contentType };
}

function parseMultipartBody(
  rawBuffer: Buffer,
  contentTypeHeader: string,
): {
  fields: Record<string, string>;
  file?: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  };
} {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentTypeHeader);
  const boundary = boundaryMatch?.[1] ?? boundaryMatch?.[2];
  if (!boundary) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Boundary multipart/form-data tidak ditemukan');
  }

  const delimiter = Buffer.from(`--${boundary}`, 'latin1');
  const fields: Record<string, string> = {};
  let file:
    | {
        originalname: string;
        mimetype: string;
        size: number;
        buffer: Buffer;
      }
    | undefined;

  let cursor = rawBuffer.indexOf(delimiter);
  if (cursor === -1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Format multipart/form-data tidak valid');
  }
  cursor += delimiter.length;

  while (cursor < rawBuffer.length) {
    if (rawBuffer.subarray(cursor, cursor + 2).equals(Buffer.from('--', 'latin1'))) {
      break;
    }
    if (rawBuffer.subarray(cursor, cursor + 2).equals(Buffer.from('\r\n', 'latin1'))) {
      cursor += 2;
    }

    const nextBoundary = rawBuffer.indexOf(delimiter, cursor);
    if (nextBoundary === -1) {
      break;
    }

    let partEnd = nextBoundary;
    if (
      partEnd >= 2 &&
      rawBuffer.subarray(partEnd - 2, partEnd).equals(Buffer.from('\r\n', 'latin1'))
    ) {
      partEnd -= 2;
    }

    const partBuffer = rawBuffer.subarray(cursor, partEnd);
    const headerSep = partBuffer.indexOf(Buffer.from('\r\n\r\n', 'latin1'));
    if (headerSep !== -1) {
      const headerText = partBuffer.subarray(0, headerSep).toString('utf8');
      const bodyBuffer = partBuffer.subarray(headerSep + 4);
      const meta = parseMultipartFieldHeader(headerText);

      if (meta.name) {
        if (meta.filename !== undefined) {
          if (meta.name === 'file' && bodyBuffer.length > 0) {
            file = {
              originalname: meta.filename,
              mimetype: meta.contentType || 'application/octet-stream',
              size: bodyBuffer.length,
              buffer: Buffer.from(bodyBuffer),
            };
          }
        } else {
          fields[meta.name] = bodyBuffer.toString('utf8');
        }
      }
    }

    cursor = nextBoundary + delimiter.length;
  }

  return { fields, file };
}

export function revisionUploadMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const contentType = req.header('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Content-Type harus multipart/form-data'));
    return;
  }

  const maxRawBytes = MAX_REVISION_FILE_SIZE_BYTES + 1024 * 1024; // headroom multipart overhead
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  let tooLarge = false;
  let settled = false;

  const fail = (err: AppError) => {
    if (!settled) {
      settled = true;
      next(err);
    }
  };

  req.on('data', (chunk: Buffer) => {
    if (settled) {
      return;
    }
    totalBytes += chunk.length;
    if (tooLarge) {
      return;
    }
    if (totalBytes > maxRawBytes) {
      tooLarge = true;
      chunks.length = 0;
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (settled) {
      return;
    }
    if (tooLarge) {
      settled = true;
      next(
        new AppError(
          413,
          'FILE_TOO_LARGE',
          `Ukuran berkas melebihi batas maksimal ${MAX_REVISION_FILE_SIZE_BYTES} byte (10 MiB)`,
        ),
      );
      return;
    }
    try {
      const rawBuffer = Buffer.concat(chunks);
      const parsed = parseMultipartBody(rawBuffer, contentType);
      req.body = {
        ...parsed.fields,
      };
      (req as Request & { file?: typeof parsed.file }).file = parsed.file;
      settled = true;
      next();
    } catch (error) {
      fail(
        error instanceof AppError
          ? error
          : new AppError(400, 'VALIDATION_ERROR', 'Gagal memproses data multipart/form-data'),
      );
    }
  });

  req.on('error', () => {
    fail(new AppError(400, 'VALIDATION_ERROR', 'Gagal membaca aliran data unggahan'));
  });
}

// ID bukan UUID dibalas 400 VALIDATION_ERROR beserta details, sebelum body
// multipart dibaca.
function validateRevisionIdParam(req: Request, _res: Response, next: NextFunction): void {
  try {
    parseInput(revisionIdParamSchema, req.params);
    next();
  } catch (error) {
    next(error);
  }
}

export function createRevisionRouter(
  prisma: PrismaClient | undefined,
  uploadDir: string,
  config: AppEnv,
): Router {
  const router = Router();
  // Prisma Client diambil saat request, bukan saat router dibuat, agar createApp
  // tetap bisa dipakai tanpa DATABASE_URL (unit test). Test dapat menginjeksi
  // client tiruan lewat parameter `prisma`.
  const db = (): PrismaClient => prisma ?? getPrismaClient();
  let controllerInstance: ReturnType<typeof createRevisionController> | undefined;
  const controller = () => (controllerInstance ??= createRevisionController(db(), uploadDir));
  const { authenticate, originCheck, csrfProtect } = createAuthMiddlewares(config, prisma);

  router.get('/theses/:id/revisions', authenticate, asyncHandler(async (req, res) => {
    const { id } = parseInput(revisionIdParamSchema, req.params);
    const query = parseRevisionListQuery(req.query);
    const actor = req.auth!.user;
    const result = await listRevisionsByThesis(db(), id, query, {
      userId: actor.id,
      role: actor.role,
    });

    sendList(res, result.items, result.meta, 'Riwayat revisi berhasil diambil');
  }));

  router.post(
    '/theses/:id/revisions',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('MAHASISWA'),
    validateRevisionIdParam,
    revisionUploadMiddleware,
    (req, res, next) => {
      void controller().upload(req, res, next);
    },
  );

  router.get('/revisions/:id/download', authenticate, validateRevisionIdParam, (req, res, next) => {
    void controller().download(req, res, next);
  });

  return router;
}
