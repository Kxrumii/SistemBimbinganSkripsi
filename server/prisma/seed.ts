import { createPrismaClient } from '../src/database/prisma.js';
import { SEED_EMAIL_DOMAIN, seedDatabase } from '../src/database/seed.js';

// Jalankan lewat `npm run db:seed --workspace=server`. Logika seed ada di src/database/seed.ts.
const prisma = createPrismaClient();

try {
  await seedDatabase(prisma);
  console.log(`Seed data sintetis selesai (akun demo memakai domain @${SEED_EMAIL_DOMAIN}).`);
} catch (error) {
  console.error('Seed gagal:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
