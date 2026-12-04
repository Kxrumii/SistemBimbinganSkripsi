import bcrypt from 'bcryptjs';
import type { PrismaClient } from '../generated/prisma/client.js';
import { Prisma } from '../generated/prisma/client.js';

/**
 * Seed data sintetis untuk development, CI, dan demo.
 *
 * - Semua data fiktif. Email memakai domain `seed.example.test` yang tidak bisa menerima email sungguhan.
 * - Idempoten: setiap record memakai UUID tetap dan `upsert`, sehingga seed aman dijalankan berulang.
 * - Skenario mengikuti aturan bisnis di database/erd.md dan docs/design/change-register.md (CLR-001 sampai CLR-006).
 * - `Revision` tidak di-seed karena membutuhkan file nyata di volume upload (bagian SBS-09).
 */

export const SEED_EMAIL_DOMAIN = 'seed.example.test';
export const DEFAULT_DEMO_PASSWORD = 'DemoSBS2026!';
const BCRYPT_COST = 10;

const id = (suffix: number): string => `00000000-0000-4000-8000-${suffix.toString().padStart(12, '0')}`;

export const SEED_IDS = {
  users: {
    admin: id(1),
    dosen1: id(11),
    dosen2: id(12),
    dosen3: id(13),
    mhs1: id(21),
    mhs2: id(22),
    mhs3: id(23),
    mhs4: id(24),
    mhs5: id(25),
  },
  submissions: {
    mhs1Approved: id(101),
    mhs2UnderReview: id(102),
    mhs3Rejected: id(103),
    mhs3Draft: id(104),
    mhs4Approved: id(105),
    mhs5Approved: id(106),
  },
  decisions: {
    mhs1Approved: id(201),
    mhs3Rejected: id(202),
    mhs4Approved: id(203),
    mhs5Approved: id(204),
  },
  theses: {
    mhs1: id(301),
    mhs4: id(302),
    mhs5: id(303),
  },
  assignments: {
    mhs1Dosen1: id(401),
    mhs5Dosen2Ended: id(402),
    mhs5Dosen3: id(403),
  },
  stageHistories: {
    mhs1TitleApproved: id(501),
    mhs1SupervisorAssigned: id(502),
    mhs1FirstGuidance: id(503),
    mhs4TitleApproved: id(504),
    mhs5TitleApproved: id(505),
    mhs5SupervisorAssigned: id(506),
  },
  schedules: {
    mhs1Completed: id(601),
    mhs1Confirmed: id(602),
  },
  scheduleEvents: {
    completedCreated: id(701),
    completedConfirmed: id(702),
    completedCompleted: id(703),
    confirmedCreated: id(704),
    confirmedConfirmed: id(705),
  },
  notes: {
    mhs1First: id(801),
    mhs1Correction: id(802),
  },
} as const;

const at = (iso: string): Date => new Date(iso);

export interface SeedOptions {
  /** Password akun demo. Default: `SEED_DEMO_PASSWORD`, lalu `DEFAULT_DEMO_PASSWORD` di luar production. */
  demoPassword?: string;
  nodeEnv?: string;
}

export function resolveDemoPassword(options: SeedOptions = {}): string {
  const nodeEnv = options.nodeEnv ?? process.env['NODE_ENV'];
  const password = options.demoPassword ?? process.env['SEED_DEMO_PASSWORD'];
  if (password !== undefined && password.trim() !== '') {
    if (password.length < 8) {
      throw new Error('SEED_DEMO_PASSWORD must be at least 8 characters long');
    }
    return password;
  }
  if (nodeEnv === 'production') {
    throw new Error('SEED_DEMO_PASSWORD is required when seeding with NODE_ENV=production');
  }
  return DEFAULT_DEMO_PASSWORD;
}

interface SeedUser {
  id: string;
  name: string;
  email: string;
  identityNumber: string | null;
  role: 'ADMIN' | 'DOSEN' | 'MAHASISWA';
}

