import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { PrismaClient } from '../generated/prisma/client.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

// Muat `.env` di root repository. `override: false` menjaga nilai dari environment proses/CI tetap diprioritaskan.
dotenv.config({ path: path.resolve(currentDir, '../../../.env'), override: false });

function resolveDatabaseUrl(databaseUrl?: string): string {
  const value = (databaseUrl ?? process.env['DATABASE_URL'] ?? '').trim();
  if (!value) {
    throw new Error('DATABASE_URL is required to create a Prisma client');
  }
  return value;
}

/**
 * Membuat Prisma Client baru dengan driver adapter PostgreSQL (wajib di Prisma 7).
 * Pemanggil bertanggung jawab memanggil `$disconnect()` setelah selesai.
 */
export function createPrismaClient(databaseUrl?: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: resolveDatabaseUrl(databaseUrl) });
  return new PrismaClient({ adapter });
}

let sharedClient: PrismaClient | undefined;

/**
 * Prisma Client bersama untuk dipakai modul aplikasi. Dibuat saat pertama kali dipanggil.
 */
export function getPrismaClient(): PrismaClient {
  sharedClient ??= createPrismaClient();
  return sharedClient;
}

/**
 * Menutup Prisma Client bersama, misalnya saat graceful shutdown.
 */
export async function disconnectPrismaClient(): Promise<void> {
  if (sharedClient) {
    await sharedClient.$disconnect();
    sharedClient = undefined;
  }
}

export { PrismaClient };
