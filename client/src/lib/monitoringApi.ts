import type {
  GuidanceScheduleStatus,
  ProgressStep,
  ThesisStage,
  TitleSubmissionStatus,
} from '../types';
import { apiFetch, type ApiListMeta } from './apiClient';

/**
 * Lapisan API monitoring progres (SBS-11): daftar skripsi, detail, riwayat
 * tahap, penyelesaian, dan ringkasan dashboard peran. Semua berasal dari
 * endpoint server.
 */

/** `CANCELLED`: dihentikan prodi, baca-saja (DCR-001). */
export type ThesisStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface ThesisView {
  id: string;
  title: string;
  currentStage: ThesisStage;
  status: ThesisStatus;
  createdAt: string;
  updatedAt: string;
  studentId: string;
  studentName: string;
  supervisorId: string | null;
  supervisorName: string | null;
  /** CLR-009: aktivitas mahasiswa terakhir dan penanda tanpa aktivitas 30 hari (hanya ACTIVE). */
  lastActivityAt: string;
  isInactive: boolean;
  /** CLR-009: jumlah sesi bimbingan COMPLETED. */
  completedGuidanceSchedules: number;
}

interface ThesisListDto {
  id: string;
  title: string;
  currentStage: ThesisStage;
  status: ThesisStatus;
  createdAt: string;
  updatedAt: string;
  student: { id: string; name: string; email: string };
  sourceSubmission: { id: string; status: TitleSubmissionStatus; submittedAt: string | null };
  supervisor: { id: string; name: string; email: string; assignedAt: string; assignmentId: string } | null;
  lastActivityAt: string;
  isInactive: boolean;
  completedGuidanceSchedules: number;
}

function toThesisView(dto: ThesisListDto): ThesisView {
  return {
    id: dto.id,
    title: dto.title,
    currentStage: dto.currentStage,
    status: dto.status,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    studentId: dto.student.id,
    studentName: dto.student.name,
    supervisorId: dto.supervisor?.id ?? null,
    supervisorName: dto.supervisor?.name ?? null,
    lastActivityAt: dto.lastActivityAt,
    isInactive: dto.isInactive,
    completedGuidanceSchedules: dto.completedGuidanceSchedules,
  };
}

// ---------------------------------------------------------------------------
// GET /theses — daftar ter-scope + filter allowlist + pagination
// ---------------------------------------------------------------------------

export interface ThesisListParams {
  q?: string;
  stage?: ThesisStage;
  status?: ThesisStatus;
  supervisorId?: string;
  /** CLR-009: hanya skripsi ACTIVE tanpa aktivitas 30 hari. */
  inactive?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ThesisListResult {
  items: ThesisView[];
  meta: ApiListMeta;
}

export async function fetchTheses(params: ThesisListParams = {}): Promise<ThesisListResult> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.stage) search.set('stage', params.stage);
  if (params.status) search.set('status', params.status);
  if (params.supervisorId) search.set('supervisorId', params.supervisorId);
  if (params.inactive) search.set('inactive', 'true');
  if (params.page) search.set('page', String(params.page));
  if (params.pageSize) search.set('pageSize', String(params.pageSize));
  const suffix = search.toString();

  const response = await apiFetch<ThesisListDto[]>(`/theses${suffix ? `?${suffix}` : ''}`);
  const meta: ApiListMeta = response.meta ?? {
    page: 1,
    pageSize: response.data.length,
    totalItems: response.data.length,
    totalPages: 1,
  };
  return { items: response.data.map(toThesisView), meta };
}

// ---------------------------------------------------------------------------
// GET /theses/:id/stage-history
// ---------------------------------------------------------------------------

export interface StageHistoryEntry {
  stage: ProgressStep;
  sourceEvent: string;
  note: string | null;
  changedAt: string;
  actor: { id: string; name: string } | null;
}

export interface StageHistoryResult {
  thesisId: string;
  currentStage: ThesisStage;
  history: StageHistoryEntry[];
}

export async function fetchStageHistory(thesisId: string): Promise<StageHistoryResult> {
  const response = await apiFetch<StageHistoryResult>(`/theses/${thesisId}/stage-history`);
  return response.data;
}

/** Peristiwa penghentian skripsi (DCR-001). Tidak memajukan tahap. */
export const THESIS_CANCELLED_EVENT = 'THESIS_CANCELLED';