const SEED_USERS: SeedUser[] = [
  { id: SEED_IDS.users.admin, name: 'Admin Prodi', email: `admin@${SEED_EMAIL_DOMAIN}`, identityNumber: null, role: 'ADMIN' },
  { id: SEED_IDS.users.dosen1, name: 'Dr. Rina Kusuma', email: `dosen1@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIDN-SEED-001', role: 'DOSEN' },
  { id: SEED_IDS.users.dosen2, name: 'Budi Santoso, M.Kom.', email: `dosen2@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIDN-SEED-002', role: 'DOSEN' },
  { id: SEED_IDS.users.dosen3, name: 'Sari Lestari, M.T.', email: `dosen3@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIDN-SEED-003', role: 'DOSEN' },
  { id: SEED_IDS.users.mhs1, name: 'Andi Pratama', email: `mhs1@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIM-SEED-001', role: 'MAHASISWA' },
  { id: SEED_IDS.users.mhs2, name: 'Bunga Citra', email: `mhs2@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIM-SEED-002', role: 'MAHASISWA' },
  { id: SEED_IDS.users.mhs3, name: 'Cahyo Nugroho', email: `mhs3@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIM-SEED-003', role: 'MAHASISWA' },
  { id: SEED_IDS.users.mhs4, name: 'Dewi Anggraini', email: `mhs4@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIM-SEED-004', role: 'MAHASISWA' },
  { id: SEED_IDS.users.mhs5, name: 'Eko Saputra', email: `mhs5@${SEED_EMAIL_DOMAIN}`, identityNumber: 'NIM-SEED-005', role: 'MAHASISWA' },
];

type Tx = Prisma.TransactionClient;

async function seedUsers(tx: Tx, demoPassword: string): Promise<void> {
  for (const user of SEED_USERS) {
    const existing = await tx.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    if (!existing) {
      await tx.user.create({
        data: { ...user, status: 'ACTIVE', passwordHash: await bcrypt.hash(demoPassword, BCRYPT_COST) },
      });
      continue;
    }
    // Hash baru hanya dibuat jika password demo berubah, supaya seed ulang tidak mengubah data tanpa alasan.
    const passwordMatches = await bcrypt.compare(demoPassword, existing.passwordHash);
    if (!passwordMatches) {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: await bcrypt.hash(demoPassword, BCRYPT_COST) },
      });
    }
  }
}

async function seedSubmissions(tx: Tx): Promise<void> {
  const { users, submissions, decisions } = SEED_IDS;
  const rows: Prisma.TitleSubmissionCreateManyInput[] = [
    {
      id: submissions.mhs1Approved,
      studentId: users.mhs1,
      title: 'Sistem Rekomendasi Mata Kuliah Pilihan Berbasis Collaborative Filtering',
      abstract: 'Rancangan sistem rekomendasi mata kuliah pilihan memakai data nilai mahasiswa sintetis.',
      status: 'APPROVED',
      submittedAt: at('2026-09-01T02:00:00.000Z'),
    },
    {
      id: submissions.mhs2UnderReview,
      studentId: users.mhs2,
      title: 'Aplikasi Pemantauan Kualitas Air Kolam Ikan Berbasis IoT',
      abstract: 'Purwarupa pemantauan pH dan suhu air dengan sensor dan dashboard web.',
      status: 'UNDER_REVIEW',
      submittedAt: at('2026-11-20T03:00:00.000Z'),
    },
    {
      id: submissions.mhs3Rejected,
      studentId: users.mhs3,
      title: 'Website Profil Sekolah',
      abstract: null,
      status: 'REJECTED',
      submittedAt: at('2026-10-05T04:00:00.000Z'),
    },
    {
      id: submissions.mhs3Draft,
      studentId: users.mhs3,
      title: 'Sistem Informasi Inventaris Laboratorium dengan Pelacakan QR Code',
      abstract: 'Pengajuan ulang setelah judul sebelumnya ditolak.',
      status: 'DRAFT',
      submittedAt: null,
    },
    {
      id: submissions.mhs4Approved,
      studentId: users.mhs4,
      title: 'Analisis Sentimen Ulasan Aplikasi Transportasi Daring Menggunakan Naive Bayes',
      abstract: 'Klasifikasi sentimen ulasan pengguna dengan dataset sintetis.',
      status: 'APPROVED',
      submittedAt: at('2026-11-10T02:00:00.000Z'),
    },
    {
      id: submissions.mhs5Approved,
      studentId: users.mhs5,
      title: 'Sistem Penjadwalan Ruang Kuliah Menggunakan Algoritma Genetika',
      abstract: 'Optimasi penjadwalan ruang kuliah untuk mengurangi bentrok jadwal.',
      status: 'APPROVED',
      submittedAt: at('2026-09-15T02:00:00.000Z'),
    },
  ];
  for (const row of rows) {
    await tx.titleSubmission.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const decisionRows: Prisma.SubmissionDecisionCreateManyInput[] = [
    { id: decisions.mhs1Approved, submissionId: submissions.mhs1Approved, actorId: users.admin, decision: 'APPROVED', note: 'Judul jelas dan sesuai bidang.', createdAt: at('2026-09-05T02:00:00.000Z') },
    { id: decisions.mhs3Rejected, submissionId: submissions.mhs3Rejected, actorId: users.admin, decision: 'REJECTED', note: 'Ruang lingkup terlalu sempit untuk skripsi. Silakan ajukan judul baru.', createdAt: at('2026-10-08T02:00:00.000Z') },
    { id: decisions.mhs4Approved, submissionId: submissions.mhs4Approved, actorId: users.admin, decision: 'APPROVED', note: 'Disetujui.', createdAt: at('2026-11-12T02:00:00.000Z') },
    { id: decisions.mhs5Approved, submissionId: submissions.mhs5Approved, actorId: users.admin, decision: 'APPROVED', note: 'Disetujui.', createdAt: at('2026-09-18T02:00:00.000Z') },
  ];
  for (const row of decisionRows) {
    await tx.submissionDecision.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }
}

async function seedTheses(tx: Tx): Promise<void> {
  const { users, submissions, theses, assignments, stageHistories } = SEED_IDS;
  const thesisRows: Prisma.ThesisCreateManyInput[] = [
    {
      id: theses.mhs1,
      sourceSubmissionId: submissions.mhs1Approved,
      studentId: users.mhs1,
      title: 'Sistem Rekomendasi Mata Kuliah Pilihan Berbasis Collaborative Filtering',
      currentStage: 'GUIDANCE_IN_PROGRESS',
      status: 'ACTIVE',
    },
    {
      id: theses.mhs4,
      sourceSubmissionId: submissions.mhs4Approved,
      studentId: users.mhs4,
      title: 'Analisis Sentimen Ulasan Aplikasi Transportasi Daring Menggunakan Naive Bayes',
      currentStage: 'TITLE_APPROVED',
      status: 'ACTIVE',
    },
    {
      id: theses.mhs5,
      sourceSubmissionId: submissions.mhs5Approved,
      studentId: users.mhs5,
      title: 'Sistem Penjadwalan Ruang Kuliah Menggunakan Algoritma Genetika',
      currentStage: 'SUPERVISOR_ASSIGNED',
      status: 'ACTIVE',
    },
  ];
  for (const row of thesisRows) {
    await tx.thesis.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const assignmentRows: Prisma.SupervisorAssignmentCreateManyInput[] = [
    { id: assignments.mhs1Dosen1, thesisId: theses.mhs1, supervisorId: users.dosen1, assignedById: users.admin, assignedAt: at('2026-09-08T02:00:00.000Z') },
    {
      id: assignments.mhs5Dosen2Ended,
      thesisId: theses.mhs5,
      supervisorId: users.dosen2,
      assignedById: users.admin,
      assignedAt: at('2026-09-20T02:00:00.000Z'),
      endedAt: at('2026-10-20T02:00:00.000Z'),
      endReason: 'Dosen pembimbing sebelumnya mendapat tugas studi lanjut.',
    },
    { id: assignments.mhs5Dosen3, thesisId: theses.mhs5, supervisorId: users.dosen3, assignedById: users.admin, assignedAt: at('2026-10-20T02:00:00.000Z') },
  ];
  // Assignment yang sudah berakhir dibuat lebih dulu agar aturan satu pembimbing aktif tetap terpenuhi.
  for (const row of assignmentRows) {
    await tx.supervisorAssignment.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const historyRows: Prisma.ThesisStageHistoryCreateManyInput[] = [
    { id: stageHistories.mhs1TitleApproved, thesisId: theses.mhs1, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: at('2026-09-05T02:00:00.000Z') },
    { id: stageHistories.mhs1SupervisorAssigned, thesisId: theses.mhs1, actorId: users.admin, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: at('2026-09-08T02:00:00.000Z') },
    { id: stageHistories.mhs1FirstGuidance, thesisId: theses.mhs1, actorId: users.dosen1, stage: 'GUIDANCE_IN_PROGRESS', sourceEvent: 'FIRST_GUIDANCE_COMPLETED', changedAt: at('2026-10-01T04:00:00.000Z') },
    { id: stageHistories.mhs4TitleApproved, thesisId: theses.mhs4, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: at('2026-11-12T02:00:00.000Z') },
    { id: stageHistories.mhs5TitleApproved, thesisId: theses.mhs5, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: at('2026-09-18T02:00:00.000Z') },
    { id: stageHistories.mhs5SupervisorAssigned, thesisId: theses.mhs5, actorId: users.admin, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: at('2026-09-20T02:00:00.000Z') },
  ];
  for (const row of historyRows) {
    await tx.thesisStageHistory.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }
}

async function seedGuidance(tx: Tx): Promise<void> {
  const { users, theses, schedules, scheduleEvents, notes } = SEED_IDS;
  const scheduleRows: Prisma.GuidanceScheduleCreateManyInput[] = [
    {
      id: schedules.mhs1Completed,
      thesisId: theses.mhs1,
      createdById: users.mhs1,
      scheduledAt: at('2026-10-01T03:00:00.000Z'),
      topic: 'Pembahasan BAB I dan rumusan masalah',
      locationOrLink: 'Ruang Dosen Gedung A',
      status: 'COMPLETED',
    },
    {
      id: schedules.mhs1Confirmed,
      thesisId: theses.mhs1,
      createdById: users.mhs1,
      scheduledAt: at('2026-12-10T03:00:00.000Z'),
      topic: 'Pembahasan rancangan metode penelitian',
      locationOrLink: 'https://meet.example.test/bimbingan-mhs1',
      status: 'CONFIRMED',
    },
  ];
  for (const row of scheduleRows) {
    await tx.guidanceSchedule.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const eventRows: Prisma.GuidanceScheduleEventCreateManyInput[] = [
    { id: scheduleEvents.completedCreated, scheduleId: schedules.mhs1Completed, actorId: users.mhs1, eventType: 'CREATED', newStatus: 'PENDING', createdAt: at('2026-09-25T02:00:00.000Z') },
    { id: scheduleEvents.completedConfirmed, scheduleId: schedules.mhs1Completed, actorId: users.dosen1, eventType: 'CONFIRMED', previousStatus: 'PENDING', newStatus: 'CONFIRMED', createdAt: at('2026-09-26T02:00:00.000Z') },
    { id: scheduleEvents.completedCompleted, scheduleId: schedules.mhs1Completed, actorId: users.dosen1, eventType: 'COMPLETED', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED', createdAt: at('2026-10-01T04:00:00.000Z') },
    { id: scheduleEvents.confirmedCreated, scheduleId: schedules.mhs1Confirmed, actorId: users.mhs1, eventType: 'CREATED', newStatus: 'PENDING', createdAt: at('2026-11-25T02:00:00.000Z') },
    { id: scheduleEvents.confirmedConfirmed, scheduleId: schedules.mhs1Confirmed, actorId: users.dosen1, eventType: 'CONFIRMED', previousStatus: 'PENDING', newStatus: 'CONFIRMED', createdAt: at('2026-11-26T02:00:00.000Z') },
  ];
  for (const row of eventRows) {
    await tx.guidanceScheduleEvent.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const noteRows: Prisma.LecturerNoteCreateManyInput[] = [
    {
      id: notes.mhs1First,
      thesisId: theses.mhs1,
      authorId: users.dosen1,
      scheduleId: schedules.mhs1Completed,
      content: 'Rumusan masalah sudah cukup jelas. Tambahkan batasan data yang dipakai pada BAB I.',
      createdAt: at('2026-10-01T04:10:00.000Z'),
    },
    {
      id: notes.mhs1Correction,
      thesisId: theses.mhs1,
      authorId: users.dosen1,
      correctsNoteId: notes.mhs1First,
      content: 'Koreksi: batasan data ditulis di subbab Batasan Masalah, bukan di Rumusan Masalah.',
      createdAt: at('2026-10-02T02:00:00.000Z'),
    },
  ];
  for (const row of noteRows) {
    await tx.lecturerNote.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }
}

/**
 * Mengisi database dengan data sintetis. Seluruh proses berjalan dalam satu transaksi.
 */
export async function seedDatabase(prisma: PrismaClient, options: SeedOptions = {}): Promise<void> {
  const demoPassword = resolveDemoPassword(options);
  await prisma.$transaction(
    async (tx) => {
      await seedUsers(tx, demoPassword);
      await seedSubmissions(tx);
      await seedTheses(tx);
      await seedGuidance(tx);
    },
    { timeout: 60_000 },
  );
}
