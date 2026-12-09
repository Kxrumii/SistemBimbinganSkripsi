import { apiFetch, type ApiListMeta } from './apiClient';

export interface LecturerNote {
  id: string;
  thesisId: string;
  authorId: string;
  content: string;
  revisionId: string | null;
  scheduleId: string | null;
  correctsNoteId: string | null;
  createdAt: string;
  author: {
    name: string;
  };
  revision: {
    id: string;
    versionNumber: number;
    originalFileName: string;
  } | null;
  schedule: {
    id: string;
    topic: string;
    scheduledAt: string;
  } | null;
  correctsNote: {
    id: string;
    content: string;
    createdAt: string;
  } | null;
}

/** Penanda singkat catatan untuk rujukan koreksi, mis. `#A1B2`. */
export function shortNoteId(id: string): string {
  return `#${id.slice(-4).toUpperCase()}`;
}

export interface LecturerNoteListResult {
  data: LecturerNote[];
  meta: ApiListMeta;
}

export interface LecturerNoteListParams {
  page?: number;
  pageSize?: number;
  from?: string;
  to?: string;
}

export interface CreateLecturerNoteInput {
  content: string;
  revisionId?: string;
  scheduleId?: string;
  correctsNoteId?: string;
}

function buildQuery(params: LecturerNoteListParams = {}): string {
  const query = new URLSearchParams();

  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);

  const value = query.toString();
  return value ? `?${value}` : '';
}

export async function fetchThesisLecturerNotes(
  thesisId: string,
  params: LecturerNoteListParams = {},
): Promise<LecturerNoteListResult> {
  const response = await apiFetch<LecturerNote[]>(
    `/theses/${encodeURIComponent(thesisId)}/notes${buildQuery(params)}`,
  );

  return {
    data: response.data,
    meta: response.meta ?? {
      page: 1,
      pageSize: response.data.length,
      totalItems: response.data.length,
      totalPages: 1,
    },
  };
}

export async function createLecturerNote(
  thesisId: string,
  input: CreateLecturerNoteInput,
): Promise<LecturerNote> {
  const response = await apiFetch<LecturerNote>(
    `/theses/${encodeURIComponent(thesisId)}/notes`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );

  return response.data;
}
