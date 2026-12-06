import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { AppError } from '../../utils/appError.js';
import { createRevisionReadStream } from './revision.storage.js';
import {
  getRevisionDownloadMeta,
  listRevisionsByThesis,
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

function sanitizeContentDispositionFilename(fileName: string): string {
  return fileName.replace(/["\r\n\\]/g, '_');
}

export function createRevisionController(prisma: PrismaClient, uploadDir: string) {
  return {
    async listByThesis(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const actor = extractActor(req);
        const thesisId = String(req.params.id ?? '');
        const items = await listRevisionsByThesis(
          prisma,
          thesisId,
          { from: req.query.from, to: req.query.to },
          actor,
        );

        res.status(200).json({
          success: true,
          message: 'Riwayat revisi berhasil diambil',
          data: items,
        });
      } catch (error) {
        next(error);
      }
    },

    async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const actor = extractActor(req);
        const thesisId = String(req.params.id ?? '');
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
        const revisionId = String(req.params.id ?? '');
        const meta = await getRevisionDownloadMeta(prisma, revisionId, actor);
        const stream = await createRevisionReadStream(uploadDir, meta.storedFileName);

        const safeName = sanitizeContentDispositionFilename(meta.originalFileName);
        res.setHeader('Content-Type', meta.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);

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