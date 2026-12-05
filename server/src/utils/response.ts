import type { Response } from 'express';
import type { ListMeta } from './query.js';

export function sendOk<T>(res: Response, data: T, message = 'Berhasil', status = 200): void {
  res.status(status).json({ success: true, message, data });
}

/** Response daftar sesuai kontrak: `data` array + `meta` pagination (api-contract §1). */
export function sendList<T>(res: Response, data: T[], meta: ListMeta, message = 'Berhasil'): void {
  res.status(200).json({ success: true, message, data, meta });
}
