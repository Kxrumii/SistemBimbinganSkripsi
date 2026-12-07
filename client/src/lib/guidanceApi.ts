import { apiFetch, type ApiListMeta } from './apiClient';
import type { GuidanceScheduleStatus } from '../types';

export interface GuidanceSchedule {
  id: string;
  thesisId: string;
  createdById: string;
  topic: string;
  scheduledAt: string;
  proposedAt: string | null;
  locationOrLink: string | null;
  status: GuidanceScheduleStatus;
  isOverdue: boolean;
}

export interface GuidanceScheduleListItem extends GuidanceSchedule {
  student: {
    id: string;
    name: string;
  };
}

export interface GuidanceScheduleEvent {
  id: string;
  actorId: string;
  actorName: string;
  eventType: string;
  previousStatus: string | null;
  newStatus: string | null;
  reason: string | null;
  oldTime: string | null;
  proposedTime: string | null;
  createdAt: string;
}

export interface GuidanceScheduleDetail extends GuidanceScheduleListItem {
  events: GuidanceScheduleEvent[];
}

export interface GuidanceListParams {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: GuidanceScheduleStatus;
  from?: string;
  to?: string;
}

export interface GuidanceListResult {
  data: GuidanceScheduleListItem[];
  meta: ApiListMeta;
}

export interface CreateGuidanceScheduleInput {
  topic: string;
  scheduledAt: string;
  locationOrLink?: string | null;
}

function buildQuery(params: GuidanceListParams = {}): string {
  const query = new URLSearchParams();

  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.status) query.set('status', params.status);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);

  const value = query.toString();
  return value ? `?${value}` : '';
}

function getListMeta(
  meta: ApiListMeta | undefined,
  items: GuidanceScheduleListItem[],
): ApiListMeta {
  return meta ?? {
    page: 1,
    pageSize: items.length,
    totalItems: items.length,
    totalPages: 1,
  };
}

export async function fetchGuidanceSchedules(
  params: GuidanceListParams = {},
): Promise<GuidanceListResult> {
  const response = await apiFetch<GuidanceScheduleListItem[]>(
    `/schedules${buildQuery(params)}`,
  );

  return {
    data: response.data,
    meta: getListMeta(response.meta, response.data),
  };
}

export async function fetchThesisGuidanceSchedules(
  thesisId: string,
  params: GuidanceListParams = {},
): Promise<GuidanceListResult> {
  const response = await apiFetch<GuidanceScheduleListItem[]>(
    `/theses/${encodeURIComponent(thesisId)}/schedules${buildQuery(params)}`,
  );

  return {
    data: response.data,
    meta: getListMeta(response.meta, response.data),
  };
}

export async function fetchGuidanceScheduleDetail(
  id: string,
): Promise<GuidanceScheduleDetail> {
  const response = await apiFetch<GuidanceScheduleDetail>(
    `/schedules/${encodeURIComponent(id)}`,
  );

  return response.data;
}

export async function requestGuidanceSchedule(
  thesisId: string,
  input: CreateGuidanceScheduleInput,
): Promise<GuidanceSchedule> {
  const response = await apiFetch<GuidanceSchedule>(
    `/theses/${encodeURIComponent(thesisId)}/schedules`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );

  return response.data;
}

export async function decideGuidanceSchedule(
  id: string,
  input: { action: 'CONFIRM' | 'REJECT'; reason?: string },
): Promise<GuidanceSchedule> {
  const response = await apiFetch<GuidanceSchedule>(
    `/schedules/${encodeURIComponent(id)}/decision`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );

  return response.data;
}

export async function proposeGuidanceReschedule(
  id: string,
  input: { proposedTime: string; reason?: string },
): Promise<GuidanceSchedule> {
  const response = await apiFetch<GuidanceSchedule>(
    `/schedules/${encodeURIComponent(id)}/reschedule`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );

  return response.data;
}

export async function respondGuidanceReschedule(
  id: string,
  input: { action: 'ACCEPT' | 'DECLINE' },
): Promise<GuidanceSchedule> {
  const response = await apiFetch<GuidanceSchedule>(
    `/schedules/${encodeURIComponent(id)}/reschedule-response`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );

  return response.data;
}

export async function cancelGuidanceSchedule(
  id: string,
  reason: string,
): Promise<GuidanceSchedule> {
  const response = await apiFetch<GuidanceSchedule>(
    `/schedules/${encodeURIComponent(id)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );

  return response.data;
}

export async function completeGuidanceSchedule(
  id: string,
): Promise<GuidanceSchedule> {
  const response = await apiFetch<GuidanceSchedule>(
    `/schedules/${encodeURIComponent(id)}/complete`,
    {
      method: 'POST',
    },
  );

  return response.data;
}
