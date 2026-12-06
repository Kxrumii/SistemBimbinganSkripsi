import type { ThesisStatus } from '../generated/prisma/enums.js';
import { AppError } from './appError.js';

/**
 * Tolak penulisan pada Thesis yang sudah final (CLR-001, DCR-001).
 *
 * Dipakai sebelum membuat jadwal, mengunggah revisi, menulis catatan, atau
 * menandai selesai. Thesis `COMPLETED` dan `CANCELLED` bersifat baca-saja.
 * Panggil di dalam transaksi setelah baris Thesis dibaca, agar status yang
 * diperiksa sama dengan status saat penulisan.
 */
export function assertThesisWritable(thesis: { status: ThesisStatus }): void {
  if (thesis.status === 'COMPLETED') {
    throw new AppError(409, 'THESIS_COMPLETED', 'Skripsi sudah selesai dan baca-saja');
  }
  if (thesis.status === 'CANCELLED') {
    throw new AppError(409, 'THESIS_CANCELLED', 'Skripsi sudah dihentikan dan baca-saja');
  }
}
