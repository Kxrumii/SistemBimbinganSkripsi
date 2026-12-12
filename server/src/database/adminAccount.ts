import { parseArgs } from 'node:util';
import type { PrismaClient } from '../generated/prisma/client.js';
import { Prisma } from '../generated/prisma/client.js';
import { emailSchema, nameSchema, passwordSchema } from '../modules/users/users.validation.js';
import { hashPassword } from '../utils/auth.js';

/**
 * Pengelolaan akun admin oleh pengelola sistem (CLR-017). Aplikasi tidak membuat, mengubah,
 * atau menonaktifkan akun admin lain; semuanya lewat CLI `admin:upsert` di service `migrate`
 * (docs/deployment.md, "Mengelola akun admin").
 */

export class AdminCliError extends Error {}

export type AdminCommand =
  | { action: 'upsert'; email: string; name?: string }
  | { action: 'activate' | 'deactivate'; email: string };

type Tx = Prisma.TransactionClient;

const USAGE =
  'Pakai: npm run admin:upsert --workspace=server -- --email <email> [--name "<nama>"] [--activate | --deactivate]. ' +
  'Untuk membuat akun atau mengganti password, password dikirim lewat stdin.';

function check<T>(schema: { safeParse(value: unknown): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, value: unknown, field: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AdminCliError(`${field}: ${result.error.issues[0]?.message ?? 'tidak valid'}`);
  return result.data;
}

/** Membaca argumen CLI. Password tidak pernah diterima lewat argumen agar tidak tercatat di riwayat shell. */
export function parseAdminArgs(argv: string[]): AdminCommand {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        email: { type: 'string' },
        name: { type: 'string' },
        activate: { type: 'boolean' },
        deactivate: { type: 'boolean' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (err) {
    throw new AdminCliError(`${err instanceof Error ? err.message : String(err)}. ${USAGE}`);
  }
  if (!values.email) throw new AdminCliError(`--email wajib diisi. ${USAGE}`);
  const email = check<string>(emailSchema, values.email, 'email');
  if (values.activate && values.deactivate) throw new AdminCliError('Pilih salah satu: --activate atau --deactivate');
  if (values.activate || values.deactivate) {
    if (values.name !== undefined) throw new AdminCliError('--name hanya dipakai saat membuat akun atau mengganti password');
    return { action: values.activate ? 'activate' : 'deactivate', email };
  }
  const name = values.name === undefined ? undefined : check<string>(nameSchema, values.name, 'name');
  return { action: 'upsert', email, ...(name ? { name } : {}) };
}

/** Password dari stdin: baris pertama, tanpa akhir baris. Aturannya sama dengan form Kelola Pengguna. */
export function parsePassword(raw: string): string {
  const password = raw.split(/\r?\n/, 1)[0] ?? '';
  return check<string>(passwordSchema, password, 'password');
}

async function lockAdmins(tx: Tx): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "role" = 'ADMIN' FOR UPDATE`;
}

async function findAdmin(tx: Tx, email: string) {
  const user = await tx.user.findUnique({ where: { email }, select: { id: true, role: true, status: true } });
  if (user && user.role !== 'ADMIN') {
    throw new AdminCliError('Email sudah dipakai akun dosen atau mahasiswa. Akun itu dikelola lewat aplikasi');
  }
  return user;
}

async function revokeSessions(tx: Tx, userId: string): Promise<number> {
  const { count } = await tx.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return count;
}

/** Membuat akun admin baru, atau mengganti password (dan nama bila diberikan) akun admin yang ada. */
export async function upsertAdminTx(tx: Tx, input: { email: string; name?: string; password: string }): Promise<string> {
  await lockAdmins(tx);
  const existing = await findAdmin(tx, input.email);
  const passwordHash = await hashPassword(input.password);
  if (!existing) {
    if (!input.name) throw new AdminCliError('Akun admin baru membutuhkan --name');
    await tx.user.create({
      data: { name: input.name, email: input.email, role: 'ADMIN', status: 'ACTIVE', identityNumber: null, passwordHash },
    });
    return `Akun admin dibuat: ${input.email}`;
  }
  await tx.user.update({
    where: { id: existing.id },
    data: { passwordHash, ...(input.name ? { name: input.name } : {}) },
  });
  const revoked = await revokeSessions(tx, existing.id);
  return `Password admin diperbarui: ${input.email} (${revoked} sesi dicabut)`;
}

/** Mengaktifkan atau menonaktifkan akun admin. Admin aktif terakhir tidak dapat dinonaktifkan. */
export async function setAdminStatusTx(tx: Tx, email: string, status: 'ACTIVE' | 'INACTIVE'): Promise<string> {
  await lockAdmins(tx);
  const admin = await findAdmin(tx, email);
  if (!admin) throw new AdminCliError(`Akun admin tidak ditemukan: ${email}`);
  if (admin.status === status) return `Akun admin sudah ${status === 'ACTIVE' ? 'aktif' : 'nonaktif'}: ${email}`;
  if (status === 'INACTIVE') {
    const others = await tx.user.count({ where: { role: 'ADMIN', status: 'ACTIVE', NOT: { id: admin.id } } });
    if (others === 0) throw new AdminCliError('Admin aktif terakhir tidak dapat dinonaktifkan');
  }
  await tx.user.update({ where: { id: admin.id }, data: { status } });
  if (status === 'INACTIVE') {
    const revoked = await revokeSessions(tx, admin.id);
    return `Akun admin dinonaktifkan: ${email} (${revoked} sesi dicabut)`;
  }
  return `Akun admin diaktifkan kembali: ${email}`;
}

export async function runAdminCommand(prisma: PrismaClient, command: AdminCommand, readPassword: () => Promise<string>) {
  if (command.action === 'upsert') {
    const password = parsePassword(await readPassword());
    return prisma.$transaction((tx) => upsertAdminTx(tx, { ...command, password }));
  }
  return prisma.$transaction((tx) => setAdminStatusTx(tx, command.email, command.action === 'activate' ? 'ACTIVE' : 'INACTIVE'));
}
