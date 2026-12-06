import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Calendar, Plus, Search, Send, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/FormField';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { ApiClientError, apiFetch } from '../../lib/apiClient';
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
  decisions?: Array<{
    id: string;
    decision: TitleSubmissionStatus;
    note: string | null;
    createdAt: string;
  }>;
  thesis?: {
    id: string;
    currentStage: string;
    status: string;
  } | null;
}

const STATUS_TONE: Record<TitleSubmissionStatus, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

/** Keputusan admin terakhir yang membawa catatan (UC-12). `decisions` sudah urut terbaru dari API. */
function latestReviewNote(submission: Submission | undefined | null) {
  return submission?.decisions?.find(
    (decision) =>
      (decision.decision === 'APPROVED' || decision.decision === 'REJECTED') &&
      decision.note,
  );
}

// Kelas ditulis lengkap agar terdeteksi Tailwind saat build.
const CLAMP_CLASS = { 2: 'line-clamp-2', 4: 'line-clamp-4' } as const;

/**
 * Catatan admin (maks. 500 karakter) dipotong beberapa baris dan dapat dibuka penuh.
 * Tombol hanya muncul bila teks memang terpotong pada lebar saat ini.
 */
function ClampedNote({
  note,
  lines,
  className = '',
}: {
  note: string | null | undefined;
  lines: keyof typeof CLAMP_CLASS;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || expanded) return;

    const measure = () =>
      setOverflowing(element.scrollHeight > element.clientHeight + 1);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [note, expanded]);

  if (!note) return <span>—</span>;

  return (
    <div>
      <p
        ref={textRef}
        className={`whitespace-pre-line wrap-anywhere ${className} ${expanded ? '' : CLAMP_CLASS[lines]}`}
      >
        {note}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-1 text-xs font-semibold text-primary hover:underline"
        >
          {expanded ? 'Sembunyikan' : 'Selengkapnya'}
        </button>
      )}
    </div>
  );
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    // VALIDATION_ERROR membawa pesan per field yang lebih jelas bagi pengguna
    return error.details.length > 0
      ? error.details.map((detail) => detail.message).join('. ')
      : error.message;
  }

  return 'Terjadi kesalahan. Silakan coba lagi.';
}

export function MahasiswaJudulView() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [activeSubmission, setActiveSubmission] =
    useState<Submission | null>(null);
  const [activeLoading, setActiveLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState('');
  // Error pemuatan dipisah agar reload setelah aksi gagal tidak menghapus pesan aksi.
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);

