import bcrypt from 'bcryptjs';
import type { PrismaClient } from '../generated/prisma/client.js';
import { Prisma } from '../generated/prisma/client.js';

/**
 * Seed data demo untuk development, CI, staging, dan demo pengumpulan akhir.
 *
 * - Data sintetis. Email memakai domain `seed.example.test` yang tidak bisa menerima email sungguhan.
 *   NIM dan NIP mengikuti format CLR-015 tetapi fiktif (nomor urut 9xxx/9xx).
 *   Pengecualian CLR-016: enam persona memakai nama anggota kelompok dengan persetujuan mereka.
 * - Idempoten: setiap record memakai UUID tetap dan `upsert` tanpa `update`, sehingga seed aman dijalankan
 *   berulang. Seed tidak menimpa data lama; memuat ulang data demo dimulai dari database kosong
 *   (docs/deployment.md, "Memuat data demo di staging").
 * - Tanggal relatif terhadap waktu seed dijalankan (zona WIB), sehingga data tetap tampak baru.
 * - Skenario mengikuti aturan bisnis di database/erd.md dan docs/design/change-register.md:
 *   mhs1 punya 8 sesi selesai (juknis D.4), mhs5 tanpa aktivitas lebih dari 30 hari (CLR-009),
 *   mhs6 dihentikan prodi lalu menyiapkan judul baru (DCR-001), dan setiap tahap progres terwakili.
 * - `Revision` tidak di-seed karena membutuhkan berkas nyata di volume upload. Berkas revisi demo,
 *   catatan revisi, dan skripsi selesai dibuat lewat API oleh `infra/demo_data.py`.
 */

export const SEED_EMAIL_DOMAIN = 'seed.example.test';
export const DEFAULT_DEMO_PASSWORD = 'DemoSBS2026!';
const BCRYPT_COST = 10;

const id = (suffix: number): string => `00000000-0000-4000-8000-${suffix.toString().padStart(12, '0')}`;

/** Blok ID skenario tambahan: setiap mahasiswa memakai rentang `base` sampai `base + 999`. */
const SCENARIO_BASE = {
  azkiya: 2000,
  azmi: 3000,
  aulia: 4000,
  mhs7: 5000,
  mhs8: 6000,
  mhs9: 7000,
  mhs10: 8000,
  mhs11: 9000,
  aldi: 10000,
} as const;
type ScenarioKey = keyof typeof SCENARIO_BASE;

const scenarioIds = (key: ScenarioKey) => {
  const base = SCENARIO_BASE[key];
  return {
    submission: id(base + 1),
    decision: id(base + 11),
    thesis: id(base + 21),
    assignment: id(base + 31),
    stageHistory: (index: number) => id(base + 41 + index),
    schedule: (index: number) => id(base + 100 + index),
    event: (session: number, index: number) => id(base + 200 + session * 5 + index),
    note: (index: number) => id(base + 500 + index),
  };
};

export const SEED_IDS = {
  users: {
    admin: id(1),
    dosen1: id(11),
    dosen2: id(12),
    dosen3: id(13),
    fahri: id(14),
    alden: id(15),
    aldi: id(16),
    mhs1: id(21),
    mhs2: id(22),
    mhs3: id(23),
    mhs4: id(24),
    mhs5: id(25),
    mhs6: id(26),
    azkiya: id(27),
    azmi: id(28),
    aulia: id(29),
    mhs7: id(30),
    mhs8: id(31),
    mhs9: id(32),
    mhs10: id(33),
    mhs11: id(34),
  },
  submissions: {
    mhs1Approved: id(101),
    mhs2UnderReview: id(102),
    mhs3Rejected: id(103),
    mhs3Draft: id(104),
    mhs4Approved: id(105),
    mhs5Approved: id(106),
    mhs6Approved: id(107),
    mhs6Draft: id(108),
    azkiyaDraft: scenarioIds('azkiya').submission,
    mhs11Submitted: scenarioIds('mhs11').submission,
  },
  decisions: {
    mhs1Approved: id(201),
    mhs3Rejected: id(202),
    mhs4Approved: id(203),
    mhs5Approved: id(204),
    mhs6Approved: id(205),
  },
  theses: {
    mhs1: id(301),
    mhs4: id(302),
    mhs5: id(303),
    mhs6: id(304),
    azmi: scenarioIds('azmi').thesis,
    aulia: scenarioIds('aulia').thesis,
    mhs7: scenarioIds('mhs7').thesis,
    mhs8: scenarioIds('mhs8').thesis,
    mhs9: scenarioIds('mhs9').thesis,
    mhs10: scenarioIds('mhs10').thesis,
  },
  assignments: {
    mhs1Dosen1: id(401),
    mhs5Dosen2Ended: id(402),
    mhs5Dosen3: id(403),
    mhs6Dosen2: id(404),
  },
  stageHistories: {
    mhs1TitleApproved: id(501),
    mhs1SupervisorAssigned: id(502),
    mhs1FirstGuidance: id(503),
    mhs4TitleApproved: id(504),
    mhs5TitleApproved: id(505),
    mhs5SupervisorAssigned: id(506),
    mhs6TitleApproved: id(507),
    mhs6SupervisorAssigned: id(508),
    mhs6Cancelled: id(509),
  },
  schedules: {
    mhs1Completed: id(601),
    mhs1Confirmed: id(602),
    /** Sesi selesai ke-2 sampai ke-8 mhs1: id(603) sampai id(609). */
    mhs1Sessions: [603, 604, 605, 606, 607, 608, 609].map(id),
    /** Sesi CONFIRMED Azmi pada pagi hari seed: sudah lewat, siap ditandai selesai saat demo. */
    azmiReadyToComplete: scenarioIds('azmi').schedule(5),
  },
  scheduleEvents: {
    completedCreated: id(701),
    completedConfirmed: id(702),
    completedCompleted: id(703),
    confirmedCreated: id(704),
    confirmedConfirmed: id(705),
    /** Tiga event (CREATED, CONFIRMED, COMPLETED) per sesi `mhs1Sessions`: id(710) sampai id(730). */
    mhs1SessionsFirst: 710,
  },
  notes: {
    mhs1First: id(801),
    mhs1Correction: id(802),
    /** Catatan yang tertaut ke sebagian `mhs1Sessions`: id(803) sampai id(806). */
    mhs1SessionNotesFirst: 803,
  },
} as const;

