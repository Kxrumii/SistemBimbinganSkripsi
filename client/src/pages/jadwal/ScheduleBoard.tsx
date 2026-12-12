import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck2, CalendarX2 } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { Tabs } from '../../components/ui/Tabs';
import { Toolbar } from '../../components/ui/Toolbar';
import { useAuth } from '../../contexts/useAuth';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useToast } from '../../hooks/useToast';
import type { ToastOptions } from '../../components/ui/toast-context';
import type { GuidanceListParams, GuidanceScheduleListItem } from '../../lib/guidanceApi';
import type { GuidanceScheduleStatus } from '../../types';
import { ScheduleActionDialogs, type PendingAction } from './ScheduleActionDialogs';
import { ScheduleCard } from './ScheduleCard';
import {
  fetchActionableSchedules,
  SCHEDULE_PAGE_SIZE,
  SCHEDULE_STATUS_OPTIONS,
  type ActionKind,
  type ActionValues,
  type ScheduleListWithProposers,
} from './scheduleShared';

type TabId = 'perlu' | 'semua';

export interface ScheduleBoardProps {
  /** Daftar semua jadwal (ter-scope role). `null` bila belum bisa dimuat. */
  loadAll: (params: GuidanceListParams) => Promise<ScheduleListWithProposers | null>;
  /** Kunci tambahan pemicu muat ulang (mis. id skripsi). */
  scopeKey?: string | null;
  counterpart: (schedule: GuidanceScheduleListItem) => string;
  proposerText: (schedule: GuidanceScheduleListItem, proposerId: string | undefined) => string | undefined;
  /** Tombol aksi per jadwal; `open(kind)` membuka dialog aksi. */
  actionsFor: (
    schedule: GuidanceScheduleListItem,
    proposerId: string | undefined,
    open: (kind: ActionKind) => void,
  ) => ReactNode[];
  runAction: (schedule: GuidanceScheduleListItem, kind: ActionKind, values: ActionValues) => Promise<void>;
  searchPlaceholder: string;
  emptyAll: { title: string; description: ReactNode; action?: ReactNode };
  emptyActionable: string;
  /** Toast khusus setelah aksi berhasil (mis. saran langkah berikutnya); default judul aksi. */
  successToast?: (schedule: GuidanceScheduleListItem, kind: ActionKind) => ToastOptions | undefined;
  /** Penanda muat ulang dari luar (mis. setelah jadwal baru diajukan). */
  refreshKey?: number;
  /** Penyaring tab "Perlu tanggapan" yang sejalan dengan cakupan `loadAll` (mis. satu mahasiswa). */
  actionableFilter?: (schedule: GuidanceScheduleListItem) => boolean;
}

const SUCCESS_TITLE: Record<ActionKind, string> = {
  confirm: 'Jadwal dikonfirmasi',
  reject: 'Permintaan jadwal ditolak',
  reschedule: 'Usulan waktu terkirim',
  cancel: 'Jadwal dibatalkan',
  complete: 'Sesi ditandai selesai',
  accept: 'Usulan waktu diterima',
  decline: 'Usulan waktu ditolak',
};

/**
 * Papan jadwal bersama dosen dan mahasiswa: tab "Perlu tanggapan" berisi
 * jadwal yang menunggu aksi pengguna, tab "Semua jadwal" dengan cari, filter
 * status, dan pagination server.
 */
