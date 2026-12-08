import { ApiClientError, apiFetch, type ApiListMeta } from './apiClient';

export type UserRole = 'ADMIN' | 'DOSEN' | 'MAHASISWA';
export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  identityNumber: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PersonRef {
  id: string;
  name: string;
  email?: string;
}

export interface ThesisRow {
  id: string;
  title: string;
  currentStage: string;
  status: string;
  student: PersonRef;
  supervisor: PersonRef | null;
}

export interface SupervisorAssignment {
  id: string;
  thesisId: string;
  assignedAt: string;
  endedAt: string | null;
  endReason?: string | null;
  supervisor: PersonRef;
  assignedBy?: { id: string; name: string };
}

export interface ListResult<T> {
  items: T[];
  meta: ApiListMeta | null;
}

export const ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'Admin',
  DOSEN: 'Dosen',
  MAHASISWA: 'Mahasiswa',
};

const STAGE_LABEL: Record<string, string> = {
  TITLE_APPROVED: 'Judul Disetujui',
  SUPERVISOR_ASSIGNED: 'Pembimbing Ditetapkan',
  GUIDANCE_IN_PROGRESS: 'Bimbingan Berjalan',
  REVISION_IN_PROGRESS: 'Revisi Berjalan',
  COMPLETED: 'Selesai',
};

const THESIS_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Aktif',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dihentikan',
};

export const stageLabel = (code: string): string => STAGE_LABEL[code] ?? (code || '-');
export const thesisStatusLabel = (code: string): string => THESIS_STATUS_LABEL[code] ?? (code || '-');

// ---------------------------------------------------------------------------
// Pesan error dan format
// ---------------------------------------------------------------------------

export function errorMessage(error: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

/** Pesan per field dari VALIDATION_ERROR (details). */
export function fieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (error instanceof ApiClientError) {
    for (const detail of error.details) {
      if (!(detail.field in result)) result[detail.field] = detail.message;
    }
  }
  return result;
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

// ---------------------------------------------------------------------------
// Pengguna (api-contract §2)
// ---------------------------------------------------------------------------

export interface UserListParams {
  q?: string;
  role?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export async function fetchUsers(params: UserListParams, signal?: AbortSignal): Promise<ListResult<ManagedUser>> {
  const res = await apiFetch<ManagedUser[]>(`/users${toQuery({ ...params })}`, { signal });
  return { items: res.data, meta: res.meta ?? null };
}

export interface CreateUserInput {
  name: string;
  email: string;
  identityNumber: string | null;
  password: string;
  role: UserRole;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  identityNumber?: string | null;
  password?: string;
  role?: UserRole;
}

export async function createUser(body: CreateUserInput): Promise<ManagedUser> {
  const res = await apiFetch<ManagedUser>('/users', { method: 'POST', body: JSON.stringify(body) });
  return res.data;
}

export async function updateUser(id: string, body: UpdateUserInput): Promise<ManagedUser> {
  const res = await apiFetch<ManagedUser>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  return res.data;
}

/** DELETE /users/:id = menonaktifkan akun (bukan menghapus baris). */
export async function deactivateUser(id: string): Promise<ManagedUser> {
  const res = await apiFetch<ManagedUser>(`/users/${id}`, { method: 'DELETE' });
  return res.data;
}

// ---------------------------------------------------------------------------
// Skripsi dan pembimbing (api-contract §4)
// ---------------------------------------------------------------------------

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null;
const str = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

function person(value: unknown): PersonRef | null {
  if (!isRec(value)) return null;
  const id = str(value['id']);
  if (!id) return null;
  const email = value['email'];
  return { id, name: str(value['name'], '-'), ...(typeof email === 'string' ? { email } : {}) };
}

/**
 * Satu-satunya tempat yang menebak bentuk item GET /theses.
 * Kalau nama field di backend berbeda, ubah di sini saja.
 */
export function toThesisRow(raw: unknown): ThesisRow {
  const row: Rec = isRec(raw) ? raw : {};
  const assignments = Array.isArray(row['supervisorAssignments']) ? row['supervisorAssignments'] : [];
  const first = assignments.find(isRec);
  return {
    id: str(row['id']),
    title: str(row['title'], '-'),
    currentStage: str(row['currentStage']),
    status: str(row['status']),
    student: person(row['student']) ?? { id: '', name: '-' },
    supervisor:
      person(row['supervisor']) ?? person(row['activeSupervisor']) ?? (first ? person(first['supervisor']) : null),
  };
}

export interface ThesisListParams {
  q?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export async function fetchTheses(params: ThesisListParams, signal?: AbortSignal): Promise<ListResult<ThesisRow>> {
  const res = await apiFetch<unknown[]>(`/theses${toQuery({ ...params })}`, { signal });
  return { items: res.data.map(toThesisRow), meta: res.meta ?? null };
}

export async function fetchAssignments(thesisId: string, signal?: AbortSignal): Promise<SupervisorAssignment[]> {
  const res = await apiFetch<SupervisorAssignment[]>(`/theses/${thesisId}/supervisor-assignments`, { signal });
  return res.data;
}

export interface AssignSupervisorInput {
  supervisorId: string;
  endReason?: string;
}

export async function assignSupervisor(thesisId: string, body: AssignSupervisorInput): Promise<void> {
  await apiFetch(`/theses/${thesisId}/supervisor-assignment`, { method: 'PATCH', body: JSON.stringify(body) });
}