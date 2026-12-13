# Komponen UI Bersama (Frontend)

Dokumen ini menjelaskan komponen presentasional di `client/src/components/ui/` dan pola halaman yang dipakai semua fitur. Fondasinya dibuat di SBS-12 dan diperluas di SBS-23 (perbaikan UI/UX menyeluruh). Komponen hanya mengatur tampilan; **pengecekan hak akses tetap dilakukan di backend** (lihat `docs/design/rbac-matrix.md`).

## Aturan umum

- Impor dari jalur komponennya, misalnya `import { Sheet } from '../../components/ui/Sheet';`.
- Warna memakai token tema di `client/src/index.css`: `primary`, `primary-hover`, `canvas`, `frame`, `surface-muted`, `ink`, `carbon`, `border-subtle`, status `success`/`warning`/`error`, dan `bg-brand-gradient` untuk elemen hijau khas (sidebar, drawer, login). Jangan menulis hex baru di komponen.
- Teks status dan label tahapan diambil dari `client/src/lib/labels.ts` (`SUBMISSION_STATUS_LABEL`, `SCHEDULE_STATUS_LABEL`, `sourceEventLabel`, dan lainnya). **UUID dan enum mentah tidak boleh tampil ke pengguna.**
- Progres skripsi tidak memakai persentase atau progress bar numerik. Gunakan `StageTimeline` (ADR-009).
- Form hanya memakai field yang ada di `database/erd.md`.

## Pola halaman

Setiap halaman fitur disusun dengan urutan yang sama:

1. `PageContainer` sebagai pembungkus.
2. `PageHeader` berisi judul, deskripsi singkat, dan **satu aksi utama** (misalnya "Ajukan Jadwal").
3. `Toolbar` untuk pencarian dan filter, di bawah header. Filter tidak dimasukkan ke `PageHeader.actions`.
4. Daftar dengan `DataTable` (atau kartu ringkas) + `Pagination`, atau `Tabs` bila daftar terbagi per status.
5. **Form dan detail dibuka di `Sheet`** dari tombol: panel kanan di desktop, bottom sheet di mobile. Halaman tidak menampilkan form terbuka secara permanen.
6. Umpan balik:
   - sukses → toast (`useToast`), boleh dengan tautan langkah berikutnya;
   - error form → `Alert tone="danger"` di dalam Sheet;
   - error memuat → `ErrorState`;
   - aksi destruktif atau final (hentikan, nonaktifkan, tolak, tandai selesai) → `ConfirmDialog`, dengan alasan wajib bila aturan bisnis memintanya. `window.confirm` tidak dipakai.

```tsx
export function ContohPage() {
  const [open, setOpen] = useState(false);
  const toast = useToast();

  return (
    <PageContainer>
      <PageHeader
        title="Jadwal Bimbingan"
        description="Ajukan dan pantau sesi bimbingan."
        actions={<Button onClick={() => setOpen(true)}>Ajukan Jadwal</Button>}
      />
      <Toolbar>
        <SearchInput label="Cari jadwal" value={q} onChange={setQ} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      </Toolbar>
      <Card flush>
        <DataTable columns={columns} rows={rows} loading={loading} getRowKey={(row) => row.id} />
      </Card>
      <Pagination page={page} totalPages={meta.totalPages} totalItems={meta.total} onChange={setPage} />

      <ScheduleFormSheet
        open={open}
        onClose={() => setOpen(false)}
        onCreated={() => toast.show({ title: 'Permintaan jadwal terkirim', tone: 'success' })}
      />
    </PageContainer>
  );
}
```

### Deep link

Halaman membaca parameter URL agar tautan dari dashboard, badge menu, dan toast langsung membuka tempat aksinya:

| Parameter | Dipakai di | Efek |
|---|---|---|
| `?open=new` | Jadwal, Catatan, Pengajuan Judul | Membuka Sheet form baru |
| `?open=upload` | Berkas Revisi (mahasiswa) | Membuka Sheet unggah |
| `?thesis=<id>` | Jadwal, Revisi, Catatan, Progres (dosen/admin) | Memilih skripsi; konteks dibawa antar halaman. Bila tidak ada di daftar bimbingan, `ThesisPicker` menampilkan pemberitahuan dan form tidak dibuka |
| `?schedule=<id>` | Catatan (dosen) | Sheet catatan dengan sesi tertaut |
| `?assign=<id>` | Skripsi & Pembimbing | Membuka Sheet tetapkan pembimbing |
| `?view=unassigned` | Skripsi & Pembimbing | Tab "Tanpa pembimbing" |
| `?tab=perlu` | Jadwal | Tab "Perlu tanggapan". Tanpa parameter, tab bawaan dipilih sekali dari jumlah badge saat halaman dibuka |
| `?status=`, `?stage=`, `?activity=inactive` | Monitoring Progres (admin) | Filter daftar |

## Ringkasan komponen

| Komponen | Props utama | Kegunaan |
|---|---|---|
| `PageContainer` | `children`, `className?` | Pembungkus halaman (lebar maksimum + jarak antarbagian) |
| `PageHeader` | `title`, `description?`, `eyebrow?`, `actions?`, `back?` | Judul halaman, aksi utama, tombol kembali |
| `Toolbar` | `children`, `end?`, `label?` | Baris filter di bawah header |
| `Card` | `title?`, `description?`, `actions?`, `flush?` | Wadah konten; `flush` tanpa padding untuk tabel |
| `Button` | `variant`, `size`, `loading?` | Tombol aksi |
| `IconButton` | `icon`, `aria-label` (wajib), `variant?` | Tombol ikon saja |
| `StatusBadge` | `label`, `tone` | Badge status |
| `ThesisStageBadges` | `stage`, `status`, `children?` | Badge tahap skripsi, ditambah badge status bila skripsi tidak `ACTIVE` dan labelnya berbeda dari tahap |
| `Avatar` | `name`, `size?`, `variant?` | Inisial nama (gelar dibuang) |
| `StatCard` / `StatGrid` | `label`, `value`, `hint?`, `icon?`, `tone?`, `to?` / `columns?` | Kartu angka ringkas, bisa berupa tautan |
| `ActionPanel` | `title`, `items`, `loading?` | Panel "Perlu tindakan" / "Langkah berikutnya" di dashboard |
| `Tabs` | `items`, `value`, `onChange`, `label` | Tab dengan jumlah dan penanda perhatian |
| `DataTable` | `columns`, `rows`, `loading?`, `emptyMessage?`, `emptyAction?` | Tabel di desktop, daftar kartu di mobile |
| `Pagination` | `page`, `totalPages`, `totalItems`, `onChange` | Navigasi halaman server-side |
| `SearchInput` | `label` (wajib), `value`, `onChange`, `placeholder?` | Input pencarian berlabel |
| `FilterSelect` | `label` (wajib), `value`, `onChange`, `options` | Dropdown filter; `'all'` berarti tanpa filter |
| `DateRangeFilter` | `value`, `onChange` | Filter rentang tanggal `from`/`to` |
| `Input`, `Textarea`, `Select` | `label`, `error?`, `hint?`, `required?` | Kontrol form berlabel |
| `Sheet` | `open`, `onClose`, `title`, `footer?`, `onSubmit?`, `busy?`, `dirty?`, `size?` | Panel form/detail |
| `Dialog` | `open?`, `title`, `onClose`, `footer?`, `busy?`, `wide?` | Dialog kecil di tengah |
| `ConfirmDialog` | `open`, `title`, `confirmLabel`, `tone?`, `reason?`, `onConfirm` | Konfirmasi, opsional dengan alasan |
| `Alert` | `tone`, `title?`, `children`, `action?` | Pesan di dalam halaman/panel |
| `ToastProvider` / `useToast` | `show({ title, description?, tone?, action? })` | Notifikasi singkat setelah aksi |
| `EmptyState` | `title`, `description?`, `action?`, `icon?` | Kondisi kosong + langkah berikutnya |
| `LoadingState`, `Skeleton`, `ListSkeleton` | `label?`, `rows?` | Kondisi memuat |
| `ErrorState` | `message`, `onRetry?` | Kondisi gagal memuat |
| `StageTimeline` | `currentStage`, `history?`, `stopped?` | Tahapan skripsi tanpa persentase |
| `GuidanceCardLink` | `thesisId`, `size?`, `label?` | Tautan kartu bimbingan (CLR-010) |
| `InactivityNotice` | `lastActivityAt`, `hint` | Penanda tanpa aktivitas > 30 hari (CLR-009) |
| `ThesisCancelledNotice` | `reason`, `changedAt?`, `actorName?` | Pemberitahuan skripsi dihentikan (`DCR-001`) |
| `ActiveSupervisor` | `thesisId` | Nama dan email pembimbing aktif (`SBS-06`) |

