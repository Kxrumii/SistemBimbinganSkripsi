import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AppEnv } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { getPrismaClient } from '../database/prisma.js';
import type { UserRole } from '../generated/prisma/enums.js';
import { AppError } from '../utils/appError.js';
import { COOKIE_NAME, deriveCsrfToken, verifySessionToken } from '../utils/auth.js';

type AsyncFn = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

// Express 4 tidak menangkap rejection async, jadi dibungkus
export const asyncHandler =
  (fn: AsyncFn): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw new AppError(401, 'UNAUTHENTICATED', 'Tidak terautentikasi');
    if (!roles.includes(req.auth.user.role)) {
      throw new AppError(403, 'FORBIDDEN', 'Akses ditolak');
    }
    next();
  };
}

/**
 * `prisma` opsional untuk injeksi client tiruan di test. Tanpa injeksi, Prisma Client
 * bersama diambil saat request, bukan saat middleware dibuat, agar router dapat
 * dibuat tanpa `DATABASE_URL` (unit test).
 */
export function createAuthMiddlewares(config: AppEnv, prisma?: PrismaClient) {
  // Validasi JWT lalu cek sesi aktif di database
  const authenticate = asyncHandler(async (req, _res, next) => {
    const token: unknown = req.cookies?.[COOKIE_NAME];
    if (typeof token !== 'string' || token === '') {
      throw new AppError(401, 'UNAUTHENTICATED', 'Tidak terautentikasi');
    }

    let payload: { sub: string; jti: string };
    try {
      payload = verifySessionToken(config, token);
    } catch {
      throw new AppError(401, 'UNAUTHENTICATED', 'Sesi tidak valid');
    }

    const session = await (prisma ?? getPrismaClient()).authSession.findUnique({
      where: { tokenId: payload.jti },
      include: { user: true },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.user.status !== 'ACTIVE'
    ) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Sesi tidak aktif atau sudah berakhir');
    }

    req.auth = {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
        identityNumber: session.user.identityNumber,
      },
      sessionId: session.id,
      csrfToken: deriveCsrfToken(config, session.tokenId),
    };
    next();
  });

  // Validasi Origin/Referer untuk request state-changing
  const originCheck: RequestHandler = (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    let source: string | undefined = req.get('origin');
    if (!source) {
      const referer = req.get('referer');
      if (referer) {
        try {
          source = new URL(referer).origin;
        } catch {
          source = undefined;
        }
      }
    }
    if (!source || source !== config.clientOrigin) {
      throw new AppError(403, 'CSRF_INVALID', 'Origin permintaan tidak sah');
    }
    next();
  };

  // Pasang SETELAH authenticate
  const csrfProtect: RequestHandler = (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const sent = req.get('x-csrf-token');
    const expected = req.auth?.csrfToken;
    if (!sent || !expected) throw new AppError(403, 'CSRF_INVALID', 'Token CSRF tidak ada');

    const a = Buffer.from(sent);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new AppError(403, 'CSRF_INVALID', 'Token CSRF tidak valid');
    }
    next();
  };

  return { authenticate, originCheck, csrfProtect };
}
