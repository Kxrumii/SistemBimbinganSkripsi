import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Eye, Search, X, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { ApiClientError, apiFetch } from '../../lib/apiClient';
import { fetchDashboardSummary, type SubmissionCounts } from '../../lib/monitoringApi';
import { formatDate } from '../../lib/format';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import type { TitleSubmissionStatus } from '../../types';

interface Submission {
  id: string;
  title: string;
  abstract: string | null;
  status: TitleSubmissionStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  student: {
    id: string;
    name: string;
    email: string;
  };
  decisions?: Array<{
    id: string;
    decision: TitleSubmissionStatus;
    note: string | null;
    createdAt: string;
    actor?: { id: string; name: string; role: string };
  }>;
}

type ReviewDecision = 'APPROVED' | 'REJECTED';

const STATUS_TONE: Record<TitleSubmissionStatus, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

const STATUS_OPTIONS: Array<{
  value: TitleSubmissionStatus | '';
  label: string;
}> = [
  { value: '', label: 'Semua Status' },
  ...Object.entries(SUBMISSION_STATUS_LABEL).map(([value, label]) => ({
    value: value as TitleSubmissionStatus,
    label,
  })),
];

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    // VALIDATION_ERROR membawa pesan per field yang lebih jelas bagi pengguna
    return error.details.length > 0
      ? error.details.map((detail) => detail.message).join('. ')
      : error.message;
  }

  return 'Terjadi kesalahan. Silakan coba lagi.';
}

