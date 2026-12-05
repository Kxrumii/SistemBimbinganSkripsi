import type { z } from 'zod';
import { AppError, type AppErrorDetail } from './appError.js';

/**
 * Validates input against a zod schema. On failure throws `400 VALIDATION_ERROR`
 * with `details: [{ field, message }]` as required by the API contract.
 */
export function parseInput<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details: AppErrorDetail[] = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    const fields = [...new Set(details.map((d) => d.field))];
    throw new AppError(400, 'VALIDATION_ERROR', `Input tidak valid: ${fields.join(', ')}`, details);
  }
  return result.data;
}
