import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { AppError } from '../../utils/appError.js';
import { createRevisionReadStream } from './revision.storage.js';
import {
  getRevisionDownloadMeta,
  uploadThesisRevision,
  type ActorContext,
} from './revision.service.js';
import type { RevisionUploadInputFile } from './revision.types.js';

function extractActor(req: Request): ActorContext {
  const auth = req.auth;

  if (!auth) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Sesi pengguna tidak ditemukan');
  }

  return {
    userId: auth.user.id,
    role: auth.user.role,
  };
}

/**
 * `filename` berisi cadangan ASCII untuk klien lama, `filename*` (RFC 6266/5987)
 * membawa nama asli UTF-8 apa adanya.
 */
export function buildAttachmentDisposition(fileName: string): string {
  const asciiFallback = fileName
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function createRevisionController(prisma: PrismaClient, uploadDir: string) {
  return {

    async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const actor = extractActor(req);
        // ID sudah divalidasi middleware route (UUID).
        const thesisId = String(req.params.id);
        const reqWithFile = req as Request & {
          file?: {
            originalname: string;
            mimetype: string;
            size: number;
            buffer?: Buffer;
          };
        };

        const uploadedFile: RevisionUploadInputFile | undefined = reqWithFile.file?.buffer
          ? {
              originalname: reqWithFile.file.originalname,
              mimetype: reqWithFile.file.mimetype,
              size: reqWithFile.file.size,
              buffer: reqWithFile.file.buffer,
            }
          : undefined;

        const body = (req.body ?? {}) as { summaryOfChanges?: unknown };
        const created = await uploadThesisRevision(
          prisma,
          uploadDir,
          thesisId,
          body.summaryOfChanges,
          uploadedFile,
          actor,
        );

        res.status(201).json({
          success: true,
          message: 'Berkas revisi berhasil diunggah',
          data: created,
        });
      } catch (error) {
        next(error);
      }
    },

    async download(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const actor = extractActor(req);
        // ID sudah divalidasi middleware route (UUID).
        const revisionId = String(req.params.id);
        const meta = await getRevisionDownloadMeta(prisma, revisionId, actor);
        const { stream, size } = await createRevisionReadStream(uploadDir, meta.storedFileName);

        res.setHeader('Content-Type', meta.mimeType);
        res.setHeader('Content-Length', String(size));
        res.setHeader('Content-Disposition', buildAttachmentDisposition(meta.originalFileName));

        stream.on('error', (streamError) => {
          if (!res.headersSent) {
            next(new AppError(404, 'NOT_FOUND', 'Berkas revisi tidak dapat dibaca'));
          } else {
            res.destroy(streamError);
          }
        });

        stream.pipe(res);
      } catch (error) {
        next(error);
      }
    },
  };
}