export function ScheduleBoard({
  loadAll,
  scopeKey = null,
  counterpart,
  proposerText,
  actionsFor,
  runAction,
  searchPlaceholder,
  emptyAll,
  emptyActionable,
  successToast,
  refreshKey = 0,
  actionableFilter,
}: ScheduleBoardProps) {
  const { user } = useAuth();
  const toast = useToast();
  const { counts, refresh: refreshCounts } = useActionCounts();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  // Tab bawaan dipilih sekali saat jumlah pertama kali tersedia, agar tab tidak
  // berpindah sendiri ketika badge disegarkan setelah aksi atau pindah halaman.
  const [defaultTab, setDefaultTab] = useState<TabId | null>(null);
  if (defaultTab === null && counts.jadwal !== undefined) setDefaultTab(counts.jadwal > 0 ? 'perlu' : 'semua');
  const tab: TabId = tabParam === 'perlu' || tabParam === 'semua' ? tabParam : (defaultTab ?? 'semua');

  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim());
  const [status, setStatus] = useState<'all' | GuidanceScheduleStatus>('all');
  const [page, setPage] = useState(1);
  // Halaman kembali ke 1 saat cakupan berganti (mis. dosen memilih mahasiswa lain).
  const [pageScope, setPageScope] = useState(scopeKey);
  if (pageScope !== scopeKey) {
    setPageScope(scopeKey);
    setPage(1);
  }
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [nonce, setNonce] = useState(0);

  const actionable = useApiData(
    () => (user ? fetchActionableSchedules(user) : Promise.resolve(null)),
    [user, nonce, refreshKey],
  );
  const all = useApiData(
    () => loadAll({ q: query || undefined, status: status === 'all' ? undefined : status, page, pageSize: SCHEDULE_PAGE_SIZE }),
    [scopeKey, query, status, page, nonce, refreshKey],
  );

  const setTab = (id: string) =>
    setSearchParams(
      (params) => {
        params.set('tab', id);
        return params;
      },
      { replace: true },
    );

  const renderCard = (schedule: GuidanceScheduleListItem, proposers: Record<string, string>, highlight = false) => {
    const proposerId = proposers[schedule.id];
    return (
      <ScheduleCard
        key={schedule.id}
        schedule={schedule}
        counterpart={counterpart(schedule)}
        proposerText={proposerText(schedule, proposerId)}
        highlight={highlight}
        actions={actionsFor(schedule, proposerId, (kind) => setPending({ schedule, kind }))}
      />
    );
  };

  const actionableItems = actionable.data
    ? actionableFilter
      ? actionable.data.items.filter(actionableFilter)
      : actionable.data.items
    : null;
  const actionableCount = actionableItems?.length ?? counts.jadwal ?? 0;
  const filtered = Boolean(query) || status !== 'all' || Boolean(actionableFilter);

  return (
    <>
      <Tabs
        label="Tampilan jadwal"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'perlu', label: 'Perlu tanggapan', count: actionableCount, attention: true },
          { id: 'semua', label: 'Semua jadwal' },
        ]}
      >
        {tab === 'perlu' ? (
          actionable.error ? (
            <ErrorState message={actionable.error} onRetry={actionable.reload} />
          ) : !actionable.data || !actionableItems ? (
            <ListSkeleton rows={3} label="Memuat jadwal yang perlu ditanggapi..." />
          ) : actionableItems.length === 0 ? (
            <EmptyState
              icon={CalendarCheck2}
              title="Tidak ada jadwal yang menunggu Anda"
              description={emptyActionable}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {actionableItems.map((schedule) => renderCard(schedule, actionable.data?.proposers ?? {}, true))}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-4">
            <Toolbar>
              <SearchInput
                label="Cari jadwal"
                placeholder={searchPlaceholder}
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
              />
              <FilterSelect
                label="Filter status jadwal"
                value={status}
                onChange={(value) => {
                  setStatus(value as 'all' | GuidanceScheduleStatus);
                  setPage(1);
                }}
                options={SCHEDULE_STATUS_OPTIONS}
              />
            </Toolbar>
            {all.error ? (
              <ErrorState message={all.error} onRetry={all.reload} />
            ) : all.loading && !all.data ? (
              <ListSkeleton rows={4} label="Memuat jadwal bimbingan..." />
            ) : !all.data || all.data.data.length === 0 ? (
              <EmptyState
                icon={CalendarX2}
                title={filtered ? 'Tidak ada jadwal yang cocok' : emptyAll.title}
                description={filtered ? 'Ubah kata kunci atau filter.' : emptyAll.description}
                action={filtered ? undefined : emptyAll.action}
              />
            ) : (
              <div className={`flex flex-col gap-3 transition-opacity duration-150 ${all.loading ? 'opacity-60' : ''}`}>
                {all.data.data.map((schedule) => renderCard(schedule, all.data?.proposers ?? {}))}
                <Pagination
                  page={all.data.meta.page}
                  totalPages={all.data.meta.totalPages}
                  totalItems={all.data.meta.totalItems}
                  onChange={setPage}
                />
              </div>
            )}
          </div>
        )}
      </Tabs>

      <ScheduleActionDialogs
        action={pending}
        onClose={() => setPending(null)}
        onRun={async ({ schedule, kind }, values) => {
          await runAction(schedule, kind, values);
          setNonce((value) => value + 1);
          refreshCounts();
          toast.show(
            successToast?.(schedule, kind) ?? {
              title: SUCCESS_TITLE[kind],
              tone: kind === 'cancel' || kind === 'reject' || kind === 'decline' ? 'info' : 'success',
            },
          );
        }}
      />
    </>
  );
}
