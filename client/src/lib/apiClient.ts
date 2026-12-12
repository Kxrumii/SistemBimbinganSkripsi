export const API_BASE_PATH = '/api/v1';

export interface ApiListMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  /** Hanya pada response daftar (api-contract §1). */
  meta?: ApiListMeta;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    /** Hanya pada `VALIDATION_ERROR` (api-contract §1). */
    details?: ApiErrorDetail[];
  };
}

export interface HealthStatusData {
  status: string;
  service: string;
  timestamp: string;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details: ApiErrorDetail[] = []) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Token CSRF dipegang di memori saja (tanpa storage) dan diperbarui dari
 * /auth/login serta /auth/me. Request tulis menyertakan header X-CSRF-Token (CLR-003).
 */
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Dipancarkan saat request di luar `/auth/*` dibalas 401 (sesi habis/dicabut). */
export const SESSION_EXPIRED_EVENT = 'sbs:session-expired';

/**
 * Shared HTTP client anchored at /api/v1 with cookie credentials enabled.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<ApiSuccessResponse<T>> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const method = (init.method ?? 'GET').toUpperCase();
  if (!SAFE_METHODS.has(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(`${API_BASE_PATH}${normalizedPath}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessResponse<T>
    | ApiErrorResponse
    | null;

  if (response.status === 401 && !normalizedPath.startsWith('/auth/')) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }

  if (!response.ok || !payload || !payload.success) {
    const code = payload && !payload.success ? payload.error.code : 'HTTP_ERROR';
    const message =
      payload && !payload.success
        ? payload.error.message
        : `Permintaan API gagal dengan status ${response.status}`;
    const details = payload && !payload.success ? (payload.error.details ?? []) : [];
    throw new ApiClientError(response.status, code, message, details);
  }

  return payload;
}

export function fetchHealth(signal?: AbortSignal): Promise<ApiSuccessResponse<HealthStatusData>> {
  return apiFetch<HealthStatusData>('/health', { method: 'GET', signal });
}
