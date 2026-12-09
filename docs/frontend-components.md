# Komponen UI Bersama (Frontend)

Dokumen ini menjelaskan komponen presentasional di `client/src/components/ui/` yang dipakai lintas paket pada SBS-12. Komponen ini hanya mengatur tampilan; **pengecekan hak akses tetap dilakukan di backend** (lihat `docs/design/rbac-matrix.md`).

## Aturan umum

- Impor selalu dari jalur komponennya, misalnya:
  ```tsx
  import { PageHeader } from '../../components/ui/PageHeader';
  import { Button } from '../../components/ui/Button';
  ```
- Gunakan token tema dari `client/src/index.css`: `primary`, `primary-hover`, `canvas`, `surface-muted`, `ink`, `carbon`, `border-subtle`, dan status `success`/`warning`/`error`.
- Teks status memakai label dari `client/src/lib/labels.ts`, bukan string baru.
- Jangan menampilkan persentase atau progress bar numerik untuk progres skripsi. Gunakan `StageTimeline`.
- Form hanya memakai field yang ada di `database/erd.md`.

## Ringkasan komponen

| Komponen | Props utama | Kegunaan |
|---|---|---|
| `Button` | `variant`, `size`, `disabled` | Tombol aksi |
| `PageHeader` | `title`, `description?`, `eyebrow?`, `actions?` | Judul halaman + aksi |
| `Card` | `title?`, `description?`, `actions?`, `children` | Wadah konten |
| `StatusBadge` | `label`, `tone` | Badge status (`neutral`, `info`, `success`, `warning`, `danger`) |
| `FormField` | `Input`, `Textarea`, `Select` + `label`, `error?`, `hint?`, `required?` | Kontrol form dengan label dan pesan error |
| `DataTable` | `columns`, `rows`, `getRowKey?`, `emptyMessage?` | Tabel data responsif |
| `EmptyState` | `title`, `description?`, `action?` | Kondisi data kosong |
| `LoadingState` | `label?` | Kondisi memuat data |
| `ErrorState` | `message`, `onRetry?` | Kondisi gagal memuat data |
| `StageTimeline` | `currentStage`, `history?` | Timeline tahapan skripsi tanpa persentase |
| `SearchInput` | `value`, `onChange`, `placeholder?` | Input pencarian daftar (dikirim sebagai query `q`) |
| `FilterSelect` | `value`, `onChange`, `options` | Dropdown filter; nilai `'all'` berarti tanpa filter |
| `Pagination` | `page`, `totalPages`, `totalItems`, `onChange` | Navigasi halaman server-side, tampil bila lebih dari satu halaman |
| `GuidanceCardLink` | `thesisId`, `size?`, `label?` | Tautan ke kartu bimbingan yang dapat dicetak (CLR-010) |
| `InactivityNotice` | `lastActivityAt`, `hint` | Penanda tanpa aktivitas lebih dari 30 hari (CLR-009) |
| `ThesisCancelledNotice` | `reason`, `changedAt?`, `actorName?` | Pemberitahuan skripsi dihentikan prodi (`DCR-001`) |
| `DateRangeFilter` | `value`, `onChange` | Filter `from`/`to` riwayat dengan tombol hapus dan pesan rentang terbalik |
| `Dialog` | `title`, `description?`, `onClose`, `busy?`, `wide?` | Dialog modal; tertutup dengan Escape atau klik latar, terkunci saat `busy` |
| `ActiveSupervisor` | `thesisId` | Nama dan email pembimbing aktif sebuah skripsi (`SBS-06`) |

Komponen layout di `client/src/components/layout/`: `MainLayout` (kerangka halaman), `Sidebar` (navigasi desktop, `lg` ke atas), dan `MobileNav` (navigasi di bawah `lg`). `MainLayout` dipasang sekali di router dan merender `Sidebar` serta `MobileNav`, jadi halaman fitur tidak perlu mengimpor komponen layout.

## Button

```tsx
import { Button } from '../../components/ui/Button';

<Button>Simpan</Button>
<Button variant="outline" size="sm">Batal</Button>
<Button variant="danger" size="sm">Tolak</Button>
```

- `variant`: `primary` (default), `secondary`, `outline`, `danger`.
- `size`: `sm`, `md` (default), `lg`.
- `type` default `button`; set `type="submit"` untuk submit form.