export function AdminJudulView() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [counts, setCounts] = useState<SubmissionCounts | null>(null);

  const [selectedSubmission, setSelectedSubmission] =
    useState<Submission | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Submission | null>(null);
  const [reviewDecision, setReviewDecision] =
    useState<ReviewDecision>('APPROVED');
  const [reviewNote, setReviewNote] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadSubmissions() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();

        if (search.trim()) {
          params.set('q', search.trim());
        }

        if (statusFilter) {
          params.set('status', statusFilter);
        }

        if (fromDate) {
          params.set('from', fromDate);
        }

        if (toDate) {
          params.set('to', toDate);
        }

        params.set('page', String(page));
        params.set('pageSize', '20');

        const query = params.toString();
        const response = await apiFetch<Submission[]>(
          `/title-submissions${query ? `?${query}` : ''}`,
        );

        if (!cancelled) {
          setSubmissions(response.data);
          setTotalItems(response.meta?.totalItems ?? response.data.length);
          setTotalPages(response.meta?.totalPages ?? 1);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(getErrorMessage(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSubmissions();

    return () => {
      cancelled = true;
    };
  }, [search, statusFilter, fromDate, toDate, page, refreshKey]);

  // Ringkasan jumlah per status dihitung server dari seluruh pengajuan, bukan halaman aktif
  useEffect(() => {
    let cancelled = false;

    fetchDashboardSummary()
      .then((summary) => {
        if (!cancelled && summary.role === 'ADMIN') {
          setCounts(summary.titleSubmissions);
        }
      })
      .catch(() => {
        if (!cancelled) setCounts(null);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  function refreshSubmissions() {
    setRefreshKey((current) => current + 1);
  }

  async function handleStartReview(submission: Submission) {
    setProcessing(true);
    setError('');
    setSuccess('');

    try {
      await apiFetch<Submission>(
        `/title-submissions/${submission.id}/start-review`,
        { method: 'POST' },
      );

      setSuccess('Peninjauan pengajuan berhasil dimulai.');
      refreshSubmissions();
    } catch (actionError) {
      setError(getErrorMessage(actionError));
    } finally {
      setProcessing(false);
    }
  }

  // Detail dari endpoint tunggal memuat aktor keputusan (khusus ADMIN).
  async function openDetail(submission: Submission) {
    setSelectedSubmission(submission);

    try {
      const response = await apiFetch<Submission>(
        `/title-submissions/${submission.id}`,
      );
      setSelectedSubmission((current) =>
        current?.id === submission.id ? response.data : current,
      );
    } catch (detailError) {
      setError(getErrorMessage(detailError));
    }
  }

  function openReview(
    submission: Submission,
    decision: ReviewDecision,
  ) {
    setReviewTarget(submission);
    setReviewDecision(decision);
    setReviewNote('');
    setError('');
    setSuccess('');
  }

  async function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reviewTarget) return;

    const note = reviewNote.trim();

    if (reviewDecision === 'REJECTED' && !note) {
      setError('Catatan penolakan wajib diisi.');
      return;
    }

    setProcessing(true);
    setError('');
    setSuccess('');

    try {
      await apiFetch<Submission>(
        `/title-submissions/${reviewTarget.id}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decision: reviewDecision,
            note: note || null,
          }),
        },
      );

      setSuccess(
        reviewDecision === 'APPROVED'
          ? 'Pengajuan berhasil disetujui.'
          : 'Pengajuan berhasil ditolak.',
      );

      setReviewTarget(null);
      setReviewNote('');
      refreshSubmissions();
    } catch (reviewError) {
      setError(getErrorMessage(reviewError));
    } finally {
      setProcessing(false);
    }
  }

  const countByStatus = (status: TitleSubmissionStatus) => counts?.[status] ?? 0;

  const summaryCards = [
    {
      label: 'Menunggu Tinjauan',
      value:
        countByStatus('SUBMITTED') + countByStatus('UNDER_REVIEW'),
      className: 'text-amber-600',
    },
    {
      label: 'Disetujui',
      value: countByStatus('APPROVED'),
      className: 'text-emerald-600',
    },
    {
      label: 'Ditolak',
      value: countByStatus('REJECTED'),
      className: 'text-rose-600',
    },
  ];

  const rows = submissions.map((submission) => ({
    ...submission,
    submittedAt: submission.submittedAt
      ? formatDate(submission.submittedAt)
      : '—',
  }));

  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    {
      key: 'student',
      header: 'Mahasiswa',
      render: (row) => (
        <>
          <p className="text-sm font-semibold text-slate-900">
            {row.student.name}
          </p>
          <p className="text-xs text-slate-400">{row.student.email}</p>
          <p className="text-xs text-slate-400 font-mono">
            {row.id}
          </p>
        </>
      ),
    },
    {
      key: 'title',
      header: 'Judul',
      className: 'max-w-md wrap-anywhere',
    },
    {
      key: 'submittedAt',
      header: 'Diajukan',
      className: 'whitespace-nowrap text-slate-500',
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={SUBMISSION_STATUS_LABEL[row.status]}
          tone={STATUS_TONE[row.status]}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          {row.status === 'SUBMITTED' && (
            <Button
              size="sm"
              variant="primary"
              disabled={processing}
              onClick={() => void handleStartReview(row)}
            >
              Mulai Tinjau
            </Button>
          )}

          {row.status === 'UNDER_REVIEW' && (
            <>
              <Button
                size="sm"
                variant="primary"
                disabled={processing}
                onClick={() => openReview(row, 'APPROVED')}
              >
                <CheckCircle2 size={14} />
                Setujui
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={processing}
                onClick={() => openReview(row, 'REJECTED')}
              >
                <XCircle size={14} />
                Tolak
              </Button>
            </>
          )}

          <Button
            size="sm"
            variant="outline"
            disabled={processing}
            onClick={() => void openDetail(row)}
          >
            <Eye size={14} />
            Detail
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Manajemen Judul"
        title="Pengajuan Judul Skripsi"
        description="Tinjau pengajuan judul mahasiswa dan catat keputusan beserta alasannya."
        actions={
          <>
            <div className="relative w-full md:w-64">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={16}
              />
              <input
                type="text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                maxLength={100}
                placeholder="Cari nama atau judul..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>

            {/* lg:contents → di desktop ≥1024 filter jadi anak langsung actions (persis layout lama) */}
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto sm:overflow-x-visible sm:flex-wrap max-w-full lg:contents">
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
                className="shrink-0 appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-8 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <input
                type="date"
                aria-label="Tanggal awal pengajuan"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setPage(1);
                }}
                className="shrink-0 bg-white text-slate-700 text-sm px-4 py-2 rounded-full border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />

              <input
                type="date"
                aria-label="Tanggal akhir pengajuan"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setPage(1);
                }}
                className="shrink-0 bg-white text-slate-700 text-sm px-4 py-2 rounded-full border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {success}
        </div>
      )}

      <section>
        <p className="mb-3 text-sm text-slate-500">
          Ringkasan seluruh pengajuan
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6">
          {summaryCards.map((card) => (
            <Card key={card.label}>
              <p className="text-sm font-semibold text-slate-500">
                {card.label}
              </p>
              <h2 className={`text-3xl font-bold mt-2 ${card.className}`}>
                {card.value}
              </h2>
            </Card>
          ))}
        </div>
      </section>

      <Card title="Daftar Pengajuan" className="overflow-hidden">
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Memuat daftar pengajuan...
          </p>
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            getRowKey={(row) => row.id}
            emptyMessage="Belum ada pengajuan judul."
          />
        )}
      </Card>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-slate-600">
        <p>
          {totalItems === 0
            ? 'Belum ada data'
            : `Menampilkan ${(page - 1) * 20 + 1}–${Math.min(
                page * 20,
                totalItems,
              )} dari ${totalItems} pengajuan`}
        </p>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={loading || page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Sebelumnya
          </Button>

          <span className="px-2">
            Halaman {page} dari {totalPages}
          </span>

          <Button
            variant="outline"
            disabled={loading || page >= totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Selanjutnya
          </Button>
        </div>
      </div>

      {selectedSubmission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedSubmission(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submission-detail-title"
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="submission-detail-title"
                  className="text-xl font-bold text-slate-900"
                >
                  Detail Pengajuan
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Informasi pengajuan dan riwayat keputusan.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedSubmission(null)}
                aria-label="Tutup detail"
              >
                <X size={16} />
              </Button>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Mahasiswa
                </p>
                <p className="font-semibold text-slate-900">
                  {selectedSubmission.student.name}
                </p>
                <p className="text-sm text-slate-500">
                  {selectedSubmission.student.email}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Judul
                </p>
                <p className="font-semibold text-slate-900 wrap-anywhere">
                  {selectedSubmission.title}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Abstrak
                </p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600 wrap-anywhere">
                  {selectedSubmission.abstract || 'Abstrak belum diisi.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge
                  label={SUBMISSION_STATUS_LABEL[selectedSubmission.status]}
                  tone={STATUS_TONE[selectedSubmission.status]}
                />
                <span className="text-xs text-slate-500">
                  Dibuat {formatDate(selectedSubmission.createdAt)}
                </span>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="font-semibold text-slate-900">
                  Riwayat Keputusan
                </h3>

                {selectedSubmission.decisions?.length ? (
                  <div className="mt-3 space-y-3">
                    {selectedSubmission.decisions.map((decision) => (
                      <div
                        key={decision.id}
                        className="rounded-xl bg-slate-50 p-3"
                      >
                        <p className="text-sm font-semibold text-slate-800">
                          {SUBMISSION_STATUS_LABEL[decision.decision] ?? decision.decision}
                          {decision.actor && (
                            <span className="font-normal text-slate-500">
                              {' '}oleh {decision.actor.name}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-sm text-slate-600 whitespace-pre-line wrap-anywhere">
                          {decision.note || 'Tidak ada catatan.'}
                        </p>
                        <p className="mt-2 text-xs text-slate-400">
                          {formatDate(decision.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    Belum ada keputusan.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="review-dialog-title"
                  className="text-xl font-bold text-slate-900"
                >
                  {reviewDecision === 'APPROVED'
                    ? 'Setujui Pengajuan'
                    : 'Tolak Pengajuan'}
                </h2>
                <p className="mt-1 text-sm text-slate-500 wrap-anywhere">
                  {reviewTarget.title}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={processing}
                onClick={() => setReviewTarget(null)}
                aria-label="Tutup dialog"
              >
                <X size={16} />
              </Button>
            </div>

            <form onSubmit={handleReview} className="mt-6 space-y-4">
              <label
                htmlFor="review-note"
                className="block text-sm font-semibold text-slate-700"
              >
                Catatan {reviewDecision === 'REJECTED' ? '(Wajib)' : '(Opsional)'}
              </label>

              <textarea
                id="review-note"
                rows={4}
                maxLength={500}
                required={reviewDecision === 'REJECTED'}
                value={reviewNote}
                onChange={(event) => setReviewNote(event.target.value)}
                placeholder={
                  reviewDecision === 'REJECTED'
                    ? 'Tuliskan alasan penolakan...'
                    : 'Tambahkan catatan jika diperlukan...'
                }
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              />

              {reviewDecision === 'APPROVED' && (
                <p className="text-xs text-slate-500">
                  Persetujuan akan membuat data skripsi dan riwayat tahap awal
                  secara otomatis.
                </p>
              )}

              <div className="flex justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={processing}
                  onClick={() => setReviewTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant={reviewDecision === 'APPROVED' ? 'primary' : 'danger'}
                  disabled={
                    processing ||
                    (reviewDecision === 'REJECTED' && !reviewNote.trim())
                  }
                >
                  {processing
                    ? 'Menyimpan...'
                    : reviewDecision === 'APPROVED'
                      ? 'Konfirmasi Persetujuan'
                      : 'Konfirmasi Penolakan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}