Hook pendukung di `client/src/hooks/`: `useToast`, `useDebouncedValue` (debounce pencarian, 300 ms), `useActionCounts` (jumlah badge menu), `useMediaQuery`, `useModalBehavior` (focus trap, Esc, scroll lock untuk Sheet/Dialog/drawer), `useRetained` (mempertahankan isi panel selama animasi tutup), dan `useApiData`.

## Layout

Komponen di `client/src/components/layout/` dipasang sekali oleh router lewat `MainLayout`. Halaman fitur tidak mengimpornya.

- **`MainLayout`:**
  - ≥1024 px (`lg`): kanvas putih membulat di atas latar `frame`, digeser dari sidebar.
  - <1024 px: tanpa kanvas; konten langsung di latar `canvas` dengan padding `px-4`.
  - Memasang `ToastProvider`, `ActionCountsProvider`, dan tautan "Lewati ke konten".
- **`Sidebar` (≥1024 px):** pill hijau melayang selebar 72 px yang melebar ke 260 px.
  - Melebar saat hover (jeda buka sekitar 120 ms, jeda tutup sekitar 150 ms) dan saat fokus keyboard masuk.
  - Tombol "Perlebar menu" mengunci sidebar tetap terbuka, untuk perangkat tanpa hover.
  - **Geometri tetap:** setiap baris punya kolom ikon 40 px pada posisi x yang sama. Hanya lebar pill yang beranimasi; label memudar masuk setelah pill melebar dan memudar keluar sebelum pill menyempit, sehingga ikon tidak bergeser dan teks tidak terpotong.
  - Menu aktif memakai `aria-current="page"`. Badge jumlah dari `useActionCounts` tetap terlihat saat sidebar tertutup.
- **`MobileNav` (<1024 px):** bar atas sticky berisi tombol menu, judul halaman (`getPageTitle` di `config/navigation.ts`), dan avatar, ditambah drawer hijau dari kiri.
  - Drawer tertutup saat pindah halaman, menekan Esc, klik latar, atau layar melebar ke `lg`.
  - Selama drawer terbuka, fokus terkunci di dalamnya dan scroll halaman dikunci.
- **`ProfileDialog`:** panel "Profil Saya" *read-only* (`Dialog`) yang dibuka dari blok profil `Sidebar`, avatar topbar `MobileNav`, dan blok profil di drawer. Isinya nama, role, email, dan NIM/NIP (CLR-015); untuk mahasiswa juga pembimbing aktif dari `fetchDashboardSummary`. Tombol Tutup dan Keluar. Data akun tidak bisa diubah di sini karena dikelola admin.
- Semua elemen navigasi memakai `print:hidden`.
- **`NotFoundPage`** (`pages/`): rute `*` di dalam layout terautentikasi. Saat login menampilkan `EmptyState` "Halaman tidak ditemukan" dengan tautan ke Dashboard; tanpa sesi, `RequireAuth` tetap mengarahkan ke `/login`.

## Sheet

Panel untuk form dan detail. Di ≥768 px meluncur dari kanan (`md` 480 px, `lg` 640 px); di bawahnya tampil sebagai bottom sheet (`max-h-[92dvh]`) dengan pegangan yang bisa digeser turun untuk menutup.

```tsx
<Sheet
  open={open}
  onClose={close}
  title="Ajukan Jadwal Bimbingan"
  description="Pembimbing akan mengonfirmasi atau mengusulkan waktu lain."
  onSubmit={handleSubmit}
  busy={saving}
  dirty={isDirty}
  footer={
    <>
      <Button variant="outline" onClick={close}>Batal</Button>
      <Button type="submit" loading={saving}>Kirim</Button>
    </>
  }
>
  {error && <Alert tone="danger" role="alert">{error}</Alert>}
  <Input label="Topik" required value={topic} onChange={...} />
</Sheet>
```