type SeedUserKey = keyof typeof SEED_IDS.users;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const WIB_OFFSET_MS = 7 * HOUR_MS;

/**
 * Jam dinding WIB relatif terhadap `now`: `day(-3, 10)` = tiga hari lalu pukul 10.00 WIB.
 * Seluruh tanggal seed dihitung dari fungsi ini.
 */
export type SeedClock = (dayOffset: number, hour?: number, minute?: number) => Date;

export function createSeedClock(now: Date): SeedClock {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const midnightWib = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) - WIB_OFFSET_MS;
  return (dayOffset, hour = 9, minute = 0) =>
    new Date(midnightWib + dayOffset * DAY_MS + (hour * 60 + minute) * 60_000);
}

export interface SeedOptions {
  /** Password akun demo. Default: `SEED_DEMO_PASSWORD`, lalu `DEFAULT_DEMO_PASSWORD` di luar production. */
  demoPassword?: string;
  nodeEnv?: string;
  /** Titik acuan tanggal relatif. Default: waktu saat seed dijalankan. */
  now?: Date;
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

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  identityNumber: string | null;
  role: 'ADMIN' | 'DOSEN' | 'MAHASISWA';
}

const user = (key: SeedUserKey, name: string, identityNumber: string | null, role: SeedUser['role']): SeedUser => ({
  id: SEED_IDS.users[key],
  name,
  email: `${key}@${SEED_EMAIL_DOMAIN}`,
  identityNumber,
  role,
});

/**
 * Akun demo. NIM: jenjang 1 (S1) + angkatan + kode prodi 705 + nomor urut 9xxx (Pedoman Akademik bagian D).
 * NIP: tanggal lahir + TMT + jenis kelamin + nomor urut 9xx (Perka BKN 22/2007). Semua nomor fiktif.
 */
export const SEED_USERS: SeedUser[] = [
  user('admin', 'Admin Prodi', null, 'ADMIN'),
  user('dosen1', 'Dr. Rina Kusuma, M.Kom.', '197804152005012901', 'DOSEN'),
  user('dosen2', 'Budi Santoso, M.Kom.', '198102202008011902', 'DOSEN'),
  user('dosen3', 'Sari Lestari, M.T.', '198707092014042903', 'DOSEN'),
  // CLR-016: persona dosen anggota kelompok, gelar fiktif.
  user('fahri', 'Fahri Khairun Ariansyah, S.Kom., M.Kom.', '198503122010011904', 'DOSEN'),
  user('alden', 'Alden Shalih Falah, S.T., M.T.', '198811232015031905', 'DOSEN'),
  user('mhs1', 'Andi Pratama', '1227059001', 'MAHASISWA'),
  user('mhs2', 'Bunga Citra', '1227059002', 'MAHASISWA'),
  user('mhs3', 'Cahyo Nugroho', '1227059003', 'MAHASISWA'),
  user('mhs4', 'Dewi Anggraini', '1227059004', 'MAHASISWA'),
  user('mhs5', 'Eko Saputra', '1217059005', 'MAHASISWA'),
  user('mhs6', 'Fajar Ramadhan', '1217059006', 'MAHASISWA'),
  // CLR-016: persona mahasiswa anggota kelompok.
  user('azkiya', 'Azkiya Fauzan Sri Hidayat', '1227059011', 'MAHASISWA'),
  user('azmi', 'Azmi Putri Kuswandi', '1227059012', 'MAHASISWA'),
  user('aulia', 'Aulia Safarina Dwi Rahayu', '1227059013', 'MAHASISWA'),
  // Aldi memperagakan akun admin saat demo; akun mahasiswanya hanya data latar bimbingan Fahri.
  user('aldi', 'Aldi Pramana', '1227059015', 'MAHASISWA'),
  user('mhs7', 'Gilang Permana', '1227059007', 'MAHASISWA'),
  user('mhs8', 'Hana Pertiwi', '1217059008', 'MAHASISWA'),
  user('mhs9', 'Irfan Hakim', '1227059009', 'MAHASISWA'),
  user('mhs10', 'Kartika Dewi', '1227059010', 'MAHASISWA'),
  user('mhs11', 'Lukman Nurhadi', '1227059014', 'MAHASISWA'),
];

type Tx = Prisma.TransactionClient;

async function seedUsers(tx: Tx, demoPassword: string): Promise<void> {
  for (const seedUser of SEED_USERS) {
    const existing = await tx.user.findUnique({ where: { id: seedUser.id }, select: { passwordHash: true } });
    if (!existing) {
      await tx.user.create({
        data: { ...seedUser, status: 'ACTIVE', passwordHash: await bcrypt.hash(demoPassword, BCRYPT_COST) },
      });
      continue;
    }
    // Hash baru hanya dibuat jika password demo berubah, supaya seed ulang tidak mengubah data tanpa alasan.
    const passwordMatches = await bcrypt.compare(demoPassword, existing.passwordHash);
    if (!passwordMatches) {
      await tx.user.update({
        where: { id: seedUser.id },
        data: { passwordHash: await bcrypt.hash(demoPassword, BCRYPT_COST) },
      });
    }
  }
}

