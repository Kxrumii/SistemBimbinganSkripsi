import type { ErrorRequestHandler } from 'express';
import type { NodeEnv } from '../config/env.js';
import { AppError, type ErrorCode } from '../utils/appError.js';

/** Error dari body-parser (`express.json`) membawa `type` dan status 4xx. */
interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

const BODY_ERROR_MESSAGES: Record<string, string> = {
  'entity.parse.failed': 'Format JSON pada body request tidak valid',
  'entity.too.large': 'Ukuran body request melebihi batas',
  'encoding.unsupported': 'Content-Encoding body request tidak didukung',
  'charset.unsupported': 'Charset body request tidak didukung',
};

/**
 * Kesalahan body dari klien (JSON rusak, terlalu besar, encoding/charset tidak didukung)
 * dipetakan ke `400 VALIDATION_ERROR` sesuai kontrak, bukan diperlakukan sebagai error server.
 */
function toBodyValidationError(err: unknown): AppError | null {
  if (!(err instanceof Error)) return null;
  const { status, type } = err as BodyParserError;
  if (typeof type !== 'string' || typeof status !== 'number' || status < 400 || status >= 500) {
    return null;
  }
  const message = BODY_ERROR_MESSAGES[type] ?? 'Body request tidak dapat diproses';
  return new AppError(400, 'VALIDATION_ERROR', message, [{ field: 'body', message }]);
}

/**
 * Masks credentials, database URLs, and bearer tokens before emitting diagnostic logs.
 */
export function redactSensitiveMessage(message: string): string {
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED]')
    .replace(/(bearer\s+)[a-zA-Z0-9._~+/-]+=*/gi, '$1[REDACTED]')
    .replace(
      /\b(password|passwd|secret|token|jwt_secret|database_url)\s*([:=])\s*[^\s,;]+/gi,
      '$1$2[REDACTED]',
    );
}

export function createErrorHandler(nodeEnv: NodeEnv): ErrorRequestHandler {
  return (rawErr, req, res, _next) => {
    const err: unknown = toBodyValidationError(rawErr) ?? rawErr;

    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }

    const errorName = err instanceof Error ? err.name : 'UnknownError';
    if (nodeEnv === 'development') {
      const safeMessage = err instanceof Error ? redactSensitiveMessage(err.message) : 'Unknown error';
      console.error('[sbs-api] Unhandled server error', {
        errorName,
        method: req.method,
        path: req.path,
        message: safeMessage,
      });
    } else {
      console.error('[sbs-api] Unhandled server error', {
        errorName,
        method: req.method,
        path: req.path,
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR' satisfies ErrorCode,
        message: 'Terjadi kesalahan internal pada server',
      },
    });
  };
}
