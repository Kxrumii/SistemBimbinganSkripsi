import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Calendar, FilePlus2, Pencil, Send, Undo2 } from 'lucide-react';
import { ActiveSupervisor } from '../../components/ui/ActiveSupervisor';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { Skeleton } from '../../components/ui/Skeleton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useToast } from '../../hooks/useToast';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDate } from '../../lib/format';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import {
  fetchActiveSubmission,
  fetchSubmissions,
  latestReviewNote,
  submitSubmission,
  withdrawSubmission,
  type Submission,
} from '../../lib/submissionApi';
import { ClampedNote } from './ClampedNote';
import { SubmissionFormSheet } from './SubmissionFormSheet';
import { SUBMISSION_PAGE_SIZE, SUBMISSION_STATUS_TONE } from './submissionShared';

type Confirm = 'submit' | 'withdraw' | null;

export function MahasiswaJudulView() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim());
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const active = useApiData(() => fetchActiveSubmission(), []);
  const history = useApiData(
    () => fetchSubmissions({ q: query || undefined, page, pageSize: SUBMISSION_PAGE_SIZE }),
    [query, page],
  );

  const current = active.data ?? null;
  const canCreate = !active.loading && !active.error && (current === null || current.status === 'DRAFT');
  const latest = history.data?.items[0];
  const lastRejected = current === null && !query && page === 1 && latest?.status === 'REJECTED' ? latest : null;

  // Deep link `?open=new` dari dashboard membuka form langsung.
  useEffect(() => {
    if (searchParams.get('open') === 'new' && canCreate) {
      setFormOpen(true);
      setSearchParams((params) => {
        params.delete('open');
        return params;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams, canCreate]);

  const reload = () => {
    active.reload();
    history.reload();
  };

  // Tanggal digabung ke kolom status agar tabel muat di kolom kiri tanpa geser horizontal.
  const columns: DataTableColumn<Submission>[] = [
    {
      key: 'title',
      header: 'Judul',
      mobile: 'title',
      className: 'min-w-[14rem]',
      render: (row) => <p className="font-semibold leading-relaxed text-slate-900 wrap-break-word">{row.title}</p>,
    },
    {
      key: 'status',
      header: 'Status',
      className: 'whitespace-nowrap',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-col md:items-start">
          <StatusBadge label={SUBMISSION_STATUS_LABEL[row.status]} tone={SUBMISSION_STATUS_TONE[row.status]} />
          <span className="text-xs text-slate-500">{formatDate(row.submittedAt ?? row.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'note',
      header: 'Catatan admin',
      className: 'min-w-[12rem]',
      render: (row) => <ClampedNote note={latestReviewNote(row)?.note} lines={2} />,
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Manajemen Judul"
        title="Pengajuan Judul"
        description="Ajukan judul skripsi dan pantau keputusan program studi."
        actions={
          canCreate && (
            <Button onClick={() => setFormOpen(true)}>
              {current?.status === 'DRAFT' ? <Pencil size={16} aria-hidden="true" /> : <FilePlus2 size={16} aria-hidden="true" />}
              {current?.status === 'DRAFT' ? 'Lanjutkan Draf' : 'Ajukan Judul'}
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="flex flex-col gap-5 lg:col-span-8 lg:gap-6">
          {/* Pengajuan yang sedang berjalan */}
          {active.loading ? (
            <Card>
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="mt-5 h-6 w-3/4" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-5/6" />
            </Card>
          ) : active.error ? (
            <ErrorState message={active.error} onRetry={active.reload} />
          ) : current ? (
            <ActiveSubmissionCard
              submission={current}
              onEdit={() => setFormOpen(true)}
              onSubmit={() => setConfirm('submit')}
              onWithdraw={() => setConfirm('withdraw')}
            />
          ) : (
            <Card>
              {lastRejected && (
                <Alert tone="danger" title="Pengajuan terakhir ditolak" className="mb-5">
                  <ClampedNote note={latestReviewNote(lastRejected)?.note} lines={3} empty="Tanpa catatan." />
                  <p className="mt-2">Perbaiki usulan Anda, lalu ajukan judul baru.</p>
                </Alert>
              )}
              <EmptyState
                icon={FilePlus2}
                title="Belum ada pengajuan yang berjalan"
                description="Ajukan judul skripsi Anda. Setelah disetujui admin prodi, pembimbing akan ditetapkan dan Anda dapat mulai mengajukan jadwal bimbingan."
                action={
                  <Button onClick={() => setFormOpen(true)}>
                    <FilePlus2 size={16} aria-hidden="true" /> Ajukan Judul
                  </Button>
                }
              />
            </Card>
          )}

          {/* Riwayat (SBS-07: judul terbaca utuh di layar kecil) */}
          <Card
            title="Riwayat Pengajuan"
            description="Semua pengajuan beserta keputusan admin prodi tersimpan di sini."
          >
            <SearchInput
              label="Cari riwayat pengajuan"
              placeholder="Cari judul..."
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              className="mb-4"
            />
            {history.error ? (
              <ErrorState message={history.error} onRetry={history.reload} />
            ) : (
              <>
                <DataTable
                  caption="Riwayat pengajuan judul"
                  columns={columns}
                  rows={history.data?.items ?? []}
                  loading={history.loading}
                  getRowKey={(row) => row.id}
                  emptyMessage={query ? 'Tidak ada pengajuan yang cocok.' : 'Belum ada riwayat pengajuan.'}
                  emptyDescription={query ? 'Coba kata kunci lain.' : 'Pengajuan yang Anda kirim akan tercatat di sini.'}
                />
                {history.data && (
                  <Pagination
                    page={history.data.meta.page}
                    totalPages={history.data.meta.totalPages}
                    totalItems={history.data.meta.totalItems}
                    onChange={setPage}
                  />
                )}
              </>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-5 lg:col-span-4 lg:gap-6">
          <Card title="Dosen Pembimbing">
            <ActiveSupervisor thesisId={current?.status === 'APPROVED' ? current.thesis?.id : null} />
            {/* Keterangan alur hanya selama pembimbing belum ditetapkan. */}
            {current?.status !== 'APPROVED' && (
              <p className="mt-4 text-sm text-slate-500">Pembimbing ditetapkan admin prodi setelah judul disetujui.</p>
            )}
            {current?.status === 'APPROVED' && current.thesis?.currentStage === 'TITLE_APPROVED' && (
              <p className="mt-4 text-sm text-slate-500">Admin prodi sedang menetapkan pembimbing untuk judul ini.</p>
            )}
          </Card>
          <Card title="Alur Pengajuan">
            <ol className="space-y-3 text-sm text-slate-600">
              {[
                'Ajukan judul dan abstrak (bisa disimpan sebagai draf).',
                'Admin prodi meninjau lalu menyetujui atau menolak dengan catatan.',
                'Judul disetujui: pembimbing ditetapkan dan bimbingan dimulai.',
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>

      <SubmissionFormSheet
        open={formOpen}
        draft={current?.status === 'DRAFT' ? current : null}
        onClose={() => setFormOpen(false)}
        onPersisted={reload}
        onSaved={(_, submitted) => {
          setFormOpen(false);
          reload();
          toast.show(
            submitted
              ? { title: 'Judul terkirim', description: 'Admin prodi akan meninjau pengajuan Anda. Statusnya tampil di halaman ini.' }
              : { title: 'Draf tersimpan', description: 'Lanjutkan kapan saja, lalu kirim untuk ditinjau.' },
          );
        }}
      />

      <ConfirmDialog
        open={confirm === 'submit'}
        tone="primary"
        title="Kirim judul untuk ditinjau?"
        message="Setelah dikirim, judul dan abstrak tidak dapat diubah sampai admin prodi memberi keputusan."
        confirmLabel="Kirim"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!current) return;
          await submitSubmission(current.id);
          reload();
          toast.show({ title: 'Judul terkirim', description: 'Admin prodi akan meninjau pengajuan Anda.' });
        }}
      />
      <ConfirmDialog
        open={confirm === 'withdraw'}
        title="Tarik pengajuan ini?"
        message="Pengajuan yang ditarik tidak dapat diproses lagi. Anda dapat mengajukan judul baru setelahnya."
        confirmLabel="Tarik Pengajuan"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!current) return;
          await withdrawSubmission(current.id);
          reload();
          toast.show({ title: 'Pengajuan ditarik', tone: 'info' });
        }}
      />
    </PageContainer>
  );
}

function ActiveSubmissionCard({
  submission,
  onEdit,
  onSubmit,
  onWithdraw,
}: {
  submission: Submission;
  onEdit: () => void;
  onSubmit: () => void;
  onWithdraw: () => void;
}) {
  const review = latestReviewNote(submission);
  const isDraft = submission.status === 'DRAFT';
  const waiting = submission.status === 'SUBMITTED' || submission.status === 'UNDER_REVIEW';
  const approved = submission.status === 'APPROVED';
  // Setelah judul disetujui tahap pertama TITLE_APPROVED; tahap berikutnya berarti pembimbing sudah ditetapkan (CLR-002).
  const supervisorAssigned = approved && Boolean(submission.thesis) && submission.thesis?.currentStage !== 'TITLE_APPROVED';

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusBadge label={SUBMISSION_STATUS_LABEL[submission.status]} tone={SUBMISSION_STATUS_TONE[submission.status]} />
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <Calendar size={14} className="text-primary" aria-hidden="true" />
          {submission.submittedAt ? `Diajukan ${formatDate(submission.submittedAt)}` : `Dibuat ${formatDate(submission.createdAt)}`}
        </span>
      </div>

      <h2 className="mt-4 text-xl font-bold leading-snug text-slate-900 wrap-break-word sm:text-2xl">{submission.title}</h2>
      <ClampedNote
        note={submission.abstract}
        lines={4}
        empty="Abstrak belum diisi."
        className="mt-3 text-sm leading-relaxed text-slate-600"
      />

      {review && (
        <Alert tone={review.decision === 'REJECTED' ? 'danger' : 'success'} title={`Catatan admin · ${formatDate(review.createdAt)}`} className="mt-5">
          <ClampedNote note={review.note} lines={4} />
        </Alert>
      )}

      <div className="mt-5 border-t border-slate-100 pt-4">
        {isDraft && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm text-slate-500">Draf belum dikirim. Kirim agar ditinjau admin prodi.</p>
            <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
              <Button variant="ghost" onClick={onWithdraw}>
                <Undo2 size={16} aria-hidden="true" /> Tarik
              </Button>
              <Button variant="outline" onClick={onEdit}>
                <Pencil size={16} aria-hidden="true" /> Ubah
              </Button>
              <Button onClick={onSubmit}>
                <Send size={16} aria-hidden="true" /> Kirim
              </Button>
            </div>
          </div>
        )}
        {waiting && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm text-slate-500">
              {submission.status === 'SUBMITTED'
                ? 'Menunggu admin prodi mulai meninjau.'
                : 'Admin prodi sedang meninjau pengajuan Anda.'}
            </p>
            <Button variant="outline" onClick={onWithdraw}>
              <Undo2 size={16} aria-hidden="true" /> Tarik Pengajuan
            </Button>
          </div>
        )}
        {approved && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm text-slate-600">
              {supervisorAssigned
                ? 'Judul disetujui dan pembimbing sudah ditetapkan. Langkah berikutnya: ajukan jadwal bimbingan.'
                : 'Judul disetujui. Jadwal bimbingan dapat diajukan setelah admin prodi menetapkan pembimbing.'}
            </p>
            <Link to="/app/jadwal" className={buttonClassName('primary')}>
              Ke Jadwal Bimbingan <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </Card>
  );
}