async function seedSubmissions(tx: Tx, day: SeedClock): Promise<void> {
  const { users, submissions, decisions } = SEED_IDS;
  const rows: Prisma.TitleSubmissionCreateManyInput[] = [
    {
      id: submissions.mhs1Approved,
      studentId: users.mhs1,
      title: 'Sistem Rekomendasi Mata Kuliah Pilihan Berbasis Collaborative Filtering',
      abstract: 'Rancangan sistem rekomendasi mata kuliah pilihan memakai data nilai mahasiswa sintetis.',
      status: 'APPROVED',
      createdAt: day(-86, 8),
      submittedAt: day(-84, 9),
    },
    {
      id: submissions.mhs2UnderReview,
      studentId: users.mhs2,
      title: 'Aplikasi Pemantauan Kualitas Air Kolam Ikan Berbasis IoT',
      abstract: 'Purwarupa pemantauan pH dan suhu air dengan sensor dan dashboard web.',
      status: 'UNDER_REVIEW',
      createdAt: day(-5, 8),
      submittedAt: day(-3, 10),
    },
    {
      id: submissions.mhs3Rejected,
      studentId: users.mhs3,
      title: 'Website Profil Sekolah',
      abstract: null,
      status: 'REJECTED',
      createdAt: day(-27, 8),
      submittedAt: day(-25, 11),
    },
    {
      id: submissions.mhs3Draft,
      studentId: users.mhs3,
      title: 'Sistem Informasi Inventaris Laboratorium dengan Pelacakan QR Code',
      abstract: 'Pengajuan ulang setelah judul sebelumnya ditolak.',
      status: 'DRAFT',
      createdAt: day(-20, 14),
      submittedAt: null,
    },
    {
      id: submissions.mhs4Approved,
      studentId: users.mhs4,
      title: 'Analisis Sentimen Ulasan Aplikasi Transportasi Daring Menggunakan Naive Bayes',
      abstract: 'Klasifikasi sentimen ulasan pengguna dengan dataset sintetis.',
      status: 'APPROVED',
      createdAt: day(-16, 8),
      submittedAt: day(-14, 9),
    },
    {
      id: submissions.mhs5Approved,
      studentId: users.mhs5,
      title: 'Sistem Penjadwalan Ruang Kuliah Menggunakan Algoritma Genetika',
      abstract: 'Optimasi penjadwalan ruang kuliah untuk mengurangi bentrok jadwal.',
      status: 'APPROVED',
      createdAt: day(-77, 8),
      submittedAt: day(-75, 9),
    },
    {
      id: submissions.mhs6Approved,
      studentId: users.mhs6,
      title: 'Aplikasi Presensi Mahasiswa Berbasis Pengenalan Wajah',
      abstract: 'Presensi otomatis memakai model pengenalan wajah pada kamera kelas.',
      status: 'APPROVED',
      createdAt: day(-92, 8),
      submittedAt: day(-90, 9),
    },
    {
      id: submissions.mhs6Draft,
      studentId: users.mhs6,
      title: 'Sistem Presensi Mahasiswa Berbasis QR Code Dinamis',
      abstract: 'Judul pengganti setelah skripsi sebelumnya dihentikan prodi.',
      status: 'DRAFT',
      createdAt: day(-40, 13),
      submittedAt: null,
    },
  ];
  for (const row of rows) {
    await tx.titleSubmission.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const decisionRows: Prisma.SubmissionDecisionCreateManyInput[] = [
    { id: decisions.mhs1Approved, submissionId: submissions.mhs1Approved, actorId: users.admin, decision: 'APPROVED', note: 'Judul jelas dan sesuai bidang.', createdAt: day(-80, 10) },
    { id: decisions.mhs3Rejected, submissionId: submissions.mhs3Rejected, actorId: users.admin, decision: 'REJECTED', note: 'Ruang lingkup terlalu sempit untuk skripsi. Silakan ajukan judul baru.', createdAt: day(-22, 10) },
    { id: decisions.mhs4Approved, submissionId: submissions.mhs4Approved, actorId: users.admin, decision: 'APPROVED', note: 'Disetujui.', createdAt: day(-12, 10) },
    { id: decisions.mhs5Approved, submissionId: submissions.mhs5Approved, actorId: users.admin, decision: 'APPROVED', note: 'Disetujui.', createdAt: day(-72, 10) },
    { id: decisions.mhs6Approved, submissionId: submissions.mhs6Approved, actorId: users.admin, decision: 'APPROVED', note: 'Disetujui.', createdAt: day(-88, 10) },
  ];
  for (const row of decisionRows) {
    await tx.submissionDecision.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }
}

async function seedTheses(tx: Tx, day: SeedClock): Promise<void> {
  const { users, submissions, theses, assignments, stageHistories } = SEED_IDS;
  const thesisRows: Prisma.ThesisCreateManyInput[] = [
    {
      id: theses.mhs1,
      sourceSubmissionId: submissions.mhs1Approved,
      studentId: users.mhs1,
      title: 'Sistem Rekomendasi Mata Kuliah Pilihan Berbasis Collaborative Filtering',
      currentStage: 'GUIDANCE_IN_PROGRESS',
      status: 'ACTIVE',
      createdAt: day(-80, 10),
    },
    {
      id: theses.mhs4,
      sourceSubmissionId: submissions.mhs4Approved,
      studentId: users.mhs4,
      title: 'Analisis Sentimen Ulasan Aplikasi Transportasi Daring Menggunakan Naive Bayes',
      currentStage: 'TITLE_APPROVED',
      status: 'ACTIVE',
      createdAt: day(-12, 10),
    },
    {
      id: theses.mhs5,
      sourceSubmissionId: submissions.mhs5Approved,
      studentId: users.mhs5,
      title: 'Sistem Penjadwalan Ruang Kuliah Menggunakan Algoritma Genetika',
      currentStage: 'SUPERVISOR_ASSIGNED',
      status: 'ACTIVE',
      createdAt: day(-72, 10),
    },
    {
      // DCR-001: dihentikan prodi; tahap tetap pada tahap terakhir sebelum penghentian.
      id: theses.mhs6,
      sourceSubmissionId: submissions.mhs6Approved,
      studentId: users.mhs6,
      title: 'Aplikasi Presensi Mahasiswa Berbasis Pengenalan Wajah',
      currentStage: 'SUPERVISOR_ASSIGNED',
      status: 'CANCELLED',
      createdAt: day(-88, 10),
    },
  ];
  for (const row of thesisRows) {
    await tx.thesis.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const assignmentRows: Prisma.SupervisorAssignmentCreateManyInput[] = [
    { id: assignments.mhs1Dosen1, thesisId: theses.mhs1, supervisorId: users.dosen1, assignedById: users.admin, assignedAt: day(-77, 10) },
    {
      id: assignments.mhs5Dosen2Ended,
      thesisId: theses.mhs5,
      supervisorId: users.dosen2,
      assignedById: users.admin,
      assignedAt: day(-70, 10),
      endedAt: day(-45, 10),
      endReason: 'Dosen pembimbing sebelumnya mendapat tugas studi lanjut.',
    },
    // Penggantian pembimbing 45 hari lalu; sejak itu mhs5 tidak punya aktivitas (CLR-009).
    { id: assignments.mhs5Dosen3, thesisId: theses.mhs5, supervisorId: users.dosen3, assignedById: users.admin, assignedAt: day(-45, 10) },
    // ADR-019: penetapan pembimbing tidak diakhiri saat skripsi dihentikan.
    { id: assignments.mhs6Dosen2, thesisId: theses.mhs6, supervisorId: users.dosen2, assignedById: users.admin, assignedAt: day(-86, 10) },
  ];
  // Assignment yang sudah berakhir dibuat lebih dulu agar aturan satu pembimbing aktif tetap terpenuhi.
  for (const row of assignmentRows) {
    await tx.supervisorAssignment.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const historyRows: Prisma.ThesisStageHistoryCreateManyInput[] = [
    { id: stageHistories.mhs1TitleApproved, thesisId: theses.mhs1, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: day(-80, 10) },
    { id: stageHistories.mhs1SupervisorAssigned, thesisId: theses.mhs1, actorId: users.admin, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: day(-77, 10) },
    { id: stageHistories.mhs1FirstGuidance, thesisId: theses.mhs1, actorId: users.dosen1, stage: 'GUIDANCE_IN_PROGRESS', sourceEvent: 'FIRST_GUIDANCE_COMPLETED', changedAt: day(-70, 11) },
    { id: stageHistories.mhs4TitleApproved, thesisId: theses.mhs4, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: day(-12, 10) },
    { id: stageHistories.mhs5TitleApproved, thesisId: theses.mhs5, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: day(-72, 10) },
    { id: stageHistories.mhs5SupervisorAssigned, thesisId: theses.mhs5, actorId: users.admin, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: day(-70, 10) },
    { id: stageHistories.mhs6TitleApproved, thesisId: theses.mhs6, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: day(-88, 10) },
    { id: stageHistories.mhs6SupervisorAssigned, thesisId: theses.mhs6, actorId: users.admin, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: day(-86, 10) },
    {
      id: stageHistories.mhs6Cancelled,
      thesisId: theses.mhs6,
      actorId: users.admin,
      stage: 'SUPERVISOR_ASSIGNED',
      sourceEvent: 'THESIS_CANCELLED',
      note: 'Mahasiswa mengajukan ganti judul karena perangkat kamera kelas tidak tersedia.',
      changedAt: day(-50, 10),
    },
  ];
  for (const row of historyRows) {
    await tx.thesisStageHistory.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }
}

async function seedGuidance(tx: Tx, day: SeedClock): Promise<void> {
  const { users, theses, schedules, scheduleEvents, notes } = SEED_IDS;
  const scheduleRows: Prisma.GuidanceScheduleCreateManyInput[] = [
    {
      id: schedules.mhs1Completed,
      thesisId: theses.mhs1,
      createdById: users.mhs1,
      scheduledAt: day(-70, 10),
      topic: 'Pembahasan BAB I dan rumusan masalah',
      locationOrLink: 'Ruang Dosen Gedung A',
      status: 'COMPLETED',
      createdAt: day(-76, 9),
    },
    {
      id: schedules.mhs1Confirmed,
      thesisId: theses.mhs1,
      createdById: users.mhs1,
      scheduledAt: day(3, 10),
      topic: 'Pembahasan rancangan implementasi sistem',
      locationOrLink: 'https://meet.example.test/bimbingan-mhs1',
      status: 'CONFIRMED',
      createdAt: day(-6, 9),
    },
  ];
  for (const row of scheduleRows) {
    await tx.guidanceSchedule.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  const eventRows: Prisma.GuidanceScheduleEventCreateManyInput[] = [
    { id: scheduleEvents.completedCreated, scheduleId: schedules.mhs1Completed, actorId: users.mhs1, eventType: 'CREATED', newStatus: 'PENDING', createdAt: day(-76, 9) },
    { id: scheduleEvents.completedConfirmed, scheduleId: schedules.mhs1Completed, actorId: users.dosen1, eventType: 'CONFIRMED', previousStatus: 'PENDING', newStatus: 'CONFIRMED', createdAt: day(-75, 13) },
    { id: scheduleEvents.completedCompleted, scheduleId: schedules.mhs1Completed, actorId: users.dosen1, eventType: 'COMPLETED', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED', createdAt: day(-70, 11) },
    { id: scheduleEvents.confirmedCreated, scheduleId: schedules.mhs1Confirmed, actorId: users.mhs1, eventType: 'CREATED', newStatus: 'PENDING', createdAt: day(-6, 9) },
    { id: scheduleEvents.confirmedConfirmed, scheduleId: schedules.mhs1Confirmed, actorId: users.dosen1, eventType: 'CONFIRMED', previousStatus: 'PENDING', newStatus: 'CONFIRMED', createdAt: day(-5, 13) },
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
      createdAt: day(-70, 11, 10),
    },
    {
      // Koreksi tertaut ke sesi yang sama dengan catatan aslinya, seperti form koreksi (SBS-23).
      id: notes.mhs1Correction,
      thesisId: theses.mhs1,
      authorId: users.dosen1,
      scheduleId: schedules.mhs1Completed,
      correctsNoteId: notes.mhs1First,
      content: 'Koreksi: batasan data ditulis di subbab Batasan Masalah, bukan di Rumusan Masalah.',
      createdAt: day(-69, 9),
    },
  ];
  for (const row of noteRows) {
    await tx.lecturerNote.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }

  await seedCompletedSessions(tx, day);
}

/** Sesi ke-2 sampai ke-8 mhs1 (sesi ke-1 = `mhs1Completed`), sehingga minimal 8 sesi terpenuhi (juknis D.4). */
const MHS1_SESSIONS: Array<{ day: number; topic: string; note?: string }> = [
  { day: -63, topic: 'Revisi BAB I: latar belakang dan batasan masalah', note: 'Latar belakang sudah runtut. Lanjutkan ke tinjauan pustaka.' },
  { day: -56, topic: 'Tinjauan pustaka collaborative filtering' },
  { day: -49, topic: 'Pemilihan dataset nilai mahasiswa sintetis', note: 'Dokumentasikan cara pembuatan dataset sintetis di BAB III.' },
  { day: -42, topic: 'Rancangan metode user-based dan item-based' },
  { day: -35, topic: 'Rancangan evaluasi dengan MAE dan RMSE', note: 'Tambahkan skenario pembagian data latih dan uji.' },
  { day: -21, topic: 'Rancangan arsitektur sistem dan diagram alir' },
  { day: -7, topic: 'Pembahasan BAB III metodologi penelitian', note: 'BAB III siap dilanjutkan ke implementasi.' },
];

async function seedCompletedSessions(tx: Tx, day: SeedClock): Promise<void> {
  const { users, theses, schedules, scheduleEvents, notes } = SEED_IDS;
  let noteSuffix = notes.mhs1SessionNotesFirst;

  for (const [index, session] of MHS1_SESSIONS.entries()) {
    const scheduleId = schedules.mhs1Sessions[index]!;
    await tx.guidanceSchedule.upsert({
      where: { id: scheduleId },
      create: {
        id: scheduleId,
        thesisId: theses.mhs1,
        createdById: users.mhs1,
        scheduledAt: day(session.day, 10),
        topic: session.topic,
        locationOrLink: 'Ruang Dosen Gedung A',
        status: 'COMPLETED',
        createdAt: day(session.day - 6, 9),
      },
      update: {},
    });

    const eventBase = scheduleEvents.mhs1SessionsFirst + index * 3;
    const events: Prisma.GuidanceScheduleEventCreateManyInput[] = [
      { id: id(eventBase), scheduleId, actorId: users.mhs1, eventType: 'CREATED', newStatus: 'PENDING', createdAt: day(session.day - 6, 9) },
      { id: id(eventBase + 1), scheduleId, actorId: users.dosen1, eventType: 'CONFIRMED', previousStatus: 'PENDING', newStatus: 'CONFIRMED', createdAt: day(session.day - 5, 13) },
      { id: id(eventBase + 2), scheduleId, actorId: users.dosen1, eventType: 'COMPLETED', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED', createdAt: day(session.day, 11) },
    ];
    for (const row of events) {
      await tx.guidanceScheduleEvent.upsert({ where: { id: row.id as string }, create: row, update: {} });
    }

    if (session.note) {
      const noteId = id(noteSuffix++);
      await tx.lecturerNote.upsert({
        where: { id: noteId },
        create: { id: noteId, thesisId: theses.mhs1, authorId: users.dosen1, scheduleId, content: session.note, createdAt: day(session.day, 11, 10) },
        update: {},
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Skenario demo tambahan: persona anggota kelompok (CLR-016) dan mahasiswa pengaya.
// ---------------------------------------------------------------------------

type SessionStatus = 'COMPLETED' | 'CONFIRMED' | 'PENDING' | 'RESCHEDULE_PROPOSED' | 'REJECTED' | 'CANCELLED';

interface ScenarioSession {
  /** Waktu sesi. `'pastMorning'` = pagi hari seed yang sudah lewat. */
  at: { day: number; hour: number } | 'pastMorning';
  topic: string;
  location: string;
  status: SessionStatus;
  /** Hari permintaan dibuat (default: enam hari sebelum sesi, paling lambat kemarin). */
  requestedDay?: number;
  note?: string;
  /** Alasan untuk REJECTED/CANCELLED/RESCHEDULE_PROPOSED. */
  reason?: string;
  /** Usulan waktu baru dari mahasiswa (status RESCHEDULE_PROPOSED). */
  proposed?: { day: number; hour: number; eventDay: number };
}

interface Scenario {
  key: ScenarioKey;
  student: SeedUserKey;
  supervisor?: SeedUserKey;
  title: string;
  abstract: string;
  /** Status pengajuan. `APPROVED` membuat Thesis. */
  submission: 'DRAFT' | 'SUBMITTED' | 'APPROVED';
  /** Hari pengajuan dikirim (atau dibuat, untuk DRAFT). */
  submittedDay: number;
  /** Hari judul disetujui (wajib untuk APPROVED). */
  approvedDay?: number;
  approvalNote?: string;
  assignedDay?: number;
  sessions?: ScenarioSession[];
}

const ROOM = (name: string) => `Ruang Dosen ${name}`;

const SCENARIOS: Scenario[] = [
  {
    // Awal alur demo: Azkiya mengirim judul, admin menyetujui, lalu menetapkan Fahri sebagai pembimbing.
    key: 'azkiya',
    student: 'azkiya',
    title: 'Sistem Informasi Peminjaman Alat Laboratorium Komputer Berbasis Web',
    abstract:
      'Pencatatan peminjaman dan pengembalian alat laboratorium agar ketersediaan alat dapat dipantau mahasiswa dan laboran.',
    submission: 'DRAFT',
    submittedDay: -2,
  },
  {
    // Bimbingan berjalan bersama Alden. Satu sesi pagi ini siap ditandai selesai, satu permintaan menunggu.
    key: 'azmi',
    student: 'azmi',
    supervisor: 'alden',
    title: 'Sistem Pendukung Keputusan Pemilihan Lokasi Usaha UMKM Menggunakan Metode TOPSIS',
    abstract: 'Pemeringkatan alternatif lokasi usaha berdasarkan kriteria biaya sewa, akses, dan kepadatan penduduk.',
    submission: 'APPROVED',
    submittedDay: -48,
    approvedDay: -45,
    approvalNote: 'Disetujui. Perjelas sumber data kriteria pada BAB III.',
    assignedDay: -43,
    sessions: [
      { at: { day: -38, hour: 10 }, topic: 'Pembahasan latar belakang dan rumusan masalah', location: ROOM('Gedung B'), status: 'COMPLETED', note: 'Rumusan masalah sudah fokus. Tambahkan data jumlah UMKM di wilayah studi.' },
      { at: { day: -30, hour: 10 }, topic: 'Tinjauan pustaka metode TOPSIS', location: ROOM('Gedung B'), status: 'COMPLETED', note: 'Bandingkan TOPSIS dengan SAW pada tinjauan pustaka.' },
      { at: { day: -23, hour: 13 }, topic: 'Penentuan kriteria dan bobot', location: 'https://meet.example.test/bimbingan-azmi', status: 'COMPLETED' },
      { at: { day: -14, hour: 10 }, topic: 'Rancangan basis data dan antarmuka', location: ROOM('Gedung B'), status: 'COMPLETED', note: 'ERD sudah sesuai. Lengkapi rancangan halaman hasil perankingan.' },
      { at: { day: -9, hour: 10 }, topic: 'Pembahasan rancangan pengujian', location: ROOM('Gedung B'), status: 'CANCELLED', reason: 'Dosen menghadiri rapat fakultas. Silakan ajukan waktu lain.' },
      { at: 'pastMorning', topic: 'Pembahasan BAB III metodologi penelitian', location: ROOM('Gedung B'), status: 'CONFIRMED', requestedDay: -5 },
      { at: { day: 5, hour: 13 }, topic: 'Uji coba purwarupa perhitungan TOPSIS', location: ROOM('Gedung B'), status: 'PENDING', requestedDay: -1 },
    ],
  },
  {
    // Revisi berjalan bersama Fahri: berkas revisi diunggah oleh infra/demo_data.py.
    key: 'aulia',
    student: 'aulia',
    supervisor: 'fahri',
    title: 'Klasifikasi Penyakit Daun Padi Menggunakan Convolutional Neural Network pada Aplikasi Android',
    abstract: 'Model CNN ringan untuk mengenali tiga jenis penyakit daun padi dari foto yang diambil petani.',
    submission: 'APPROVED',
    submittedDay: -60,
    approvedDay: -57,
    approvalNote: 'Disetujui.',
    assignedDay: -55,
    sessions: [
      { at: { day: -50, hour: 9 }, topic: 'Pembahasan BAB I', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Latar belakang perlu data kerugian panen akibat penyakit daun.' },
      { at: { day: -43, hour: 9 }, topic: 'Tinjauan pustaka CNN dan transfer learning', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -36, hour: 9 }, topic: 'Pengumpulan dan pelabelan dataset citra', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Pastikan pembagian kelas seimbang sebelum pelatihan.' },
      { at: { day: -29, hour: 13 }, topic: 'Rancangan arsitektur model', location: 'https://meet.example.test/bimbingan-aulia', status: 'COMPLETED' },
      { at: { day: -22, hour: 9 }, topic: 'Hasil pelatihan awal dan augmentasi data', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Akurasi validasi sudah baik. Tambahkan confusion matrix di BAB IV.' },
      { at: { day: -15, hour: 9 }, topic: 'Rancangan aplikasi Android', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -8, hour: 9 }, topic: 'Pembahasan draf BAB IV', location: ROOM('Gedung A'), status: 'REJECTED', requestedDay: -10, reason: 'Bentrok dengan jadwal sidang. Silakan ajukan hari lain.' },
      { at: { day: 2, hour: 10 }, topic: 'Pembahasan hasil pengujian BAB IV', location: ROOM('Gedung A'), status: 'CONFIRMED', requestedDay: -3 },
    ],
  },
  {
    // Data latar bimbingan Fahri (Aldi memakai akun admin saat demo). Tanpa permintaan jadwal menunggu,
    // agar panel "Perlu tindakan" Fahri saat demo hanya berisi permintaan Azkiya.
    key: 'aldi',
    student: 'aldi',
    supervisor: 'fahri',
    title: 'Sistem Rekomendasi Mata Kuliah Pilihan Menggunakan Metode Collaborative Filtering',
    abstract: 'Rekomendasi mata kuliah pilihan berdasarkan kemiripan riwayat nilai mahasiswa dengan data akademik sintetis.',
    submission: 'APPROVED',
    submittedDay: -42,
    approvedDay: -39,
    approvalNote: 'Disetujui. Jelaskan penanganan data nilai yang kosong.',
    assignedDay: -37,
    sessions: [
      { at: { day: -32, hour: 13 }, topic: 'Pembahasan BAB I dan batasan masalah', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Batasi rekomendasi pada mata kuliah pilihan semester 5 dan 6.' },
      { at: { day: -25, hour: 13 }, topic: 'Tinjauan pustaka collaborative filtering', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -18, hour: 14 }, topic: 'Rancangan perhitungan kemiripan antar-mahasiswa', location: 'https://meet.example.test/bimbingan-aldi', status: 'COMPLETED', note: 'Bandingkan cosine similarity dengan Pearson correlation.' },
      { at: { day: -11, hour: 13 }, topic: 'Rancangan basis data dan antarmuka', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Lanjutkan implementasi modul rekomendasi.' },
      { at: { day: 6, hour: 13 }, topic: 'Uji coba modul rekomendasi', location: ROOM('Gedung A'), status: 'CONFIRMED', requestedDay: -2 },
    ],
  },
  {
    // Mahasiswa mengusulkan waktu lain untuk sesi yang sudah dikonfirmasi; menunggu keputusan Alden.
    key: 'mhs7',
    student: 'mhs7',
    supervisor: 'alden',
    title: 'Aplikasi Pemesanan Lapangan Futsal Berbasis Web dengan Kalender Ketersediaan',
    abstract: 'Pemesanan dan pembayaran lapangan futsal dengan kalender ketersediaan yang diperbarui otomatis.',
    submission: 'APPROVED',
    submittedDay: -40,
    approvedDay: -37,
    approvalNote: 'Disetujui.',
    assignedDay: -35,
    sessions: [
      { at: { day: -28, hour: 14 }, topic: 'Pembahasan BAB I', location: ROOM('Gedung B'), status: 'COMPLETED', note: 'Batasi studi kasus pada satu pengelola lapangan.' },
      { at: { day: -21, hour: 14 }, topic: 'Analisis kebutuhan sistem', location: ROOM('Gedung B'), status: 'COMPLETED' },
      { at: { day: -14, hour: 14 }, topic: 'Rancangan use case dan basis data', location: ROOM('Gedung B'), status: 'COMPLETED', note: 'Tambahkan aturan pembatalan pemesanan di use case.' },
      {
        at: { day: 4, hour: 10 },
        topic: 'Pembahasan rancangan antarmuka',
        location: ROOM('Gedung B'),
        status: 'RESCHEDULE_PROPOSED',
        requestedDay: -4,
        reason: 'Bentrok dengan ujian praktikum. Mohon digeser dua hari.',
        proposed: { day: 6, hour: 13, eventDay: -1 },
      },
    ],
  },
  {
    // Delapan sesi selesai. infra/demo_data.py mengunggah revisi lalu Fahri menandai skripsi selesai.
    key: 'mhs8',
    student: 'mhs8',
    supervisor: 'fahri',
    title: 'Sistem Monitoring Konsumsi Listrik Rumah Tangga Berbasis IoT dan Dashboard Web',
    abstract: 'Pemantauan pemakaian listrik per perangkat dengan sensor arus dan grafik konsumsi harian.',
    submission: 'APPROVED',
    submittedDay: -110,
    approvedDay: -107,
    approvalNote: 'Disetujui.',
    assignedDay: -105,
    sessions: [
      { at: { day: -98, hour: 10 }, topic: 'Pembahasan BAB I', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -88, hour: 10 }, topic: 'Tinjauan pustaka sensor arus', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Cantumkan spesifikasi sensor yang dipakai.' },
      { at: { day: -78, hour: 10 }, topic: 'Rancangan perangkat keras', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -68, hour: 10 }, topic: 'Rancangan dashboard web', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -58, hour: 10 }, topic: 'Implementasi pengiriman data sensor', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Tambahkan penanganan saat koneksi terputus.' },
      { at: { day: -45, hour: 10 }, topic: 'Pengujian akurasi pembacaan', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -30, hour: 10 }, topic: 'Pembahasan BAB IV', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'BAB IV lengkap. Lanjutkan ke kesimpulan.' },
      { at: { day: -12, hour: 10 }, topic: 'Pembahasan BAB V dan kesiapan sidang', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Naskah siap diajukan ke sidang.' },
    ],
  },
  {
    // Bimbingan berjalan bersama dosen2; revisi diunggah oleh infra/demo_data.py.
    key: 'mhs9',
    student: 'mhs9',
    supervisor: 'dosen2',
    title: 'Penerapan Algoritma K-Means untuk Segmentasi Pelanggan Toko Retail',
    abstract: 'Segmentasi pelanggan berdasarkan frekuensi dan nilai transaksi dengan dataset penjualan sintetis.',
    submission: 'APPROVED',
    submittedDay: -70,
    approvedDay: -67,
    approvalNote: 'Disetujui.',
    assignedDay: -65,
    sessions: [
      { at: { day: -60, hour: 13 }, topic: 'Pembahasan BAB I', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -50, hour: 13 }, topic: 'Tinjauan pustaka clustering', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Tambahkan pembahasan metode penentuan jumlah cluster.' },
      { at: { day: -40, hour: 13 }, topic: 'Praproses dataset transaksi', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -30, hour: 13 }, topic: 'Analisis hasil elbow method', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Jelaskan alasan memilih empat cluster.' },
      { at: { day: -19, hour: 13 }, topic: 'Interpretasi segmen pelanggan', location: ROOM('Gedung A'), status: 'COMPLETED' },
      { at: { day: -6, hour: 13 }, topic: 'Pembahasan draf BAB IV', location: ROOM('Gedung A'), status: 'COMPLETED', note: 'Unggah draf BAB IV yang sudah diperbaiki.' },
    ],
  },
  {
    // Baru ditetapkan ke Alden; permintaan bimbingan pertama menunggu konfirmasi.
    key: 'mhs10',
    student: 'mhs10',
    supervisor: 'alden',
    title: 'Chatbot Layanan Informasi Akademik Berbasis Retrieval untuk Mahasiswa Baru',
    abstract: 'Chatbot yang menjawab pertanyaan umum mahasiswa baru dari kumpulan dokumen panduan akademik.',
    submission: 'APPROVED',
    submittedDay: -12,
    approvedDay: -9,
    approvalNote: 'Disetujui.',
    assignedDay: -6,
    sessions: [
      { at: { day: 7, hour: 10 }, topic: 'Konsultasi awal rencana BAB I', location: ROOM('Gedung B'), status: 'PENDING', requestedDay: -1 },
    ],
  },
  {
    // Baru dikirim; menunggu admin memulai peninjauan.
    key: 'mhs11',
    student: 'mhs11',
    title: 'Sistem Informasi Kas Masjid Berbasis Web dengan Laporan Keuangan Bulanan',
    abstract: 'Pencatatan pemasukan dan pengeluaran kas masjid dengan laporan bulanan yang dapat dicetak.',
    submission: 'SUBMITTED',
    submittedDay: -1,
  },
];

function sessionTime(at: ScenarioSession['at'], day: SeedClock, now: Date): Date {
  if (at !== 'pastMorning') return day(at.day, at.hour);
  // Pukul 08.00 WIB hari ini, atau satu jam sebelum seed bila seed dijalankan sebelum pukul 09.00.
  const morning = day(0, 8).getTime();
  const anHourAgo = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS - HOUR_MS;
  return new Date(Math.min(morning, anHourAgo));
}

/** Selisih hari kalender (WIB) antara `date` dan hari seed. */
const dayOffsetOf = (date: Date, day: SeedClock): number => Math.floor((date.getTime() - day(0, 0).getTime()) / DAY_MS);

async function seedScenario(tx: Tx, scenario: Scenario, day: SeedClock, now: Date): Promise<void> {
  const { users } = SEED_IDS;
  const ids = scenarioIds(scenario.key);
  const studentId = users[scenario.student];

  const isDraft = scenario.submission === 'DRAFT';
  await tx.titleSubmission.upsert({
    where: { id: ids.submission },
    create: {
      id: ids.submission,
      studentId,
      title: scenario.title,
      abstract: scenario.abstract,
      status: scenario.submission,
      createdAt: day(scenario.submittedDay - (isDraft ? 0 : 2), 8),
      submittedAt: isDraft ? null : day(scenario.submittedDay, 9),
    },
    update: {},
  });
  if (scenario.submission !== 'APPROVED') return;

  const approvedAt = day(scenario.approvedDay!, 10);
  await tx.submissionDecision.upsert({
    where: { id: ids.decision },
    create: { id: ids.decision, submissionId: ids.submission, actorId: users.admin, decision: 'APPROVED', note: scenario.approvalNote ?? null, createdAt: approvedAt },
    update: {},
  });

  const sessions = scenario.sessions ?? [];
  const firstCompleted = sessions.find((session) => session.status === 'COMPLETED');
  const stage = firstCompleted ? 'GUIDANCE_IN_PROGRESS' : scenario.supervisor ? 'SUPERVISOR_ASSIGNED' : 'TITLE_APPROVED';
  await tx.thesis.upsert({
    where: { id: ids.thesis },
    create: { id: ids.thesis, sourceSubmissionId: ids.submission, studentId, title: scenario.title, currentStage: stage, status: 'ACTIVE', createdAt: approvedAt },
    update: {},
  });

  const histories: Prisma.ThesisStageHistoryCreateManyInput[] = [
    { id: ids.stageHistory(0), thesisId: ids.thesis, actorId: users.admin, stage: 'TITLE_APPROVED', sourceEvent: 'TITLE_APPROVED', changedAt: approvedAt },
  ];

  if (scenario.supervisor) {
    const supervisorId = users[scenario.supervisor];
    const assignedAt = day(scenario.assignedDay!, 10);
    await tx.supervisorAssignment.upsert({
      where: { id: ids.assignment },
      create: { id: ids.assignment, thesisId: ids.thesis, supervisorId, assignedById: users.admin, assignedAt },
      update: {},
    });
    histories.push({ id: ids.stageHistory(1), thesisId: ids.thesis, actorId: users.admin, stage: 'SUPERVISOR_ASSIGNED', sourceEvent: 'SUPERVISOR_ASSIGNED', changedAt: assignedAt });
  }

  let noteIndex = 0;
  for (const [index, session] of sessions.entries()) {
    const supervisorId = users[scenario.supervisor!];
    const scheduleId = ids.schedule(index);
    const scheduledAt = sessionTime(session.at, day, now);
    const sessionDay = dayOffsetOf(scheduledAt, day);
    // Permintaan dan keputusan dosen selalu terjadi paling lambat kemarin.
    const requestedDay = session.requestedDay ?? Math.min(sessionDay - 6, -1);
    const requestedAt = day(requestedDay, 9);
    const decidedAt = day(Math.min(requestedDay + 1, -1), 13);
    const proposedAt = session.proposed ? day(session.proposed.day, session.proposed.hour) : null;

    await tx.guidanceSchedule.upsert({
      where: { id: scheduleId },
      create: {
        id: scheduleId,
        thesisId: ids.thesis,
        createdById: studentId,
        scheduledAt,
        proposedAt,
        topic: session.topic,
        locationOrLink: session.location,
        status: session.status,
        createdAt: requestedAt,
      },
      update: {},
    });

    const events: Prisma.GuidanceScheduleEventCreateManyInput[] = [
      { id: ids.event(index, 0), scheduleId, actorId: studentId, eventType: 'CREATED', newStatus: 'PENDING', createdAt: requestedAt },
    ];
    const confirmed = { scheduleId, actorId: supervisorId, eventType: 'CONFIRMED', previousStatus: 'PENDING', newStatus: 'CONFIRMED', createdAt: decidedAt };
    switch (session.status) {
      case 'COMPLETED':
        events.push(
          { id: ids.event(index, 1), ...confirmed },
          { id: ids.event(index, 2), scheduleId, actorId: supervisorId, eventType: 'COMPLETED', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED', createdAt: new Date(scheduledAt.getTime() + HOUR_MS) },
        );
        break;
      case 'CONFIRMED':
        events.push({ id: ids.event(index, 1), ...confirmed });
        break;
      case 'REJECTED':
        events.push({ id: ids.event(index, 1), scheduleId, actorId: supervisorId, eventType: 'REJECTED', previousStatus: 'PENDING', newStatus: 'REJECTED', reason: session.reason ?? null, createdAt: decidedAt });
        break;
      case 'CANCELLED':
        events.push(
          { id: ids.event(index, 1), ...confirmed },
          { id: ids.event(index, 2), scheduleId, actorId: supervisorId, eventType: 'CANCELLED', previousStatus: 'CONFIRMED', newStatus: 'CANCELLED', reason: session.reason ?? 'Dibatalkan.', createdAt: day(Math.min(sessionDay - 1, -1), 15) },
        );
        break;
      case 'RESCHEDULE_PROPOSED':
        events.push(
          { id: ids.event(index, 1), ...confirmed },
          {
            id: ids.event(index, 2),
            scheduleId,
            actorId: studentId,
            eventType: 'RESCHEDULE_PROPOSED',
            previousStatus: 'CONFIRMED',
            newStatus: 'RESCHEDULE_PROPOSED',
            reason: session.reason ?? null,
            oldTime: scheduledAt,
            proposedTime: proposedAt,
            createdAt: day(session.proposed!.eventDay, 16),
          },
        );
        break;
      case 'PENDING':
        break;
    }
    for (const row of events) {
      await tx.guidanceScheduleEvent.upsert({ where: { id: row.id as string }, create: row, update: {} });
    }

    if (session === firstCompleted) {
      histories.push({
        id: ids.stageHistory(2),
        thesisId: ids.thesis,
        actorId: supervisorId,
        stage: 'GUIDANCE_IN_PROGRESS',
        sourceEvent: 'FIRST_GUIDANCE_COMPLETED',
        changedAt: new Date(scheduledAt.getTime() + HOUR_MS),
      });
    }

    if (session.note) {
      const noteId = ids.note(noteIndex++);
      await tx.lecturerNote.upsert({
        where: { id: noteId },
        create: { id: noteId, thesisId: ids.thesis, authorId: supervisorId, scheduleId, content: session.note, createdAt: new Date(scheduledAt.getTime() + HOUR_MS + 10 * 60_000) },
        update: {},
      });
    }
  }

  for (const row of histories) {
    await tx.thesisStageHistory.upsert({ where: { id: row.id as string }, create: row, update: {} });
  }
}

/**
 * Mengisi database dengan data demo. Seluruh proses berjalan dalam satu transaksi.
 */
export async function seedDatabase(prisma: PrismaClient, options: SeedOptions = {}): Promise<void> {
  const demoPassword = resolveDemoPassword(options);
  const now = options.now ?? new Date();
  const day = createSeedClock(now);
  await prisma.$transaction(
    async (tx) => {
      await seedUsers(tx, demoPassword);
      await seedSubmissions(tx, day);
      await seedTheses(tx, day);
      await seedGuidance(tx, day);
      for (const scenario of SCENARIOS) {
        await seedScenario(tx, scenario, day, now);
      }
    },
    { timeout: 120_000 },
  );
}