/**
 * Entri lini masa tahap. Peristiwa penghentian dikecualikan karena dicatat
 * dengan tahap saat itu; bila ikut, tanggal tahap tersebut akan tertimpa.
 */
export function toTimelineEntries(history: StageHistoryEntry[]): { step: ProgressStep; at: string }[] {
  return history
    .filter((entry) => entry.sourceEvent !== THESIS_CANCELLED_EVENT)
    .map((entry) => ({ step: entry.stage, at: entry.changedAt }));
}

/** Peristiwa penghentian terakhir (alasan di `note`), atau null bila tidak ada. */
export function findCancellation<T extends { sourceEvent: string; changedAt: string }>(history: T[]): T | null {
  return (
    history
      .filter((entry) => entry.sourceEvent === THESIS_CANCELLED_EVENT)
      .sort((a, b) => a.changedAt.localeCompare(b.changedAt))
      .at(-1) ?? null
  );
}

// ---------------------------------------------------------------------------
// GET /theses/:id — detail termasuk pembimbing aktif
// ---------------------------------------------------------------------------

export interface ThesisScheduleView {
  id: string;
  scheduledAt: string;
  topic: string;
  locationOrLink: string | null;
  status: GuidanceScheduleStatus;
  createdAt: string;
}

export interface ThesisRevisionView {
  id: string;
  versionNumber: number;
  originalFileName: string;
  fileSizeBytes: number;
  summaryOfChanges: string | null;
  uploadedAt: string;
  uploadedBy: { id: string; name: string };
}

export interface ThesisNoteView {
  id: string;
  content: string;
  createdAt: string;
  author: { id: string; name: string };
}

export interface ThesisStageHistoryRow {
  id: string;
  stage: ThesisStage;
  sourceEvent: string;
  note: string | null;
  changedAt: string;
  actor: { id: string; name: string } | null;
}

/** Jumlah total per daftar turunan; daftar di detail hanya memuat item terbaru. */
export interface ThesisDetailCounts {
  revisions: number;
  guidanceSchedules: number;
  completedGuidanceSchedules: number;
  lecturerNotes: number;
}

interface ThesisDetailDto extends ThesisListDto {
  supervisor: {
    id: string;
    name: string;
    email: string;
    identityNumber: string | null;
    assignedAt: string;
    assignmentId: string;
  } | null;
  stageHistories: ThesisStageHistoryRow[];
  revisions: ThesisRevisionView[];
  guidanceSchedules: ThesisScheduleView[];
  lecturerNotes: ThesisNoteView[];
  counts: ThesisDetailCounts;
}

export interface ThesisDetailView extends ThesisView {
  supervisorIdentityNumber: string | null;
  stageHistories: ThesisStageHistoryRow[];
  revisions: ThesisRevisionView[];
  guidanceSchedules: ThesisScheduleView[];
  lecturerNotes: ThesisNoteView[];
  counts: ThesisDetailCounts;
}

function toThesisDetail(dto: ThesisDetailDto): ThesisDetailView {
  return {
    ...toThesisView(dto),
    supervisorIdentityNumber: dto.supervisor?.identityNumber ?? null,
    stageHistories: dto.stageHistories,
    revisions: dto.revisions,
    guidanceSchedules: dto.guidanceSchedules,
    lecturerNotes: dto.lecturerNotes,
    counts: dto.counts,
  };
}

export async function fetchThesis(thesisId: string): Promise<ThesisDetailView> {
  const response = await apiFetch<ThesisDetailDto>(`/theses/${thesisId}`);
  return toThesisDetail(response.data);
}

// ---------------------------------------------------------------------------
// POST /theses/:id/complete — CLR-001, hanya DOSEN pembimbing aktif
// ---------------------------------------------------------------------------

export async function completeThesis(thesisId: string, note?: string): Promise<ThesisDetailView> {
  const response = await apiFetch<ThesisDetailDto>(`/theses/${thesisId}/complete`, {
    method: 'POST',
    body: JSON.stringify(note ? { note } : {}),
  });
  return toThesisDetail(response.data);
}

// ---------------------------------------------------------------------------
// POST /theses/:id/cancel — DCR-001, hanya ADMIN (prodi), alasan wajib
// ---------------------------------------------------------------------------

