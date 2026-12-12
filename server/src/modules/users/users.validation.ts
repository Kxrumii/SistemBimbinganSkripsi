import { z } from 'zod';
import { UserRole, UserStatus } from '../../generated/prisma/enums.js';
import { parseListQuery, type ListQuery, type ListQuerySpec } from '../../utils/query.js';
import { identityNumberError, normalizeIdentityNumber } from './identityNumber.js';

export const idParamSchema = z.object({ id: z.uuid({ error: 'Harus berupa UUID' }) });

const blankToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const nameSchema = z
  .string({ error: 'Nama wajib diisi' })
  .trim()
  .min(1, 'Nama wajib diisi')
  .max(255, 'Nama maksimal 255 karakter');

/** Email disimpan huruf kecil (api-contract §2). */
export const emailSchema = z
  .string({ error: 'Email wajib diisi' })
  .trim()
  .toLowerCase()
  .max(255, 'Email maksimal 255 karakter')
  .pipe(z.email({ error: 'Format email tidak valid' }));

/** Minimal 8 karakter. Maksimal 72 karena bcrypt hanya memproses 72 byte pertama. */
export const passwordSchema = z
  .string({ error: 'Password wajib diisi' })
  .min(8, 'Password minimal 8 karakter')
  .max(72, 'Password maksimal 72 karakter');

/**
 * NIM/NIP. String kosong atau null berarti dikosongkan, dan spasi dibuang.
 * Kewajiban dan format per role (CLR-015) diperiksa terpisah lewat `identityNumberError`.
 */
const identityNumberSchema = z.preprocess(
  blankToNull,
  z
    .string({ error: 'Nomor identitas harus berupa teks' })
    .max(255, 'Maksimal 255 karakter')
    .nullable()
    .transform(normalizeIdentityNumber),
);

const roleSchema = z.enum(['ADMIN', 'DOSEN', 'MAHASISWA'], {
  error: 'Role harus ADMIN, DOSEN, atau MAHASISWA',
});

/** CLR-017: akun admin dikelola pengelola sistem (CLI `admin:upsert`), tidak dibuat lewat aplikasi. */
const creatableRoleSchema = z.enum(['DOSEN', 'MAHASISWA'], {
  error: 'Role harus DOSEN atau MAHASISWA. Akun admin dikelola pengelola sistem',
});

/** Field lain (mis. status, passwordHash) dibuang oleh zod. */
export const createUserBodySchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    identityNumber: identityNumberSchema.optional(),
    password: passwordSchema,
    role: creatableRoleSchema,
  })
  .superRefine((body, ctx) => {
    const message = identityNumberError(body.role, body.identityNumber ?? null);
    if (message) ctx.addIssue({ code: 'custom', path: ['identityNumber'], message });
  });
export type CreateUserBody = z.infer<typeof createUserBodySchema>;

export const updateUserBodySchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    identityNumber: identityNumberSchema.optional(),
    password: passwordSchema.optional(),
    role: roleSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Kirim minimal satu field yang diubah',
    path: ['body'],
  });
export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;

/** Allowlist query GET /users (api-contract §2): q, role, status, page, pageSize. */
export const userListSpec: ListQuerySpec = {
  enums: { role: Object.values(UserRole), status: Object.values(UserStatus) },
  dates: [],
  sorts: [],
};

export function parseUserListQuery(raw: unknown): ListQuery {
  return parseListQuery(raw, userListSpec);
}
