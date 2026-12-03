import type { Response } from 'express';

export function sendOk<T>(res: Response, data: T, message = 'Berhasil', status = 200): void {
  res.status(status).json({ success: true, message, data });
}