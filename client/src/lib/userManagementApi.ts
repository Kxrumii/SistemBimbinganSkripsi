import type { UserRole } from '../types';
import { ApiClientError, apiFetch, type ApiListMeta } from './apiClient';

/**
 * API kelola pengguna dan pembimbing (SBS-06): `/users` (api-contract §2) dan
 * penetapan pembimbing `/theses/:id/supervisor-assignment(s)` (api-contract §4).
 * Daftar skripsi memakai `fetchTheses` dari `monitoringApi`.
 */

export type { UserRole };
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

export interface SupervisorAssignment {
  id: string;
  thesisId: string;
  assignedAt: string;
  endedAt: string | null;
  /** Hanya untuk ADMIN. */
  endReason?: string | null;
  supervisor: { id: string; name: string; email: string };
  /** Hanya untuk ADMIN. */
  assignedBy?: { id: string; name: string };
}

export interface UserListResult {
  items: ManagedUser[];
  meta: ApiListMeta;
}

export function errorMessage(error: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

/** Pesan per field dari `VALIDATION_ERROR` (`details`). */
export function fieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (error instanceof ApiClientError) {
    for (const detail of error.details) {
      if (!(detail.field in result)) result[detail.field] = detail.message;
    }
  }
  return result;
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

const userPath = (id: string) => `/users/${encodeURIComponent(id)}`;
const thesisPath = (id: string) => `/theses/${encodeURIComponent(id)}`;

// --- Pengguna (api-contract §2) --------------------------------------------

export interface UserListParams {
  q?: string;
  role?: UserRole;
  status?: UserStatus;
  page?: number;
  pageSize?: number;
}

export async function fetchUsers(params: UserListParams = {}): Promise<UserListResult> {
  const res = await apiFetch<ManagedUser[]>(`/users${toQuery({ ...params })}`);
  return {
    items: res.data,
    meta: res.meta ?? { page: 1, pageSize: res.data.length, totalItems: res.data.length, totalPages: 1 },
  };
}

export interface CreateUserInput {
  name: string;
  email: string;
  identityNumber: string | null;
  password: string;
  role: UserRole;
}

export type UpdateUserInput = Partial<CreateUserInput>;

export async function createUser(body: CreateUserInput): Promise<ManagedUser> {
  const res = await apiFetch<ManagedUser>('/users', { method: 'POST', body: JSON.stringify(body) });
  return res.data;
}

export async function updateUser(id: string, body: UpdateUserInput): Promise<ManagedUser> {
  const res = await apiFetch<ManagedUser>(userPath(id), { method: 'PATCH', body: JSON.stringify(body) });
  return res.data;
}

/** `DELETE /users/:id` menonaktifkan akun dan mencabut sesinya, baris tidak dihapus. */
export async function deactivateUser(id: string): Promise<ManagedUser> {
  const res = await apiFetch<ManagedUser>(userPath(id), { method: 'DELETE' });
  return res.data;
}

// --- Pembimbing (api-contract §4) ------------------------------------------

/** ADMIN menerima seluruh riwayat; DOSEN dan MAHASISWA hanya assignment aktif. */
export async function fetchAssignments(thesisId: string): Promise<SupervisorAssignment[]> {
  const res = await apiFetch<SupervisorAssignment[]>(`${thesisPath(thesisId)}/supervisor-assignments`);
  return res.data;
}

export interface AssignSupervisorInput {
  supervisorId: string;
  endReason?: string;
}

export async function assignSupervisor(thesisId: string, body: AssignSupervisorInput): Promise<void> {
  await apiFetch(`${thesisPath(thesisId)}/supervisor-assignment`, { method: 'PATCH', body: JSON.stringify(body) });
}
