import type { RequestHandler } from 'express';
import type { ErrorCode } from '../utils/appError.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND' satisfies ErrorCode,
      message: 'Endpoint tidak ditemukan',
    },
  });
};
