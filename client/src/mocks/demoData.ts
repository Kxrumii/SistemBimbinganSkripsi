import type {
  GuidanceScheduleStatus,
  ProgressStep,
  ThesisStage,
  TitleSubmissionStatus,
  User,
} from '../types';

/**
 * Data contoh frontend. Isinya mengikuti skenario `mhs1` pada seed server
 * (`server/src/database/seed.ts`) dan field di `database/erd.md`.
 *
 * Modul ini hanya untuk mode demo. Saat API SBS-06 sampai SBS-11 tersedia,
 * ganti pemakaian konstanta di sini dengan hasil query server.
 */

const seedId = (suffix: number): string =>
  `00000000-0000-4000-8000-${suffix.toString().padStart(12, '0')}`;

export const DEMO_IDS = {
  users: {
    admin: seedId(1),
    dosen1: seedId(11),
    dosen2: seedId(12),
    dosen3: seedId(13),
    mhs1: seedId(21),
    mhs2: seedId(22),
    mhs3: seedId(23),
    mhs4: seedId(24),
    mhs5: seedId(25),
  },
  submissions: {
    mhs1Approved: seedId(101),
    mhs2UnderReview: seedId(102),
    mhs3Rejected: seedId(103),
    mhs3Draft: seedId(104),
    mhs4Approved: seedId(105),
    mhs5Approved: seedId(106),
  },
  theses: {
    mhs1: seedId(301),
    mhs4: seedId(302),
    mhs5: seedId(303),
  },
  schedules: {
    mhs1Completed: seedId(601),
    mhs1Confirmed: seedId(602),
  },
  notes: {
    mhs1First: seedId(801),
    mhs1Correction: seedId(802),
  },
} as const;

export interface DemoUser extends User {
  identityNumber: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: DEMO_IDS.users.admin,
    name: 'Admin Prodi',
    email: 'admin@seed.example.test',
    identityNumber: null,
    role: 'ADMIN',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.dosen1,
    name: 'Dr. Rina Kusuma',
    email: 'dosen1@seed.example.test',
    identityNumber: 'NIDN-SEED-001',
    role: 'DOSEN',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.dosen2,
    name: 'Budi Santoso, M.Kom.',
    email: 'dosen2@seed.example.test',
    identityNumber: 'NIDN-SEED-002',
    role: 'DOSEN',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.dosen3,
    name: 'Sari Lestari, M.T.',
    email: 'dosen3@seed.example.test',
    identityNumber: 'NIDN-SEED-003',
    role: 'DOSEN',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.mhs1,
    name: 'Andi Pratama',
    email: 'mhs1@seed.example.test',
    identityNumber: 'NIM-SEED-001',
    role: 'MAHASISWA',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.mhs2,
    name: 'Bunga Citra',
    email: 'mhs2@seed.example.test',
    identityNumber: 'NIM-SEED-002',
    role: 'MAHASISWA',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.mhs3,
    name: 'Cahyo Nugroho',
    email: 'mhs3@seed.example.test',
    identityNumber: 'NIM-SEED-003',
    role: 'MAHASISWA',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.mhs4,
    name: 'Dewi Anggraini',
    email: 'mhs4@seed.example.test',
    identityNumber: 'NIM-SEED-004',
    role: 'MAHASISWA',
    status: 'ACTIVE',
  },
  {
    id: DEMO_IDS.users.mhs5,
    name: 'Eko Saputra',
    email: 'mhs5@seed.example.test',
    identityNumber: 'NIM-SEED-005',
    role: 'MAHASISWA',
    status: 'ACTIVE',
  },
];

const LOGIN_EMAILS = new Set([
  'admin@seed.example.test',
  'dosen1@seed.example.test',
  'mhs1@seed.example.test',
]);

/** Akun yang dapat dipakai pada form login tiruan. */
export const DEMO_ACCOUNTS: User[] = DEMO_USERS.filter((user) => LOGIN_EMAILS.has(user.email)).map(
  ({ id, name, email, role }) => ({ id, name, email, role }),
);

export function getDemoUser(id: string): DemoUser | undefined {
  return DEMO_USERS.find((user) => user.id === id);
}

