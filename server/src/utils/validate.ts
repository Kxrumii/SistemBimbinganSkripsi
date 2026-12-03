import type { z } from 'zod';
import { AppError } from './appError.js';

export function parseInput<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((i) => i.path.join('.') || 'body'))];
    throw new AppError(400, 'VALIDATION_ERROR', `Input tidak valid: ${fields.join(', ')}`);
  }
  return result.data;
}