export async function cancelThesis(thesisId: string, reason: string): Promise<ThesisDetailView> {
  const response = await apiFetch<ThesisDetailDto>(`/theses/${thesisId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return toThesisDetail(response.data);
}

// ---------------------------------------------------------------------------
// GET /dashboard/summary — ringkasan peran
// ---------------------------------------------------------------------------

export type StageCounts = Record<ThesisStage, number>;
export type SubmissionCounts = Record<TitleSubmissionStatus, number>;
export type ThesisStatusCounts = Record<ThesisStatus, number>;

export interface ScheduleView {
  id: string;
  scheduledAt: string;
  topic: string;
  status: GuidanceScheduleStatus;
  thesisId: string;
  thesisTitle: string;
  studentName: string;
}

interface ScheduleDto {
  id: string;
  scheduledAt: string;
  topic: string;
  status: GuidanceScheduleStatus;
  thesis: { id: string; title: string; student: { id: string; name: string } };
}

function toScheduleView(dto: ScheduleDto): ScheduleView {
  return {
    id: dto.id,
    scheduledAt: dto.scheduledAt,
    topic: dto.topic,
    status: dto.status,
    thesisId: dto.thesis.id,
    thesisTitle: dto.thesis.title,
    studentName: dto.thesis.student.name,
  };
}

export interface AdminDashboardSummary {
  role: 'ADMIN';
  titleSubmissions: SubmissionCounts;
  theses: StageCounts;
  thesisStatuses: ThesisStatusCounts;
  inactiveTheses: number;
  upcomingSchedules: ScheduleView[];
}

export interface DosenDashboardSummary {
  role: 'DOSEN';
  activeStudents: number;
  inactiveStudents: number;
  theses: StageCounts;
  upcomingSchedules: ScheduleView[];
}

export interface MahasiswaDashboardSummary {
  role: 'MAHASISWA';
  thesis: ThesisView | null;
  upcomingSchedules: ScheduleView[];
}

export type DashboardSummary = AdminDashboardSummary | DosenDashboardSummary | MahasiswaDashboardSummary;

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const response = await apiFetch<{ role: string } & Record<string, unknown>>('/dashboard/summary');
  const data = response.data;
  const upcomingSchedules = Array.isArray(data.upcomingSchedules)
    ? (data.upcomingSchedules as ScheduleDto[]).map(toScheduleView)
    : [];

  if (data.role === 'ADMIN') {
    return {
      role: 'ADMIN',
      titleSubmissions: data.titleSubmissions as SubmissionCounts,
      theses: data.theses as StageCounts,
      thesisStatuses: data.thesisStatuses as ThesisStatusCounts,
      inactiveTheses: (data.inactiveTheses as number) ?? 0,
      upcomingSchedules,
    };
  }
  if (data.role === 'DOSEN') {
    return {
      role: 'DOSEN',
      activeStudents: data.activeStudents as number,
      inactiveStudents: (data.inactiveStudents as number) ?? 0,
      theses: data.theses as StageCounts,
      upcomingSchedules,
    };
  }
  const thesisDto = (data.thesis ?? null) as ThesisListDto | null;
  return {
    role: 'MAHASISWA',
    thesis: thesisDto ? toThesisView(thesisDto) : null,
    upcomingSchedules,
  };
}

// ---------------------------------------------------------------------------
// GET /theses/:id/guidance-card — CLR-010, scope sama dengan detail
// ---------------------------------------------------------------------------

export interface GuidanceCardSession {
  number: number;
  id: string;
  scheduledAt: string;
  topic: string;
  locationOrLink: string | null;
  completedAt: string | null;
  completedBy: { id: string; name: string } | null;
  /** Catatan tertaut sesi beserta koreksinya; `correctsNoteId` menunjuk catatan yang diralat. */
  notes: GuidanceCardNote[];
}

export interface GuidanceCardNote {
  id: string;
  content: string;
  createdAt: string;
  correctsNoteId: string | null;
  author: { id: string; name: string };
}

export interface GuidanceCard {
  thesis: { id: string; title: string; status: ThesisStatus; currentStage: ThesisStage };
  student: { id: string; name: string; identityNumber: string | null };
  supervisor: {
    id: string;
    name: string;
    identityNumber: string | null;
    assignedAt: string;
    endedAt: string | null;
    isActive: boolean;
  } | null;
  sessions: GuidanceCardSession[];
  summary: { completed: number; minimum: number; fulfilled: boolean };
  truncated: boolean;
  generatedAt: string;
}

export async function fetchGuidanceCard(thesisId: string): Promise<GuidanceCard> {
  const response = await apiFetch<GuidanceCard>(`/theses/${thesisId}/guidance-card`);
  return response.data;
}