export interface DemoTitleSubmission {
  id: string;
  studentId: string;
  studentName: string;
  title: string;
  abstract: string | null;
  status: TitleSubmissionStatus;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const DEMO_TITLE_SUBMISSIONS: DemoTitleSubmission[] = [
  {
    id: DEMO_IDS.submissions.mhs1Approved,
    studentId: DEMO_IDS.users.mhs1,
    studentName: 'Andi Pratama',
    title: 'Sistem Rekomendasi Mata Kuliah Pilihan Berbasis Collaborative Filtering',
    abstract:
      'Rancangan sistem rekomendasi mata kuliah pilihan memakai data nilai mahasiswa sintetis.',
    status: 'APPROVED',
    submittedAt: '2026-09-01T02:00:00.000Z',
    createdAt: '2026-09-01T02:00:00.000Z',
    updatedAt: '2026-09-05T02:00:00.000Z',
  },
  {
    id: DEMO_IDS.submissions.mhs2UnderReview,
    studentId: DEMO_IDS.users.mhs2,
    studentName: 'Bunga Citra',
    title: 'Aplikasi Pemantauan Kualitas Air Kolam Ikan Berbasis IoT',
    abstract: 'Purwarupa pemantauan pH dan suhu air dengan sensor dan dashboard web.',
    status: 'UNDER_REVIEW',
    submittedAt: '2026-11-20T03:00:00.000Z',
    createdAt: '2026-11-20T03:00:00.000Z',
    updatedAt: '2026-11-21T03:00:00.000Z',
  },
  {
    id: DEMO_IDS.submissions.mhs3Rejected,
    studentId: DEMO_IDS.users.mhs3,
    studentName: 'Cahyo Nugroho',
    title: 'Website Profil Sekolah',
    abstract: null,
    status: 'REJECTED',
    submittedAt: '2026-10-05T04:00:00.000Z',
    createdAt: '2026-10-05T04:00:00.000Z',
    updatedAt: '2026-10-08T02:00:00.000Z',
  },
  {
    id: DEMO_IDS.submissions.mhs3Draft,
    studentId: DEMO_IDS.users.mhs3,
    studentName: 'Cahyo Nugroho',
    title: 'Sistem Informasi Inventaris Laboratorium dengan Pelacakan QR Code',
    abstract: 'Pengajuan ulang setelah judul sebelumnya ditolak.',
    status: 'DRAFT',
    submittedAt: null,
    createdAt: '2026-10-10T02:00:00.000Z',
    updatedAt: '2026-10-10T02:00:00.000Z',
  },
  {
    id: DEMO_IDS.submissions.mhs4Approved,
    studentId: DEMO_IDS.users.mhs4,
    studentName: 'Dewi Anggraini',
    title: 'Analisis Sentimen Ulasan Aplikasi Transportasi Daring Menggunakan Naive Bayes',
    abstract: 'Klasifikasi sentimen ulasan pengguna dengan dataset sintetis.',
    status: 'APPROVED',
    submittedAt: '2026-11-10T02:00:00.000Z',
    createdAt: '2026-11-10T02:00:00.000Z',
    updatedAt: '2026-11-12T02:00:00.000Z',
  },
  {
    id: DEMO_IDS.submissions.mhs5Approved,
    studentId: DEMO_IDS.users.mhs5,
    studentName: 'Eko Saputra',
    title: 'Sistem Penjadwalan Ruang Kuliah Menggunakan Algoritma Genetika',
    abstract: 'Optimasi penjadwalan ruang kuliah untuk mengurangi bentrok jadwal.',
    status: 'APPROVED',
    submittedAt: '2026-09-15T02:00:00.000Z',
    createdAt: '2026-09-15T02:00:00.000Z',
    updatedAt: '2026-09-18T02:00:00.000Z',
  },
];

export interface DemoThesis {
  id: string;
  sourceSubmissionId: string;
  studentId: string;
  studentName: string;
  title: string;
  currentStage: ThesisStage;
  status: 'ACTIVE' | 'COMPLETED';
  supervisorId: string | null;
  supervisorName: string | null;
}

export const DEMO_THESES: DemoThesis[] = [
  {
    id: DEMO_IDS.theses.mhs1,
    sourceSubmissionId: DEMO_IDS.submissions.mhs1Approved,
    studentId: DEMO_IDS.users.mhs1,
    studentName: 'Andi Pratama',
    title: 'Sistem Rekomendasi Mata Kuliah Pilihan Berbasis Collaborative Filtering',
    currentStage: 'GUIDANCE_IN_PROGRESS',
    status: 'ACTIVE',
    supervisorId: DEMO_IDS.users.dosen1,
    supervisorName: 'Dr. Rina Kusuma',
  },
  {
    id: DEMO_IDS.theses.mhs4,
    sourceSubmissionId: DEMO_IDS.submissions.mhs4Approved,
    studentId: DEMO_IDS.users.mhs4,
    studentName: 'Dewi Anggraini',
    title: 'Analisis Sentimen Ulasan Aplikasi Transportasi Daring Menggunakan Naive Bayes',
    currentStage: 'TITLE_APPROVED',
    status: 'ACTIVE',
    supervisorId: null,
    supervisorName: null,
  },
  {
    id: DEMO_IDS.theses.mhs5,
    sourceSubmissionId: DEMO_IDS.submissions.mhs5Approved,
    studentId: DEMO_IDS.users.mhs5,
    studentName: 'Eko Saputra',
    title: 'Sistem Penjadwalan Ruang Kuliah Menggunakan Algoritma Genetika',
    currentStage: 'SUPERVISOR_ASSIGNED',
    status: 'ACTIVE',
    supervisorId: DEMO_IDS.users.dosen3,
    supervisorName: 'Sari Lestari, M.T.',
  },
];

export const DEMO_THESIS = DEMO_THESES[0];

export interface DemoStageHistoryEntry {
  step: ProgressStep;
  at: string;
}

export const DEMO_STAGE_HISTORY: DemoStageHistoryEntry[] = [
  { step: 'TITLE_SUBMITTED', at: '2026-09-01T02:00:00.000Z' },
  { step: 'TITLE_APPROVED', at: '2026-09-05T02:00:00.000Z' },
  { step: 'SUPERVISOR_ASSIGNED', at: '2026-09-08T02:00:00.000Z' },
  { step: 'GUIDANCE_IN_PROGRESS', at: '2026-10-01T04:00:00.000Z' },
];

export interface DemoSchedule {
  id: string;
  thesisId: string;
  createdById: string;
  studentName: string;
  supervisorName: string;
  scheduledAt: string;
  proposedAt: string | null;
  topic: string;
  locationOrLink: string | null;
  status: GuidanceScheduleStatus;
  createdAt: string;
  updatedAt: string;
}

export const DEMO_SCHEDULES: DemoSchedule[] = [
  {
    id: DEMO_IDS.schedules.mhs1Completed,
    thesisId: DEMO_IDS.theses.mhs1,
    createdById: DEMO_IDS.users.mhs1,
    studentName: 'Andi Pratama',
    supervisorName: 'Dr. Rina Kusuma',
    scheduledAt: '2026-10-01T03:00:00.000Z',
    proposedAt: null,
    topic: 'Pembahasan rumusan masalah dan batasan data',
    locationOrLink: 'Ruang Dosen Gedung A',
    status: 'COMPLETED',
    createdAt: '2026-09-25T02:00:00.000Z',
    updatedAt: '2026-10-01T04:00:00.000Z',
  },
  {
    id: DEMO_IDS.schedules.mhs1Confirmed,
    thesisId: DEMO_IDS.theses.mhs1,
    createdById: DEMO_IDS.users.mhs1,
    studentName: 'Andi Pratama',
    supervisorName: 'Dr. Rina Kusuma',
    scheduledAt: '2026-12-10T03:00:00.000Z',
    proposedAt: null,
    topic: 'Pembahasan rancangan metode penelitian',
    locationOrLink: 'https://meet.example.test/bimbingan-mhs1',
    status: 'CONFIRMED',
    createdAt: '2026-11-25T02:00:00.000Z',
    updatedAt: '2026-11-26T02:00:00.000Z',
  },
];

export interface DemoRevision {
  id: string;
  thesisId: string;
  uploadedById: string;
  studentName: string;
  versionNumber: number;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  summaryOfChanges: string | null;
  uploadedAt: string;
}

export const DEMO_REVISIONS: DemoRevision[] = [
  {
    id: 'demo-revision-1',
    thesisId: DEMO_IDS.theses.mhs1,
    uploadedById: DEMO_IDS.users.mhs1,
    studentName: 'Andi Pratama',
    versionNumber: 1,
    originalFileName: 'proposal-v1.pdf',
    storedFileName: 'demo-stored-proposal-v1.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 1_250_000,
    summaryOfChanges: 'Draf awal proposal skripsi.',
    uploadedAt: '2026-10-05T02:00:00.000Z',
  },
  {
    id: 'demo-revision-2',
    thesisId: DEMO_IDS.theses.mhs1,
    uploadedById: DEMO_IDS.users.mhs1,
    studentName: 'Andi Pratama',
    versionNumber: 2,
    originalFileName: 'proposal-v2.pdf',
    storedFileName: 'demo-stored-proposal-v2.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 1_480_000,
    summaryOfChanges: 'Perbaikan rumusan masalah dan batasan data.',
    uploadedAt: '2026-10-20T02:00:00.000Z',
  },
];

export interface DemoLecturerNote {
  id: string;
  thesisId: string;
  authorId: string;
  authorName: string;
  revisionId: string | null;
  scheduleId: string | null;
  correctsNoteId: string | null;
  content: string;
  createdAt: string;
}

export const DEMO_NOTES: DemoLecturerNote[] = [
  {
    id: DEMO_IDS.notes.mhs1First,
    thesisId: DEMO_IDS.theses.mhs1,
    authorId: DEMO_IDS.users.dosen1,
    authorName: 'Dr. Rina Kusuma',
    revisionId: null,
    scheduleId: DEMO_IDS.schedules.mhs1Completed,
    correctsNoteId: null,
    content:
      'Rumusan masalah sudah cukup jelas. Tambahkan batasan data yang dipakai pada subbab Batasan Masalah.',
    createdAt: '2026-10-01T04:10:00.000Z',
  },
  {
    id: DEMO_IDS.notes.mhs1Correction,
    thesisId: DEMO_IDS.theses.mhs1,
    authorId: DEMO_IDS.users.dosen1,
    authorName: 'Dr. Rina Kusuma',
    revisionId: null,
    scheduleId: null,
    correctsNoteId: DEMO_IDS.notes.mhs1First,
    content:
      'Koreksi: batasan data ditulis di subbab Batasan Masalah, bukan di Rumusan Masalah.',
    createdAt: '2026-10-02T02:00:00.000Z',
  },
];

export type DemoActivityType = 'judul' | 'jadwal' | 'revisi' | 'catatan';

export interface DemoActivity {
  id: string;
  type: DemoActivityType;
  title: string;
  actorName: string;
  occurredAt: string;
  description: string;
}

export const DEMO_ACTIVITIES: DemoActivity[] = [
  {
    id: 'demo-activity-note-2',
    type: 'catatan',
    title: 'Catatan koreksi ditambahkan',
    actorName: 'Dr. Rina Kusuma',
    occurredAt: '2026-10-02T02:00:00.000Z',
    description:
      'Koreksi: batasan data ditulis di subbab Batasan Masalah, bukan di Rumusan Masalah.',
  },
  {
    id: 'demo-activity-revision-2',
    type: 'revisi',
    title: 'Berkas revisi Versi 2 diunggah',
    actorName: 'Andi Pratama',
    occurredAt: '2026-10-20T02:00:00.000Z',
    description:
      'proposal-v2.pdf (1,5 MB). Perbaikan rumusan masalah dan batasan data.',
  },
  {
    id: 'demo-activity-schedule-confirmed',
    type: 'jadwal',
    title: 'Jadwal bimbingan dikonfirmasi',
    actorName: 'Dr. Rina Kusuma',
    occurredAt: '2026-11-26T02:00:00.000Z',
    description:
      'Pertemuan daring pada 10 Desember 2026 pukul 10.00 WIB untuk membahas rancangan metode penelitian.',
  },
  {
    id: 'demo-activity-note-1',
    type: 'catatan',
    title: 'Catatan sesi bimbingan ditambahkan',
    actorName: 'Dr. Rina Kusuma',
    occurredAt: '2026-10-01T04:10:00.000Z',
    description:
      'Rumusan masalah sudah cukup jelas. Tambahkan batasan data yang dipakai pada subbab Batasan Masalah.',
  },
  {
    id: 'demo-activity-schedule-completed',
    type: 'jadwal',
    title: 'Jadwal bimbingan selesai',
    actorName: 'Dr. Rina Kusuma',
    occurredAt: '2026-10-01T04:00:00.000Z',
    description: 'Sesi tatap muka di Ruang Dosen Gedung A telah selesai.',
  },
  {
    id: 'demo-activity-revision-1',
    type: 'revisi',
    title: 'Berkas revisi Versi 1 diunggah',
    actorName: 'Andi Pratama',
    occurredAt: '2026-10-05T02:00:00.000Z',
    description: 'proposal-v1.pdf (1,3 MB). Draf awal proposal skripsi.',
  },
  {
    id: 'demo-activity-title-approved',
    type: 'judul',
    title: 'Judul skripsi disetujui',
    actorName: 'Admin Prodi',
    occurredAt: '2026-09-05T02:00:00.000Z',
    description:
      'Judul disetujui dan pembimbing utama ditetapkan pada 8 September 2026.',
  },
];
