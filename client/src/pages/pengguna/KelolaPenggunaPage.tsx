import { useState } from 'react';
import { Pencil, UserCheck, UserPlus, UserX } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect, type FilterOption } from '../../components/ui/FilterSelect';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { Toolbar } from '../../components/ui/Toolbar';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useToast } from '../../hooks/useToast';
import { ACCOUNT_ROLE_LABEL } from '../../lib/labels';
import {
  activateUser,
  deactivateUser,
  fetchUsers,
  type ManagedUser,
  type UserRole,
  type UserStatus,
} from '../../lib/userManagementApi';
import { UserFormSheet, type UserEditor } from './UserFormSheet';

const ROLE_FILTER: FilterOption[] = [
  { value: 'all', label: 'Semua role' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'DOSEN', label: 'Dosen' },
  { value: 'MAHASISWA', label: 'Mahasiswa' },
];
const STATUS_FILTER: FilterOption[] = [
  { value: 'all', label: 'Semua status' },
  { value: 'ACTIVE', label: 'Aktif' },
  { value: 'INACTIVE', label: 'Nonaktif' },
];
const ROLE_TONE: Record<UserRole, StatusTone> = { ADMIN: 'warning', DOSEN: 'info', MAHASISWA: 'neutral' };

export function KelolaPenggunaPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<UserEditor>(null);
  const [target, setTarget] = useState<ManagedUser | null>(null);
  const [reactivate, setReactivate] = useState<ManagedUser | null>(null);
  const query = useDebouncedValue(search.trim(), 300);

  const list = useApiData(
    () =>
      fetchUsers({
        q: query || undefined,
        role: role === 'all' ? undefined : (role as UserRole),
        status: status === 'all' ? undefined : (status as UserStatus),
        page,
      }),
    [query, role, status, page],
  );
  const filtered = Boolean(query) || role !== 'all' || status !== 'all';

  const columns: DataTableColumn<ManagedUser>[] = [
    {
      key: 'name',
      header: 'Pengguna',
      mobile: 'title',
      className: 'min-w-[16rem]',
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} size="sm" variant={row.status === 'ACTIVE' ? 'brand' : 'muted'} />
          <div className="min-w-0">
            <p className="break-words font-semibold text-slate-900">{row.name}</p>
            <p className="break-all text-sm text-slate-500">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'identityNumber',
      header: 'NIM / NIP',
      render: (row) => row.identityNumber ?? <span className="text-slate-500">—</span>,
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <StatusBadge label={ACCOUNT_ROLE_LABEL[row.role]} tone={ROLE_TONE[row.role]} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge label={row.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'} tone={row.status === 'ACTIVE' ? 'success' : 'neutral'} />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      mobile: 'actions',
      align: 'right',
      render: (row) =>
        // CLR-017: akun admin lain dikelola pengelola sistem, bukan lewat aplikasi.
        row.role === 'ADMIN' && row.id !== me?.id ? (
          <span className="text-sm text-slate-500">Dikelola sistem</span>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditor({ mode: 'edit', user: row })}>
              <Pencil size={14} aria-hidden="true" /> Ubah
            </Button>
            {/* F11-04: admin tidak dapat menonaktifkan akunnya sendiri. */}
            {row.status === 'ACTIVE' && row.id !== me?.id && (
              <Button size="sm" variant="ghost" className="text-rose-700 hover:bg-rose-50" onClick={() => setTarget(row)}>
                <UserX size={14} aria-hidden="true" /> Nonaktifkan
              </Button>
            )}
            {row.status === 'INACTIVE' && (
              <Button size="sm" variant="ghost" className="text-primary hover:bg-primary/5" onClick={() => setReactivate(row)}>
                <UserCheck size={14} aria-hidden="true" /> Aktifkan
              </Button>
            )}
          </div>
        ),
    },
  ];

  const data = list.data;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administrasi"
        title="Kelola Pengguna"
        description="Buat, ubah, nonaktifkan, dan aktifkan kembali akun mahasiswa dan dosen. Akun tidak pernah dihapus agar riwayat akademik tetap utuh."
        actions={
          <Button onClick={() => setEditor({ mode: 'create' })}>
            <UserPlus size={16} aria-hidden="true" /> Tambah Pengguna
          </Button>
        }
      />

      <Card>
        <Toolbar className="mb-5">
          <SearchInput
            label="Cari pengguna"
            placeholder="Cari nama, email, NIM, atau NIP..."
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
          <FilterSelect
            label="Filter role"
            value={role}
            onChange={(value) => {
              setRole(value);
              setPage(1);
            }}
            options={ROLE_FILTER}
          />
          <FilterSelect
            label="Filter status akun"
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            options={STATUS_FILTER}
          />
        </Toolbar>
        {list.error ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : (
          <>
            <DataTable
              caption="Daftar pengguna"
              columns={columns}
              rows={data?.items ?? []}
              loading={list.loading}
              getRowKey={(row) => row.id}
              emptyMessage={filtered ? 'Tidak ada pengguna yang cocok' : 'Belum ada pengguna'}
              emptyDescription={filtered ? 'Ubah kata kunci atau filter.' : undefined}
            />
            {data && (
              <Pagination
                page={data.meta.page}
                totalPages={data.meta.totalPages}
                totalItems={data.meta.totalItems}
                onChange={setPage}
              />
            )}
          </>
        )}
      </Card>

      <UserFormSheet
        editor={editor}
        onClose={() => setEditor(null)}
        onSaved={(result) => {
          setEditor(null);
          if (!result) return;
          list.reload();
          toast.show({
            title: result.mode === 'create' ? 'Akun dibuat' : 'Perubahan disimpan',
            description: result.mode === 'create' ? `${result.name} sudah dapat login.` : undefined,
          });
        }}
      />

      <ConfirmDialog
        open={target !== null}
        title="Nonaktifkan akun?"
        tone="danger"
        confirmLabel="Nonaktifkan"
        message={
          target && (
            <>
              <strong>{target.name}</strong> tidak dapat login lagi dan semua sesinya dicabut. Data dan riwayat akademik
              tetap tersimpan. Dosen yang masih membimbing skripsi berjalan, atau mahasiswa dengan skripsi berjalan, tidak
              dapat dinonaktifkan.
            </>
          )
        }
        onConfirm={async () => {
          if (!target) return;
          await deactivateUser(target.id);
          toast.show({ title: 'Akun dinonaktifkan', description: `${target.name} tidak dapat login lagi.` });
          list.reload();
        }}
        onClose={() => setTarget(null)}
      />

      <ConfirmDialog
        open={reactivate !== null}
        title="Aktifkan kembali akun?"
        tone="primary"
        confirmLabel="Aktifkan"
        message={
          reactivate && (
            <>
              <strong>{reactivate.name}</strong> dapat login lagi dengan password yang sama. Data dan riwayat akademiknya
              tetap seperti sebelum dinonaktifkan.
            </>
          )
        }
        onConfirm={async () => {
          if (!reactivate) return;
          await activateUser(reactivate.id);
          toast.show({ title: 'Akun diaktifkan kembali', description: `${reactivate.name} sudah dapat login.` });
          list.reload();
        }}
        onClose={() => setReactivate(null)}
      />
    </PageContainer>
  );
}
