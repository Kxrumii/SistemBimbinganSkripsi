import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/FormField';
import { Sheet } from '../../components/ui/Sheet';
import { useAuth } from '../../contexts/useAuth';
import { useRetained } from '../../hooks/useRetained';
import {
  IDENTITY_STRUCTURE_HELP,
  identityLabel,
  identityNumberError,
  normalizeIdentityNumber,
} from '../../lib/identityNumber';
import {
  createUser,
  errorMessage,
  fieldErrors,
  updateUser,
  type ManagedUser,
  type UpdateUserInput,
  type UserRole,
} from '../../lib/userManagementApi';

interface FormState {
  name: string;
  email: string;
  identityNumber: string;
  role: UserRole;
  password: string;
}
const EMPTY_FORM: FormState = { name: '', email: '', identityNumber: '', role: 'MAHASISWA', password: '' };

export type UserEditor = { mode: 'create' } | { mode: 'edit'; user: ManagedUser } | null;

export interface UserFormSheetProps {
  editor: UserEditor;
  onClose: () => void;
  /** `null` bila tidak ada perubahan yang dikirim. */
  onSaved: (result: { mode: 'create' | 'edit'; name: string } | null) => void;
}

function initialForm(editor: UserEditor): FormState {
  if (editor?.mode !== 'edit') return EMPTY_FORM;
  const { user } = editor;
  return { name: user.name, email: user.email, identityNumber: user.identityNumber ?? '', role: user.role, password: '' };
}

export function UserFormSheet({ editor, onClose, onSaved }: UserFormSheetProps) {
  const { user: me } = useAuth();
  const shown = useRetained(editor);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [lastEditor, setLastEditor] = useState<UserEditor>(null);
  if (editor !== lastEditor) {
    setLastEditor(editor);
    if (editor) {
      setForm(initialForm(editor));
      setError('');
      setErrors({});
    }
  }

  const editing = shown?.mode === 'edit';
  const editingSelf = shown?.mode === 'edit' && shown.user.id === me?.id;
  const baseline = initialForm(shown);
  const dirty = (Object.keys(form) as (keyof FormState)[]).some((key) => form[key] !== baseline[key]);
  const identityField = identityLabel(form.role);

  const setRole = (role: UserRole) =>
    // Admin tidak memakai nomor identitas (CLR-015); nomor lama dikosongkan agar tidak ikut terkirim.
    setForm({ ...form, role, identityNumber: role === 'ADMIN' ? '' : form.identityNumber });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    setError('');
    setErrors({});
    const identityNumber = normalizeIdentityNumber(form.identityNumber);
    // Sama dengan server: diperiksa saat membuat akun, atau saat role/nomor identitas diubah.
    const identityChanged =
      editor.mode === 'create' || form.role !== editor.user.role || identityNumber !== editor.user.identityNumber;
    const identityProblem = identityChanged ? identityNumberError(form.role, identityNumber) : null;
    if (identityProblem) {
      setErrors({ identityNumber: identityProblem });
      return;
    }
    setBusy(true);
    try {
      if (editor.mode === 'create') {
        await createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          identityNumber,
          password: form.password,
          role: form.role,
        });
        onSaved({ mode: 'create', name: form.name.trim() });
      } else {
        const current = editor.user;
        const changes: UpdateUserInput = {};
        if (form.name.trim() !== current.name) changes.name = form.name.trim();
        if (form.email.trim().toLowerCase() !== current.email) changes.email = form.email.trim();
        if (identityNumber !== current.identityNumber) changes.identityNumber = identityNumber;
        if (form.role !== current.role) changes.role = form.role;
        if (form.password) changes.password = form.password;
        if (Object.keys(changes).length === 0) {
          onSaved(null);
          return;
        }
        await updateUser(current.id, changes);
        onSaved({ mode: 'edit', name: form.name.trim() });
      }
    } catch (err) {
      setError(errorMessage(err, 'Gagal menyimpan pengguna.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={editor !== null}
      onClose={onClose}
      title={editing ? 'Ubah Pengguna' : 'Tambah Pengguna'}
      description={editing && shown?.mode === 'edit' ? shown.user.email : 'Akun baru langsung aktif dan dapat dipakai login.'}
      busy={busy}
      dirty={dirty}
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="mr-auto">
            Batal
          </Button>
          <Button type="submit" loading={busy}>
            {editing ? 'Simpan Perubahan' : 'Buat Akun'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input
          label="Nama lengkap"
          required
          maxLength={255}
          value={form.name}
          error={errors.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          data-autofocus
        />
        <Input
          label="Email"
          type="email"
          required
          maxLength={255}
          autoComplete="off"
          value={form.email}
          error={errors.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Select
            label="Role"
            value={form.role}
            disabled={editingSelf}
            error={errors.role}
            onChange={(event) => setRole(event.target.value as UserRole)}
          >
            <option value="MAHASISWA">Mahasiswa</option>
            <option value="DOSEN">Dosen</option>
            <option value="ADMIN">Admin</option>
          </Select>
          {identityField && (
            <Input
              label={identityField}
              required
              inputMode="numeric"
              autoComplete="off"
              maxLength={40}
              hint={form.role === 'MAHASISWA' ? '10 digit' : '18 digit'}
              value={form.identityNumber}
              error={errors.identityNumber}
              onChange={(event) => setForm({ ...form, identityNumber: event.target.value })}
            />
          )}
        </div>
        {(form.role === 'MAHASISWA' || form.role === 'DOSEN') && (
          <p className="-mt-3 text-xs leading-relaxed text-slate-500">{IDENTITY_STRUCTURE_HELP[form.role]}</p>
        )}
        {(editingSelf || editing) && (
          <p className="-mt-3 text-xs text-slate-500">
            {editingSelf
              ? 'Role akun Anda sendiri tidak dapat diubah.'
              : 'Role hanya dapat diubah bila akun belum memiliki data akademik.'}
          </p>
        )}
        <Input
          label={editing ? 'Password baru' : 'Password'}
          type="password"
          autoComplete="new-password"
          required={!editing}
          minLength={8}
          maxLength={72}
          hint={editing ? 'Kosongkan bila tidak diganti' : 'Minimal 8 karakter'}
          value={form.password}
          error={errors.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
        />
      </div>
    </Sheet>
  );
}
