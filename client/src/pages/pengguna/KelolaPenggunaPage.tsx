import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, UserX } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect, type FilterOption } from '../../components/ui/FilterSelect';
import { Input, Select } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import { ACCOUNT_ROLE_LABEL } from '../../lib/labels';
import {
  createUser,
  deactivateUser,
  errorMessage,
  fetchUsers,
  fieldErrors,
  updateUser,
  type ManagedUser,
  type UpdateUserInput,
  type UserRole,
  type UserStatus,
} from '../../lib/userManagementApi';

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

interface FormState {
  name: string;
  email: string;
  identityNumber: string;
  role: UserRole;
  password: string;
}
const EMPTY_FORM: FormState = { name: '', email: '', identityNumber: '', role: 'MAHASISWA', password: '' };

type Editor = { mode: 'create' } | { mode: 'edit'; user: ManagedUser } | null;

export function KelolaPenggunaPage() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');

  const [editor, setEditor] = useState<Editor>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [formFields, setFormFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [target, setTarget] = useState<ManagedUser | null>(null);
  const [targetError, setTargetError] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  // Pencarian ditunda agar tidak memanggil API di setiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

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

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError('');
    setFormFields({});
    setEditor({ mode: 'create' });
  }

  function openEdit(user: ManagedUser) {
    setForm({
      name: user.name,
      email: user.email,
      identityNumber: user.identityNumber ?? '',
      role: user.role,
      password: '',
    });
    setFormError('');
    setFormFields({});
    setEditor({ mode: 'edit', user });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setSaving(true);
    setFormError('');
    setFormFields({});

    try {
      const identityNumber = form.identityNumber.trim() || null;
      if (editor.mode === 'create') {
        await createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          identityNumber,
          password: form.password,
          role: form.role,
        });
        setNotice('Pengguna berhasil dibuat.');
      } else {
        const current = editor.user;
        const changes: UpdateUserInput = {};
        if (form.name.trim() !== current.name) changes.name = form.name.trim();
        if (form.email.trim().toLowerCase() !== current.email) changes.email = form.email.trim();
        if (identityNumber !== current.identityNumber) changes.identityNumber = identityNumber;
        if (form.role !== current.role) changes.role = form.role;
        if (form.password) changes.password = form.password;

        if (Object.keys(changes).length === 0) {
          setEditor(null);
          return;
        }
        await updateUser(current.id, changes);
        setNotice('Perubahan pengguna disimpan.');
      }
      setEditor(null);
      list.reload();
    } catch (error) {
      setFormError(errorMessage(error, 'Gagal menyimpan pengguna.'));
      setFormFields(fieldErrors(error));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeactivate() {
    if (!target) return;
    setDeactivating(true);
    setTargetError('');
    try {
      await deactivateUser(target.id);
      setNotice(`Akun ${target.name} dinonaktifkan dan seluruh sesinya dicabut.`);
      setTarget(null);
      list.reload();
    } catch (error) {
      setTargetError(errorMessage(error, 'Gagal menonaktifkan pengguna.'));
    } finally {
      setDeactivating(false);
    }
  }

  const columns: DataTableColumn<ManagedUser>[] = [
    {
      key: 'name',
      header: 'Pengguna',
      render: (row) => (
        <>
          <p className="text-sm font-semibold text-slate-900 wrap-anywhere">{row.name}</p>
          <p className="text-xs text-slate-400 wrap-anywhere">{row.email}</p>
        </>
      ),
    },
    {
      key: 'identityNumber',
      header: 'NIM / NIDN',
      render: (row) => row.identityNumber ?? '-',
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
        <StatusBadge
          label={row.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
          tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => openEdit(row)}>
            <Pencil size={14} />
            Ubah
          </Button>
          {/* F11-04: admin tidak dapat menonaktifkan akunnya sendiri. */}
          {row.status === 'ACTIVE' && row.id !== me?.id && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setTargetError('');
                setTarget(row);
              }}
            >
              <UserX size={14} />
              Nonaktifkan
            </Button>
          )}
        </div>
      ),
    },
  ];

  const meta = list.data?.meta;
  const editing = editor?.mode === 'edit';
  const editingSelf = editor?.mode === 'edit' && editor.user.id === me?.id;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Administrasi"
        title="Kelola Pengguna"
        description="Buat, ubah, dan nonaktifkan akun. Penonaktifan tidak menghapus riwayat akademik."
        actions={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari nama, email, atau NIM..." />
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto sm:overflow-x-visible sm:flex-wrap max-w-full lg:contents">
              <FilterSelect
                value={role}
                onChange={(value) => {
                  setRole(value);
                  setPage(1);
                }}
                options={ROLE_FILTER}
                className="shrink-0"
              />
              <FilterSelect
                value={status}
                onChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
                options={STATUS_FILTER}
                className="shrink-0"
              />
            </div>
            <Button onClick={openCreate}>
              <Plus size={16} />
              Tambah Pengguna
            </Button>
          </>
        }
      />

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <Card title="Daftar Pengguna" className="overflow-hidden">
          {list.loading && !list.data ? (
            <LoadingState label="Memuat daftar pengguna..." />
          ) : (
            <DataTable
              columns={columns}
              rows={list.data?.items ?? []}
              getRowKey={(row) => row.id}
              emptyMessage="Tidak ada pengguna yang cocok."
            />
          )}
        </Card>
      )}

      <Pagination page={page} totalPages={meta?.totalPages ?? 1} totalItems={meta?.totalItems ?? 0} onChange={setPage} />

      {editor && (
        <Dialog
          title={editing ? 'Ubah Pengguna' : 'Tambah Pengguna'}
          description={editing ? editor.user.email : 'Akun baru langsung berstatus aktif.'}
          busy={saving}
          onClose={() => setEditor(null)}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {formError}
              </div>
            )}
            <Input
              label="Nama"
              required
              maxLength={255}
              value={form.name}
              error={formFields['name']}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <Input
              label="Email"
              type="email"
              required
              maxLength={255}
              value={form.email}
              error={formFields['email']}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <Input
              label="NIM / NIDN"
              hint="Opsional"
              maxLength={255}
              value={form.identityNumber}
              error={formFields['identityNumber']}
              onChange={(event) => setForm({ ...form, identityNumber: event.target.value })}
            />
            <Select
              label="Role"
              value={form.role}
              disabled={editingSelf}
              error={formFields['role']}
              hint={
                editingSelf
                  ? 'Role akun sendiri tidak dapat diubah'
                  : editing
                    ? 'Dapat diubah hanya bila akun belum punya data akademik'
                    : undefined
              }
              onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })}
            >
              <option value="MAHASISWA">Mahasiswa</option>
              <option value="DOSEN">Dosen</option>
              <option value="ADMIN">Admin</option>
            </Select>
            <Input
              label={editing ? 'Password baru' : 'Password'}
              type="password"
              autoComplete="new-password"
              required={!editing}
              minLength={8}
              maxLength={72}
              hint={editing ? 'Kosongkan bila tidak diganti' : 'Minimal 8 karakter'}
              value={form.password}
              error={formFields['password']}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEditor(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {target && (
        <Dialog
          title="Nonaktifkan Pengguna"
          description={`${target.name} (${target.email})`}
          busy={deactivating}
          onClose={() => setTarget(null)}
        >
          <div className="space-y-4">
            {targetError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {targetError}
              </div>
            )}
            <p className="text-sm text-slate-600">
              Akun tidak dapat login lagi dan semua sesinya dicabut. Data dan riwayat akademik tetap tersimpan. Dosen
              yang masih menjadi pembimbing aktif, atau mahasiswa dengan skripsi yang berjalan, tidak dapat
              dinonaktifkan.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" disabled={deactivating} onClick={() => setTarget(null)}>
                Batal
              </Button>
              <Button variant="danger" disabled={deactivating} onClick={() => void confirmDeactivate()}>
                {deactivating ? 'Memproses...' : 'Nonaktifkan'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