## PageHeader

```tsx
<PageHeader
  eyebrow="Manajemen Judul"
  title="Pengajuan Judul Skripsi"
  description="Tinjau pengajuan judul mahasiswa."
  actions={<Button>Ajukan Baru</Button>}
/>
```

`actions` menerima satu atau beberapa elemen (tombol, input pencarian, select). Di layar kecil, aksi turun ke bawah judul.

## Card

```tsx
<Card
  title="Permintaan Jadwal"
  description="Daftar pengajuan terbaru."
  actions={<StatusBadge label="2 menunggu" tone="warning" />}
>
  <p>Isi kartu...</p>
</Card>
```

Tanpa `title`, `description`, dan `actions`, `Card` hanya menjadi wadah berpadding.

## StatusBadge

```tsx
<StatusBadge label="Disetujui" tone="success" />
<StatusBadge label="Ditolak" tone="danger" />
```

Rekomendasi pemetaan status:

| Domain | Nilai | Tone |
|---|---|---|
| Pengajuan judul | `DRAFT` | `neutral` |
| | `SUBMITTED` | `info` |
| | `UNDER_REVIEW` | `warning` |
| | `APPROVED` | `success` |
| | `REJECTED` | `danger` |
| | `WITHDRAWN` | `neutral` |
| Jadwal | `PENDING` | `warning` |
| | `RESCHEDULE_PROPOSED` | `info` |
| | `CONFIRMED` | `success` |
| | `REJECTED` / `CANCELLED` | `danger` |
| | `COMPLETED` | `neutral` |
| Tahap skripsi | `COMPLETED` | `success` |
| | `TITLE_APPROVED` | `warning` |
| | tahap berjalan lainnya | `info` |

Gunakan `SUBMISSION_STATUS_LABEL` dan `SCHEDULE_STATUS_LABEL` sebagai teks badge.

## FormField

```tsx
import { Input, Select, Textarea } from '../../components/ui/FormField';

<form onSubmit={handleSubmit} className="space-y-4">
  <Input label="Judul" required value={title} onChange={...} error={errors.title} />
  <Select label="Rujuk Catatan" hint="Opsional">
    <option>-- Tidak merujuk catatan lain --</option>
  </Select>
  <Textarea label="Abstrak" hint="Opsional" rows={4} />
</form>
```

- `label` wajib; `error` menampilkan pesan dan mengubah warna border.
- `required` menambahkan tanda bintang dan atribut HTML `required`.
- `id` dibuat otomatis dengan `useId()` jika tidak diberikan.

## DataTable

```tsx
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';

interface Row {
  id: string;
  name: string;
}

const columns: DataTableColumn<Row>[] = [
  { key: 'name', header: 'Nama' },
  {
    key: 'actions',
    header: 'Aksi',
    render: (row) => <Button size="sm" variant="outline">Lihat</Button>,
  },
];

<DataTable columns={columns} rows={rows} getRowKey={(row) => row.id} emptyMessage="Belum ada data." />
```

- `render` opsional; tanpa `render`, nilai diambil dari `row[key]`.
- Tabel otomatis bisa di-scroll horizontal di layar kecil.
- Jika `rows` kosong, `DataTable` menampilkan `EmptyState` dengan `emptyMessage`.

## EmptyState, LoadingState, ErrorState

```tsx
<EmptyState title="Belum ada berkas" description="Unggah revisi pertama Anda." />
<LoadingState label="Memuat daftar jadwal..." />
<ErrorState message="Gagal memuat data." onRetry={refetch} />
```

Gunakan ketiganya secara konsisten saat nanti terhubung ke API.

## Dialog

```tsx
import { Dialog } from '../../components/ui/Dialog';

<Dialog title="Tetapkan Pembimbing" description="Andi: Sistem Informasi Bimbingan" busy={saving} onClose={close}>
  <form onSubmit={handleSubmit}>...</form>
</Dialog>
```

Fokus berpindah ke dialog saat dibuka dan kembali ke tombol pemicu saat ditutup. Selama `busy`, Escape, klik latar, dan tombol tutup tidak menutup dialog. Pakai `wide` untuk isi berupa tabel, misalnya riwayat pembimbing.

## StageTimeline

