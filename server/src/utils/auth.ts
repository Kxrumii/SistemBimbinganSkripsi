import crypto from 'node:crypto';
import type { CookieOptions } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { AppEnv } from '../config/env.js';

export const COOKIE_NAME = 'sbs_session';

export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, 12);
export const verifyPassword = (plain: string, hash: string): Promise<boolean> =>
  bcrypt.compare(plain, hash);

export const generateTokenId = (): string => crypto.randomBytes(32).toString('hex');

export function signSessionToken(config: AppEnv, userId: string, tokenId: string): string {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: userId,
    jwtid: tokenId,
    expiresIn: Math.floor(config.sessionTtlMs / 1000),
  });
}

export function verifySessionToken(config: AppEnv, token: string): { sub: string; jti: string } {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || !payload.sub || !payload.jti) {
    throw new Error('Payload token tidak valid');
  }
  return { sub: payload.sub, jti: payload.jti };
}

// Token CSRF terikat ke sesi: HMAC(tokenId). Tidak perlu kolom tambahan di database.
export function deriveCsrfToken(config: AppEnv, tokenId: string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(`csrf:${tokenId}`).digest('hex');
}

// Dipakai SAMA untuk set dan clear cookie
export function cookieOptions(config: AppEnv): CookieOptions {
  return {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/',
  };
}