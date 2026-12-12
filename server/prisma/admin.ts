import { createPrismaClient } from '../src/database/prisma.js';
import { AdminCliError, parseAdminArgs, runAdminCommand } from '../src/database/adminAccount.js';

// Jalankan lewat `npm run admin:upsert --workspace=server -- --email <email> ...` (CLR-017).
// Password dibaca dari stdin dan tidak pernah dicetak. Logika ada di src/database/adminAccount.ts.

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) {
    throw new AdminCliError('Kirim password lewat stdin, misalnya: printf \'%s\\n\' "$PW" | npm run admin:upsert ...');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

let prisma: ReturnType<typeof createPrismaClient> | undefined;
try {
  const command = parseAdminArgs(process.argv.slice(2));
  prisma = createPrismaClient();
  console.log(await runAdminCommand(prisma, command, readStdin));
} catch (error) {
  console.error('Gagal:', error instanceof AdminCliError ? error.message : 'kesalahan tak terduga, periksa koneksi database');
  process.exitCode = 1;
} finally {
  await prisma?.$disconnect();
}