// Memuat riwayat pengajuan sesuai pencarian.
useEffect(() => {
  let cancelled = false;

  async function loadSubmissions() {
    setLoading(true);
    setLoadError('');

    try {
      const params = new URLSearchParams({
        page: '1',
        pageSize: '100',
      });

      if (search.trim()) {
        params.set('q', search.trim());
      }

      const response = await apiFetch<Submission[]>(
        `/title-submissions?${params.toString()}`,
      );

      if (!cancelled) {
        setSubmissions(response.data);
      }
    } catch (fetchError) {
      if (!cancelled) {
        setLoadError(getErrorMessage(fetchError));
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
}, [search, refreshKey]);

// Memeriksa pengajuan aktif tanpa dipengaruhi pencarian riwayat.
useEffect(() => {
  let cancelled = false;

  async function loadActiveSubmission() {
    setActiveLoading(true);

    try {
      const statuses: TitleSubmissionStatus[] = [
        'DRAFT',
        'SUBMITTED',
        'UNDER_REVIEW',
        'APPROVED',
      ];

      const responses = await Promise.all(
        statuses.map((status) => {
          const params = new URLSearchParams({
            status,
            page: '1',
            pageSize: '1',
          });

          return apiFetch<Submission[]>(
            `/title-submissions?${params.toString()}`,
          );
        }),
      );

      const foundSubmissions = responses.flatMap(
        (response) => response.data,
      );

      const active =
        foundSubmissions.find(
          (submission) =>
            submission.status === 'DRAFT' ||
            submission.status === 'SUBMITTED' ||
            submission.status === 'UNDER_REVIEW',
        ) ??
        foundSubmissions.find(
          (submission) =>
            submission.status === 'APPROVED' &&
            submission.thesis?.status !== 'CANCELLED',
        ) ??
        null;

        if (!cancelled) {
          setActiveSubmission(active);

          if (active?.status === 'DRAFT') {
            setTitle(active.title);
            setAbstractText(active.abstract ?? '');
          } else {
            setTitle('');
            setAbstractText('');
          }
        }
    } catch (fetchError) {
      if (!cancelled) {
        setLoadError(getErrorMessage(fetchError));
      }
    } finally {
      if (!cancelled) {
        setActiveLoading(false);
      }
    }
  }

  void loadActiveSubmission();

  return () => {
    cancelled = true;
  };
}, [refreshKey]);

  const displayedSubmission = activeSubmission ?? submissions[0];
  const displayedReviewNote = latestReviewNote(displayedSubmission);


  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (
      activeSubmission &&
      activeSubmission.status !== 'DRAFT'
    ) {
      setError('Pengajuan Anda sedang diproses dan tidak dapat diubah.');
      return;
    }

    setSubmitting(true);

    try {
      let draft: Submission;

      if (activeSubmission?.status === 'DRAFT') {
        const updateResponse = await apiFetch<Submission>(
          `/title-submissions/${activeSubmission.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title: title.trim(),
              abstract: abstractText.trim(),
            }),
          },
        );

        draft = updateResponse.data;
      } else {
        const createResponse = await apiFetch<Submission>(
          '/title-submissions',
          {
            method: 'POST',
            body: JSON.stringify({
              title: title.trim(),
              abstract: abstractText.trim(),
            }),
          },
        );

        draft = createResponse.data;
      }

      await apiFetch<Submission>(
        `/title-submissions/${draft.id}/submit`,
        {
          method: 'POST',
        },
      );

      setTitle('');
      setAbstractText('');
      setSuccess('Pengajuan judul berhasil dikirim.');
      setRefreshKey((current) => current + 1);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      setRefreshKey((current) => current + 1);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdraw() {
    if (
      !activeSubmission ||
      !['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'].includes(
        activeSubmission.status,
      )
    ) {
      return;
    }

    const confirmed = window.confirm(
      'Yakin ingin menarik pengajuan judul ini? Pengajuan yang sudah ditarik tidak dapat diproses kembali.',
    );

    if (!confirmed) return;

    setError('');
    setSuccess('');
    setWithdrawing(true);

    try {
      await apiFetch(
        `/title-submissions/${activeSubmission.id}/withdraw`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      );

      setSuccess('Pengajuan judul berhasil ditarik.');
      setRefreshKey((current) => current + 1);
    } catch (withdrawError) {
      setError(getErrorMessage(withdrawError));
      setRefreshKey((current) => current + 1);
    } finally {
      setWithdrawing(false);
    }
  }

  async function handleSaveDraft() {
    setError('');
    setSuccess('');

    if (
      activeSubmission &&
      activeSubmission.status !== 'DRAFT'
    ) {
      setError('Pengajuan Anda sedang diproses dan tidak dapat diubah.');
      return;
    }

    if (title.trim().length < 10) {
      setError('Judul harus terdiri dari minimal 10 karakter.');
      return;
    }

    setSubmitting(true);

    try {
      const response = activeSubmission?.status === 'DRAFT'
        ? await apiFetch<Submission>(
            `/title-submissions/${activeSubmission.id}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                title: title.trim(),
                abstract: abstractText.trim(),
              }),
            },
          )
        : await apiFetch<Submission>(
            '/title-submissions',
            {
              method: 'POST',
              body: JSON.stringify({
                title: title.trim(),
                abstract: abstractText.trim(),
              }),
            },
          );

      setActiveSubmission(response.data);
      setTitle(response.data.title);
      setAbstractText(response.data.abstract ?? '');
      setSuccess('Draf berhasil disimpan.');
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
      setRefreshKey((current) => current + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">
              Manajemen Judul
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Pengajuan Judul Skripsi
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola usulan judul Anda. Seluruh riwayat tersimpan permanen
            (Append-Only).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              maxLength={100}
              placeholder="Cari riwayat..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          {activeSubmission?.status !== 'APPROVED' && (
            <Button
              className="rounded-full whitespace-nowrap"
              onClick={() =>
                formRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                })
              }
            >
              <Plus size={16} /> Ajukan Baru
            </Button>
          )}
        </div>
      </header>

      {(error || loadError) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error || loadError}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4 sm:gap-6 lg:gap-8">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <StatusBadge
                  label={
                    displayedSubmission
                      ? SUBMISSION_STATUS_LABEL[displayedSubmission.status]
                      : 'Belum ada'
                  }
                  tone={
                    displayedSubmission
                      ? STATUS_TONE[displayedSubmission.status]
                      : 'neutral'
                  }
                />
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  {displayedSubmission?.thesis?.id.slice(-4) ?? '—'}
                </span>
              </div>

              {displayedSubmission?.updatedAt && (
                <span className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Calendar size={14} className="text-primary" />
                  Diperbarui {formatDate(displayedSubmission.updatedAt)}
                </span>
              )}
            </div>

            <div className="mt-6">
              <h2 className="text-2xl font-bold text-slate-900 leading-snug wrap-anywhere">
                {displayedSubmission?.title ?? 'Belum ada pengajuan judul'}
              </h2>
              <p className="text-sm text-slate-600 mt-4 leading-relaxed wrap-anywhere">
                {displayedSubmission?.abstract || 'Abstrak belum diisi.'}
              </p>
            </div>

            {displayedReviewNote && (
              <div
                className={`mt-6 rounded-xl border px-4 py-3 ${
                  displayedReviewNote.decision === 'REJECTED'
                    ? 'border-rose-200 bg-rose-50'
                    : 'border-emerald-200 bg-emerald-50'
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Catatan dari admin ({formatDate(displayedReviewNote.createdAt)})
                </p>
                <ClampedNote
                  note={displayedReviewNote.note}
                  lines={4}
                  className="mt-1 text-sm text-slate-800"
                />
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <Calendar size={16} className="text-primary" />
                <span>
                  {displayedSubmission && !displayedSubmission.submittedAt
                    ? 'Dibuat'
                    : 'Diajukan'}{' '}
                  <strong className="text-slate-800">
                    {displayedSubmission?.submittedAt
                      ? formatDate(displayedSubmission.submittedAt)
                      : displayedSubmission
                        ? formatDate(displayedSubmission.createdAt)
                        : '—'}
                  </strong>
                </span>
              </div>
                {activeSubmission &&
                  ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'].includes(
                    activeSubmission.status,
                  ) && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={handleWithdraw}
                      disabled={withdrawing || activeLoading}
                    >
                      {withdrawing ? 'Menarik Pengajuan...' : 'Tarik Pengajuan'}
                    </Button>
                  )}

                {displayedSubmission?.status === 'APPROVED' && (
                  <div className="flex items-center gap-1.5 text-primary font-semibold">
                    <ShieldCheck size={16} /> Judul Disetujui
                  </div>
                )}
            </div>
          </Card>

          <Card
            title="Riwayat Pengajuan"
            description="Semua usulan tersimpan permanen dalam rantai riwayat."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                    <th className="py-4 px-4 sm:px-6 font-semibold">Tanggal</th>
                    <th className="py-4 px-4 sm:px-6 font-semibold w-1/2">Judul</th>
                    <th className="py-4 px-4 sm:px-6 font-semibold">Status</th>
                    <th className="py-4 px-4 sm:px-6 font-semibold min-w-56">Catatan Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {submissions.map((submission) => (
                    <tr
                      key={submission.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-5 px-4 sm:px-6 align-top whitespace-nowrap text-slate-600">
                        {formatDate(
                          submission.submittedAt ?? submission.createdAt,
                        )}
                      </td>
                      <td className="py-5 px-4 sm:px-6 align-top">
                        <div className="font-semibold text-slate-800 leading-relaxed wrap-anywhere">
                          {submission.title}
                        </div>
                      </td>
                      <td className="py-5 px-4 sm:px-6 align-top whitespace-nowrap">
                        <StatusBadge
                          label={SUBMISSION_STATUS_LABEL[submission.status]}
                          tone={STATUS_TONE[submission.status]}
                        />
                      </td>
                      <td className="py-5 px-4 sm:px-6 align-top text-slate-600 min-w-56">
                        <ClampedNote note={latestReviewNote(submission)?.note} lines={2} />
                      </td>
                    </tr>
                  ))}

                  {!loading && submissions.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 px-4 sm:px-6 text-center text-sm text-slate-500"
                      >
                        {search
                          ? 'Tidak ada riwayat yang cocok dengan pencarian.'
                          : 'Belum ada pengajuan judul.'}
                      </td>
                    </tr>
                  )}

                  {loading && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 px-4 sm:px-6 text-center text-sm text-slate-500"
                      >
                        Memuat riwayat pengajuan...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-4 sm:gap-6 lg:gap-8">
          <Card title="Dosen Pembimbing">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-primary text-white text-lg flex items-center justify-center font-bold shadow-sm">
                —
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Belum ditetapkan
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Informasi pembimbing belum tersedia
                </p>
              </div>
            </div>

            <div className="mt-5 p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-600">
              Pembimbing aktif ditetapkan oleh admin program studi berdasarkan
              pengajuan yang disetujui.
            </div>
          </Card>

          <div ref={formRef}>
            <Card title="Ajukan Judul Baru">
              {activeSubmission?.status !== 'APPROVED' && (
                <p className="text-xs text-slate-500 mb-5 leading-relaxed">
                  Ajukan usulan baru setelah pengajuan sebelumnya ditolak atau ditarik.
                  Pengajuan yang sedang aktif tidak dapat digandakan.
                </p>
              )}

              {activeSubmission && (
                <div
                  className={`mb-4 rounded-xl p-3 text-xs ${
                    activeSubmission.status === 'APPROVED'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {activeSubmission.status === 'APPROVED' ? (
                    <>
                      <strong>Judul telah disetujui.</strong> Silakan lanjutkan ke
                      proses bimbingan skripsi. Anda tidak dapat mengajukan judul baru.
                    </>
                  ) : activeSubmission.status === 'DRAFT' ? (
                    <>
                      Anda sedang mengubah <strong>draf</strong>. Simpan perubahan
                      atau kirim usulan agar ditinjau admin.
                    </>
                  ) : (
                    <>
                      Anda masih memiliki pengajuan berstatus{' '}
                      <strong>
                        {SUBMISSION_STATUS_LABEL[activeSubmission.status]}
                      </strong>
                      . Anda belum dapat membuat pengajuan baru.
                    </>
                  )}
                </div>
              )}

            {activeSubmission?.status !== 'APPROVED' && (
              <form className="space-y-4" onSubmit={handleSubmit}>
                <Input
                  label="Judul Usulan"
                  required
                  minLength={10}
                  maxLength={255}
                  placeholder="Masukkan judul baru..."
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  disabled={
                    submitting ||
                    activeLoading ||
                    (Boolean(activeSubmission) && activeSubmission?.status !== 'DRAFT')
                  }
                />

                <Textarea
                  label="Abstrak"
                  hint="Opsional"
                  rows={4}
                  maxLength={5000}
                  placeholder="Tuliskan ringkasan atau abstrak singkat..."
                  value={abstractText}
                  onChange={(event) => setAbstractText(event.target.value)}
                  disabled={
                    submitting ||
                    activeLoading ||
                    (Boolean(activeSubmission) && activeSubmission?.status !== 'DRAFT')
                  }
                />

                <div className="p-3 bg-blue-50 text-blue-800 rounded-xl text-xs flex items-start gap-2">
                  <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                  <p>
                    <strong>Audit Immutable:</strong> Usulan tercatat sebagai
                    draft tanpa menghapus versi sebelumnya.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    onClick={handleSaveDraft}
                    disabled={
                      submitting ||
                      loading ||
                      activeLoading ||
                      (Boolean(activeSubmission) && activeSubmission?.status !== 'DRAFT') ||
                      title.trim().length < 10
                    }
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Draf'}
                  </Button>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      submitting ||
                      loading ||
                      activeLoading ||
                      (Boolean(activeSubmission) && activeSubmission?.status !== 'DRAFT') ||
                      title.trim().length < 10
                    }
                  >
                    <Send size={16} />
                    {submitting ? 'Mengirim...' : 'Kirim Usulan'}
                  </Button>
                </div>
              </form>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}