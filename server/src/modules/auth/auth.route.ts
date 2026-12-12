import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import { asyncHandler, createAuthMiddlewares } from '../../middlewares/auth.js';
import { AppError } from '../../utils/appError.js';
import {
  COOKIE_NAME, cookieOptions, deriveCsrfToken, generateTokenId, signSessionToken, verifyPassword,
} from '../../utils/auth.js';
import { sendOk } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(1).max(255),
});

// Hash dummy agar waktu respons sama saat email tidak ditemukan
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 12);

export function createAuthRouter(config: AppEnv): Router {
  const router = Router();
  const { authenticate, originCheck, csrfProtect } = createAuthMiddlewares(config);

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => config.nodeEnv === 'test',
    handler: (_req, _res, next) =>
      next(new AppError(429, 'TOO_MANY_REQUESTS', 'Terlalu banyak percobaan, coba lagi nanti')),
  });

  router.post('/login', limiter, originCheck, asyncHandler(async (req, res) => {
    const { email, password } = parseInput(loginSchema, req.body);
    const prisma = getPrismaClient();

    const user = await prisma.user.findUnique({ where: { email } });
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk || user.status !== 'ACTIVE') {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
    }

    const tokenId = generateTokenId();
    await prisma.authSession.create({
      data: { userId: user.id, tokenId, expiresAt: new Date(Date.now() + config.sessionTtlMs) },
    });

    res.cookie(COOKIE_NAME, signSessionToken(config, user.id, tokenId), {
      ...cookieOptions(config),
      maxAge: config.sessionTtlMs,
    });

    // passwordHash TIDAK pernah dikembalikan
    sendOk(res, {
      user: { id: user.id, name: user.name, email: user.email, role: user.role, identityNumber: user.identityNumber },
      csrfToken: deriveCsrfToken(config, tokenId),
    }, 'Login berhasil');
  }));

  router.post('/logout', originCheck, authenticate, csrfProtect, asyncHandler(async (req, res) => {
    await getPrismaClient().authSession.update({
      where: { id: req.auth!.sessionId },
      data: { revokedAt: new Date() },
    });
    res.clearCookie(COOKIE_NAME, cookieOptions(config));
    sendOk(res, null, 'Logout berhasil');
  }));

  // Dipakai frontend saat reload untuk memulihkan sesi dan token CSRF
  router.get('/me', authenticate, (req, res) => {
    sendOk(res, { user: req.auth!.user, csrfToken: req.auth!.csrfToken });
  });

  // Token CSRF untuk request tulis (api-contract, UC-01); terikat ke sesi aktif
  router.get('/csrf', authenticate, (req, res) => {
    sendOk(res, { csrfToken: req.auth!.csrfToken }, 'Token CSRF diambil');
  });

  return router;
}