- Dengan `onSubmit`, isi dan footer dibungkus `<form>`, sehingga tombol `type="submit"` di footer berfungsi.
- Footer menempel di bawah dan tetap terlihat walaupun form panjang.
- Focus trap, Esc, klik latar, scroll lock, dan fokus kembali ke tombol pemicu diatur `useModalBehavior`.
- Selama `busy`, panel tidak bisa ditutup. Bila `dirty`, menutup panel meminta konfirmasi agar isian tidak hilang.
- Saat Sheet atau Dialog terbuka, `overlayRegistry` menandai `<html data-overlay>` dan toast berpindah supaya tidak menutupi tombol footer: ke atas layar di mobile, ke kiri panel di desktop.

## Dialog dan ConfirmDialog

`Dialog` untuk konten singkat di tengah layar, dengan perilaku modal yang sama seperti `Sheet`. `ConfirmDialog` dibangun di atasnya untuk konfirmasi:

```tsx
<ConfirmDialog
  open={Boolean(target)}
  title="Hentikan skripsi?"
  message="Mahasiswa tidak dapat lagi mengajukan jadwal atau mengunggah revisi."
  confirmLabel="Hentikan"
  tone="danger"
  reason={{ label: 'Alasan penghentian', required: true, minLength: 10, maxLength: 500 }}
  onConfirm={(reason) => cancelThesis(target.id, reason)}
  onClose={() => setTarget(null)}
/>
```

- `onConfirm` boleh mengembalikan Promise. Selama berjalan, dialog terkunci dan tombol menampilkan status memuat. Bila Promise ditolak, pesan error tampil di dalam dialog dan dialog tetap terbuka.
- Dengan `reason`, alasan diperiksa saat tombol konfirmasi ditekan. Bila kosong (untuk alasan wajib) atau kurang dari `minLength`, pesan tampil di dialog dan `onConfirm` tidak dipanggil. Alasan opsional boleh kosong.

`Dialog` juga dipakai untuk **membaca** sesuatu tanpa meninggalkan halaman. Contohnya `SessionNotesDialog` (`pages/jadwal/`): tombol **Lihat Catatan** pada sesi berstatus Selesai di halaman Jadwal (mahasiswa dan dosen) membuka dialog `wide` berisi catatan sesi itu saja, termasuk koreksinya. Footer berisi tautan "Semua catatan" (`/app/catatan?thesis=<id>`), dan untuk dosen juga "Tulis Catatan Sesi" (`?schedule=<id>&open=new`) bila skripsinya masih aktif. Catatan yang sudah dikoreksi diberi tanda "Sudah dikoreksi" (`latestCorrection` dari server, ditambah `markCorrected` untuk koreksi di daftar yang sama). Untuk menulis atau mengubah tetap memakai `Sheet`.

Form koreksi (`NoteFormSheet` dengan `correcting`) mewarisi `scheduleId` dan `revisionId` catatan asal, sehingga koreksi tetap berada di sesi dan berkas yang sama. Satu catatan hanya boleh dikoreksi sekali (`DCR-002`): `CatatanTimeline` menandai catatan yang punya `latestCorrection` dengan "Sudah dikoreksi" beserta cuplikan koreksi terbarunya, dan tombolnya menjadi **Ralat Koreksi**, yang membuka form untuk koreksi terbaru (`correctionTarget`). Bila server tetap menolak (`409 NOTE_ALREADY_CORRECTED`, mis. dari tab lain), form menampilkan pesannya dan riwayat dimuat ulang. Kartu bimbingan memberi label "Koreksi" pada koreksi dan mencoret catatan yang sudah diralat ("diralat").

## Toast

```tsx
const toast = useToast();
toast.show({
  title: 'Judul disetujui',
  tone: 'success',
  action: { label: 'Tetapkan pembimbing', to: `/app/skripsi?assign=${thesisId}` },
});
```

- Hilang otomatis setelah 4,5 detik, atau 8 detik bila ada `action`. Wadahnya `aria-live` sehingga dibacakan pembaca layar.
- Toast hanya untuk sukses atau informasi singkat. Error yang perlu dibaca atau diperbaiki memakai `Alert`.

## Alert

```tsx
<Alert tone="warning" title="Belum ada pembimbing">
  Jadwal bisa diajukan setelah admin menetapkan pembimbing.
</Alert>
```