```tsx
import { StageTimeline } from '../../components/ui/StageTimeline';

<StageTimeline
  currentStage="GUIDANCE_IN_PROGRESS"
  history={[
    { step: 'TITLE_SUBMITTED', at: '2026-09-01' },
    { step: 'TITLE_APPROVED', at: '2026-09-05' },
    { step: 'SUPERVISOR_ASSIGNED', at: '2026-09-08' },
    { step: 'GUIDANCE_IN_PROGRESS', at: '2026-10-01' },
  ]}
/>
```

- Urutan tahap diambil dari `PROGRESS_STEPS` di `lib/labels.ts`.
- Tahap sebelum `currentStage` ditandai selesai, tahap aktif disorot, sisanya belum dimulai.
- Tanggal diambil dari `history`; jika tidak ada, ditampilkan "Sedang berjalan" atau "Belum dimulai".
- **Tidak ada persentase, angka tahap, atau progress bar numerik** (ADR-009).

## SearchInput, FilterSelect, Pagination

Dipakai bersama di halaman daftar (monitoring progres, pengajuan judul). Nilai pencarian dan filter dikirim ke API sebagai query parameter; halaman berpindah lewat `page`.

```tsx
<SearchInput value={q} onChange={setQ} placeholder="Cari judul atau mahasiswa..." />
<FilterSelect
  value={status}
  onChange={setStatus}
  options={[{ value: 'all', label: 'Semua status' }, { value: 'ACTIVE', label: 'Aktif' }]}
/>
<Pagination page={page} totalPages={meta.totalPages} totalItems={meta.total} onChange={setPage} />
```

- `FilterSelect` memakai `max-w-full` agar tidak melebar di layar kecil.
- `Pagination` tidak dirender bila `totalPages` ≤ 1.

## GuidanceCardLink, InactivityNotice, ThesisCancelledNotice

```tsx
<GuidanceCardLink thesisId={thesis.id} />
<InactivityNotice lastActivityAt={thesis.lastActivityAt} hint="Hubungi mahasiswa bimbingan Anda." />
<ThesisCancelledNotice reason={cancel.reason} changedAt={cancel.changedAt} actorName={cancel.actorName} />
```

- `InactivityNotice` hanya indikator (CLR-009): sistem tidak menegur atau memblokir apa pun.
- `ThesisCancelledNotice` ditampilkan di atas riwayat; data skripsi tetap baca-saja.

## DateRangeFilter

Filter tanggal untuk riwayat yang memakai query `from`/`to`. Nilai disimpan sebagai `YYYY-MM-DD`; `dateRangeParams` (`client/src/lib/dateRange.ts`) mengubahnya menjadi rentang satu hari penuh WIB untuk API.

```tsx
const [range, setRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);

<DateRangeFilter value={range} onChange={(value) => { setRange(value); setPage(1); }} />
// fetchThesisRevisions(thesisId, { page, ...dateRangeParams(range) })
```

Jangan memanggil API selama `isDateRangeInvalid(range)` bernilai `true`; komponen sudah menampilkan pesannya.

## MobileNav

Navigasi di bawah breakpoint `lg` (1024px): tombol hamburger mengambang di kiri atas dan drawer berisi menu dari `getNavItems(role)` (`client/src/config/navigation.ts`), sama dengan `Sidebar`.

- Drawer tertutup saat pindah halaman, menekan Esc, klik backdrop, atau layar melebar ke `lg`.
- Selama drawer terbuka, fokus keyboard berputar di tombol hamburger dan isi drawer, dan scroll halaman dikunci. Saat ditutup, fokus kembali ke tombol hamburger.
- Tombol dan drawer memakai `print:hidden`, jadi tidak ikut tercetak (misalnya kartu bimbingan).
- Konten utama diberi `pt-16 lg:pt-8` di `MainLayout` agar tidak tertutup tombol hamburger.

## Contoh komposisi halaman

```tsx
export function ContohPage() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Monitoring"
        title="Monitoring Progres"
        description="Pantau tahapan skripsi."
      />

      <Card title="Tahapan">
        <StageTimeline currentStage="REVISION_IN_PROGRESS" history={history} />
      </Card>

      <Card title="Daftar Skripsi">
        <DataTable columns={columns} rows={rows} getRowKey={(row) => row.id} />
      </Card>
    </div>
  );
}
```
