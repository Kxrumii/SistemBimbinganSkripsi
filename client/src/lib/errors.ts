import { ApiClientError } from './apiClient';

/** Pesan error dari server, atau `fallback` untuk error jaringan/tak dikenal. */
export function errorMessage(error: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

/** Pesan per field dari `VALIDATION_ERROR` (`details`). */
export function fieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (error instanceof ApiClientError) {
    for (const detail of error.details) {
      if (!(detail.field in result)) result[detail.field] = detail.message;
    }
  }
  return result;
}