`tone`: `info`, `success`, `warning`, `danger`. `InactivityNotice` dan `ThesisCancelledNotice` memakai `Alert`.

## DataTable

```tsx
const columns: DataTableColumn<Row>[] = [
  { key: 'title', header: 'Judul', mobile: 'title', className: 'min-w-[16rem]' },
  { key: 'status', header: 'Status', mobile: 'meta', render: (row) => <StatusBadge {...statusOf(row)} /> },
  { key: 'createdAt', header: 'Diajukan', mobileLabel: 'Tanggal', render: (row) => formatDate(row.createdAt) },
  { key: 'actions', header: 'Aksi', mobile: 'actions', align: 'right', render: (row) => <RowActions row={row} /> },
];

<DataTable columns={columns} rows={rows} loading={loading} emptyMessage="Belum ada pengajuan." />
```

- ≥768 px: `<table>` biasa. Kolom panjang (judul, catatan) diberi lebar minimum agar tidak terpecah per huruf.
- <768 px: setiap baris menjadi kartu berlabel. Opsi `mobile` per kolom:
  - `title`: judul kartu;
  - `meta`: badge di samping judul;
  - `actions`: baris tombol di bawah kartu, selebar kartu;
  - `hidden`: tidak tampil di mobile;
  - tanpa opsi: baris "label: nilai", dengan label dari `mobileLabel` atau `header`.
- `loading` menampilkan skeleton. Daftar kosong menampilkan `EmptyState` dengan `emptyMessage`, `emptyDescription`, dan `emptyAction`.

## Tabs

```tsx
<Tabs
  label="Status jadwal"
  value={tab}
  onChange={setTab}
  items={[
    { id: 'mendatang', label: 'Mendatang', count: 2 },
    { id: 'perlu', label: 'Perlu tanggapan', count: 1, attention: true },
    { id: 'riwayat', label: 'Riwayat' },
  ]}
>
  {content}
</Tabs>
```

Mengikuti pola WAI-ARIA `tablist`: panah kiri/kanan, Home, dan End memindah tab. Di layar sempit tab bisa digulir, dengan tepi memudar sebagai tanda ada tab lain, dan tab terpilih selalu digulir ke area terlihat.

## StatCard, StatGrid, ActionPanel

```tsx
<StatGrid columns={3}>
  <StatCard label="Sesi Selesai" value="3/8" icon={CalendarCheck} hint="Minimal 8 sesi" />
  <StatCard label="Versi Revisi" value={4} icon={FileText} to="/app/revisi" />
</StatGrid>
```

- `StatGrid` dua kolom di mobile; kartu terakhir yang ganjil mengambil satu baris penuh.
- `ActionPanel` menampilkan butir "Perlu tindakan" di dashboard: ikon, judul, jumlah, dan tautan langsung ke tempat aksinya. Bila tidak ada butir, panel menampilkan `emptyTitle`.

## Button dan IconButton

- `variant`: `primary` (default), `secondary`, `outline`, `ghost`, `danger`.
- `size`: `sm`, `md` (default), `lg`. Semua ukuran minimal 40 px tinggi di layar <640 px (target sentuh).
- `loading` menampilkan spinner dan menonaktifkan tombol.
- Untuk `Link` yang tampil sebagai tombol, pakai `buttonClassName(variant, size)` dari `lib/buttonStyles.ts`. Jangan membungkus `<Button>` di dalam `<Link>`.
- `IconButton` wajib punya `aria-label`.

## FormField

```tsx
<Input label="Judul" required value={title} onChange={...} error={errors.title} />
<Textarea label="Abstrak" hint="Opsional" rows={4} />
<Select label="Revisi terkait" hint="Opsional">...</Select>
```

- `label` wajib. `id` dibuat dengan `useId()` bila tidak diberikan, dan label selalu terhubung lewat `htmlFor`.
- `error` mengubah warna border dan dihubungkan lewat `aria-describedby`.
- Fokus memakai border `primary` dan cincin `ring-4 ring-primary/15`; field bermasalah memakai warna rose dan `aria-invalid`.

## StatusBadge

