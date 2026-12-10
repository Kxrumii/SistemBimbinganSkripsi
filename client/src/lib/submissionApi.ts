import type { TitleSubmissionStatus } from '../types';
import { apiFetch, type ApiListMeta } from './apiClient';

/**
 * API pengajuan judul (SBS-07, api-contract §3): `/title-submissions`.
 * Dipakai halaman Pengajuan Judul (mahasiswa/admin) dan dashboard.
 */

export interface SubmissionDecision {
  id: string;
  decision: TitleSubmissionStatus;
  note: string | null;
  createdAt: string;
  /** Hanya pada detail untuk ADMIN. */
  actor?: { id: string; name: string; role: string };
}

export interface Submission {
  id: string;
  title: string;
  abstract: string | null;
  status: TitleSubmissionStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  /** Hanya untuk ADMIN. */
  student?: { id: string; name: string; email: string };
  decisions?: SubmissionDecision[];
  thesis?: { id: string; currentStage: string; status: string } | null;
}

export interface SubmissionListParams {
  q?: string;
  status?: TitleSubmissionStatus;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface SubmissionListResult {
  items: Submission[];
  meta: ApiListMeta;
}

const path = (id: string) => `/title-submissions/${encodeURIComponent(id)}`;

export async function fetchSubmissions(params: SubmissionListParams = {}): Promise<SubmissionListResult> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const suffix = search.toString();
  const response = await apiFetch<Submission[]>(`/title-submissions${suffix ? `?${suffix}` : ''}`);
  return {
    items: response.data,
    meta: response.meta ?? { page: 1, pageSize: response.data.length, totalItems: response.data.length, totalPages: 1 },
  };
}

export async function fetchSubmission(id: string): Promise<Submission> {
  return (await apiFetch<Submission>(path(id))).data;
}

export interface SubmissionInput {
  title: string;
  abstract: string;
}

export async function createSubmission(input: SubmissionInput): Promise<Submission> {
  return (await apiFetch<Submission>('/title-submissions', { method: 'POST', body: JSON.stringify(input) })).data;
}

export async function updateSubmission(id: string, input: SubmissionInput): Promise<Submission> {
  return (await apiFetch<Submission>(path(id), { method: 'PATCH', body: JSON.stringify(input) })).data;
}

export async function submitSubmission(id: string): Promise<Submission> {
  return (await apiFetch<Submission>(`${path(id)}/submit`, { method: 'POST' })).data;
}

export async function withdrawSubmission(id: string): Promise<Submission> {
  return (await apiFetch<Submission>(`${path(id)}/withdraw`, { method: 'POST', body: JSON.stringify({}) })).data;
}

export async function startSubmissionReview(id: string): Promise<Submission> {
  return (await apiFetch<Submission>(`${path(id)}/start-review`, { method: 'POST' })).data;
}

export async function reviewSubmission(
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  note: string,
): Promise<Submission> {
  return (
    await apiFetch<Submission>(`${path(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, note: note || null }),
    })
  ).data;
}

const OPEN_STATUSES: TitleSubmissionStatus[] = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'];

/**
 * Pengajuan yang sedang berjalan milik mahasiswa: draf/diajukan/ditinjau, atau
 * yang disetujui selama skripsinya belum dihentikan. `null` berarti boleh
 * mengajukan judul baru.
 */
export async function fetchActiveSubmission(): Promise<Submission | null> {
  const responses = await Promise.all(
    [...OPEN_STATUSES, 'APPROVED' as const].map((status) => fetchSubmissions({ status, pageSize: 1 })),
  );
  const found = responses.flatMap((response) => response.items);
  return (
    found.find((submission) => OPEN_STATUSES.includes(submission.status)) ??
    found.find((submission) => submission.status === 'APPROVED' && submission.thesis?.status !== 'CANCELLED') ??
    null
  );
}

/** Keputusan admin terakhir yang membawa catatan. `decisions` sudah urut terbaru dari API. */
export function latestReviewNote(submission: Submission | null | undefined): SubmissionDecision | undefined {
  return submission?.decisions?.find(
    (decision) => (decision.decision === 'APPROVED' || decision.decision === 'REJECTED') && decision.note,
  );
}

export function isOpenSubmission(submission: Submission | null | undefined): boolean {
  return Boolean(submission && OPEN_STATUSES.includes(submission.status));
}
