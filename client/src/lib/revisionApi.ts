import { API_BASE_PATH, ApiClientError, apiFetch, type ApiErrorResponse, type ApiListMeta } from './apiClient';

/** Metadata versi berkas revisi (api-contract §6, tanpa `storedFileName`). */
export interface RevisionItem {
  id: string;
  thesisId: string;
  uploadedById: string;
  versionNumber: number;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  summaryOfChanges: string | null;
  uploadedAt: string;
}

export interface RevisionListParams {
  page?: number;
  pageSize?: number;
  /** ISO-8601 (tanggal saja atau waktu lengkap), menyaring `uploadedAt`. */
  from?: string;
  to?: string;
}

export interface RevisionListResult {
  data: RevisionItem[];
  meta: ApiListMeta;
}

/** Batas yang sama dengan server (ADR-011). Server tetap memvalidasi ulang. */
export const REVISION_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const REVISION_ALLOWED_EXTENSIONS = ['.pdf', '.docx'] as const;
export const REVISION_ACCEPT =
  '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const REVISION_SUMMARY_MAX = 2000;

function buildQuery(params: RevisionListParams): string {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const value = query.toString();
  return value ? `?${value}` : '';
}

export async function fetchThesisRevisions(
  thesisId: string,
  params: RevisionListParams = {},
): Promise<RevisionListResult> {
  const response = await apiFetch<RevisionItem[]>(
    `/theses/${encodeURIComponent(thesisId)}/revisions${buildQuery(params)}`,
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

export async function uploadRevision(
  thesisId: string,
  file: File,
  summaryOfChanges: string,
): Promise<RevisionItem> {
  const formData = new FormData();
  formData.append('file', file);
  if (summaryOfChanges.trim()) formData.append('summaryOfChanges', summaryOfChanges.trim());

  const response = await apiFetch<RevisionItem>(
    `/theses/${encodeURIComponent(thesisId)}/revisions`,
    { method: 'POST', body: formData },
  );

  return response.data;
}

/** Pemeriksaan awal di browser agar pengguna langsung mendapat pesan yang jelas. */
export function checkRevisionFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  if (!REVISION_ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
    return 'Hanya berkas .pdf dan .docx yang dapat diunggah.';
  }
  if (file.size === 0) {
    return 'Berkas kosong tidak dapat diunggah.';
  }
  if (file.size > REVISION_MAX_FILE_BYTES) {
    return 'Ukuran berkas melebihi batas 10 MB.';
  }
  return null;
}

/** Mengambil nama berkas dari `filename*` (UTF-8) lalu `filename`, sesuai RFC 6266. */
function fileNameFromDisposition(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;

  const extended = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (extended) {
    try {
      return decodeURIComponent(extended[1]!.trim());
    } catch {
      // Nilai rusak: lanjut ke `filename` biasa.
    }
  }

  const plain = /filename="([^"]*)"/i.exec(disposition);
  return plain?.[1] || fallback;
}

/** Mengunduh berkas revisi lewat endpoint terotorisasi lalu menyimpannya di perangkat. */
export async function downloadRevision(revision: Pick<RevisionItem, 'id' | 'originalFileName'>): Promise<void> {
  const response = await fetch(
    `${API_BASE_PATH}/revisions/${encodeURIComponent(revision.id)}/download`,
    { credentials: 'include', headers: { Accept: '*/*' } },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiErrorResponse | null;
    throw new ApiClientError(
      response.status,
      payload?.error?.code ?? 'HTTP_ERROR',
      payload?.error?.message ?? `Unduhan gagal dengan status ${response.status}.`,
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileNameFromDisposition(
    response.headers.get('Content-Disposition'),
    revision.originalFileName,
  );
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Dicabut setelah klik diproses agar unduhan tidak terputus di sebagian browser.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