| Domain | Nilai | Tone |
|---|---|---|
| Pengajuan judul | `DRAFT`, `WITHDRAWN` | `neutral` |
| | `SUBMITTED` | `info` |
| | `UNDER_REVIEW` | `warning` |
| | `APPROVED` | `success` |
| | `REJECTED` | `danger` |
| Jadwal | `PENDING` | `warning` |
| | `RESCHEDULE_PROPOSED` | `info` |
| | `CONFIRMED` | `success` |
| | `REJECTED` / `CANCELLED` | `danger` |
| | `COMPLETED` | `neutral` |
| Tahap skripsi | `COMPLETED` | `success` |
| | `TITLE_APPROVED` | `warning` |
| | tahap berjalan lainnya | `info` |

Tahap dan status skripsi ditampilkan lewat `ThesisStageBadges`, bukan dua `StatusBadge` terpisah. Komponen ini tidak menampilkan badge status untuk skripsi `ACTIVE`, dan tidak mengulang label yang sama (skripsi `COMPLETED` cukup satu badge "Selesai"). Skripsi `CANCELLED` mendapat badge "Dihentikan" bertone `danger` di samping tahapnya.

## StageTimeline

```tsx
<StageTimeline currentStage={thesis.currentStage} history={history} stopped={thesis.status === 'CANCELLED'} />
```

- Urutan tahap dari `PROGRESS_STEPS` di `lib/labels.ts`. Tahap sebelum `currentStage` ditandai selesai, tahap aktif disorot.
- Setiap tahap menampilkan `hint`, yaitu pemicunya (CLR-002), misalnya "Sejak sesi bimbingan pertama selesai". Tahap adalah penanda yang hanya maju: bimbingan tetap berlanjut setelah Revisi Berjalan.
- Horizontal di ≥768 px, vertikal di bawahnya (tanpa scroll menyamping).
- `stopped` menandai skripsi yang dihentikan prodi.
- **Tanpa persentase, angka tahap, atau progress bar numerik** (ADR-009).

## SearchInput, FilterSelect, Pagination, DateRangeFilter

- `SearchInput` dan `FilterSelect` wajib punya `label` (dibacakan pembaca layar; tampil sebagai `sr-only`). Nilai pencarian di-debounce dengan `useDebouncedValue` sebelum dikirim ke API sebagai `q`.
- `Pagination` tidak dirender bila `totalPages` ≤ 1. Tombolnya "Sebelumnya"/"Berikutnya", dengan target sentuh 40 px.
- `DateRangeFilter` menyimpan nilai `YYYY-MM-DD`; `dateRangeParams` (`lib/dateRange.ts`) mengubahnya menjadi rentang satu hari penuh WIB untuk API. Jangan memanggil API selama `isDateRangeInvalid(range)` bernilai `true`.

## Gerak (animasi)

Konstanta di `client/src/lib/motion.ts`, sama dengan token `--ease-*` di `index.css`:

| Jenis | Durasi | Easing |
|---|---|---|
| Mikro (hover, tekan) | 150 ms | `cubic-bezier(0.2, 0, 0, 1)` |
| Dialog, toast, tab | 200–250 ms | `cubic-bezier(0.2, 0, 0, 1)` |
| Sheet, drawer, sidebar | 280–320 ms | masuk `cubic-bezier(0.32, 0.72, 0, 1)` |

- Keluar sekitar 70% dari durasi masuk.
- Hanya `transform` dan `opacity` yang dianimasikan, kecuali lebar sidebar. Jangan memakai `transition-all`.
- Daftar panjang (tabel, log) tidak dianimasikan per baris.
- `prefers-reduced-motion` dihormati: komponen memakai `useReducedMotion` dan `index.css` menonaktifkan transisi CSS.

## Aksesibilitas

- Teks bermakna minimal `slate-500` di atas putih (kontras ≥4,5:1), dan tidak ada teks di bawah 12 px.
- Target sentuh minimal 40 px di layar <640 px.
- Fokus keyboard selalu terlihat (`focus-visible:ring-2`).
- Setiap kontrol form, pencarian, dan filter punya label; tombol ikon punya `aria-label`.
- Satu `h1` per halaman (dari `PageHeader`), lalu `h2` untuk judul kartu dan bagian.
- Pesan error memakai `role="alert"`; toast memakai wilayah `aria-live`.
- Pemeriksaan otomatis dengan axe-core di 3 role dan 3 lebar layar dicatat di `docs/testing.md` (Verifikasi SBS-23).
