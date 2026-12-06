export function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: unknown }).code;
  return code === 'P2002' || code === '23505';
}

/**
 * Pelanggaran unique pada constraint/index tertentu (mis. partial unique index).
 * Prisma 7 dengan `@prisma/adapter-pg` menulis nama index di pesan error
 * ("Unique constraint failed on the constraint: `Nama_index`").
 */
export function isUniqueViolationOn(err: unknown, constraint: string): boolean {
  if (!isUniqueViolation(err)) return false;
  const message = err instanceof Error ? err.message : '';
  if (message.includes(constraint)) return true;
  const target = (err as { meta?: { target?: unknown } }).meta?.target;
  return target === constraint || (Array.isArray(target) && target.includes(constraint));
}
