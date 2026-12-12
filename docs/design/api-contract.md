# Kontrak REST API `/api/v1`

Kontrak ini menjadi acuan modul backend (`SBS-05` sampai `SBS-11`) dan frontend. Setiap endpoint diberi tag use case (lihat [`use-case.md`](use-case.md)). Hak akses rinci ada di [`rbac-matrix.md`](rbac-matrix.md).

Status: **rancangan final SBS-03**, diperbarui v1.1 (`DCR-001`, CLR-007–CLR-013). Endpoint dianggap terimplementasi setelah kode dan pengujiannya di-merge ke `main`.

## 1. Konvensi umum

- Base path: `/api/v1`. Format JSON (`Content-Type: application/json`), kecuali upload (`multipart/form-data`) dan download (stream file).
- Waktu dikirim dan diterima dalam ISO 8601 UTC (contoh `2026-12-01T03:00:00.000Z`). Frontend menampilkan dalam zona waktu lokal.
- ID berupa UUID. ID yang tidak valid dibalas `400 VALIDATION_ERROR`.
- Autentikasi lewat cookie `HttpOnly` (ADR-005). Request tulis (`POST`, `PATCH`, `PUT`, `DELETE`) wajib menyertakan header `X-CSRF-Token` dan `Origin`/`Referer` yang sah (CLR-003).

### Response sukses

```json
{
  "success": true,
  "message": "Data berhasil diambil",
  "data": {}
}
```

### Response daftar (dengan pagination)

```json
{
  "success": true,
  "message": "Data berhasil diambil",
  "data": [],
  "meta": { "page": 1, "pageSize": 20, "totalItems": 57, "totalPages": 3 }
}
```

### Response error

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Input tidak valid",
    "details": [{ "field": "title", "message": "Judul wajib diisi" }]
  }
}
```

`details` hanya ada pada `VALIDATION_ERROR`. Detail error internal tidak pernah dikirim.

### Kode error

| HTTP | `code` | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Params/query/body tidak valid |
| 401 | `UNAUTHENTICATED` | Tanpa sesi, sesi kedaluwarsa, atau sesi dicabut |
| 401 | `INVALID_CREDENTIALS` | Login gagal (pesan umum) |
| 403 | `FORBIDDEN` | Role tidak berhak atas aksi |
| 403 | `CSRF_INVALID` | Token CSRF atau Origin/Referer tidak sah |
| 404 | `NOT_FOUND` | Resource tidak ada **atau** di luar scope pengguna |
| 409 | `ACTIVE_SUBMISSION_EXISTS` | Mahasiswa sudah punya pengajuan aktif |
| 409 | `INVALID_STATE_TRANSITION` | Aksi tidak sah untuk status saat ini |
| 409 | `SCHEDULE_CONFLICT` | Slot 60 menit dosen bentrok (CLR-004) |
| 409 | `SUPERVISOR_REQUIRED` | Thesis belum memiliki pembimbing aktif |
| 409 | `THESIS_COMPLETED` | Thesis sudah selesai dan baca-saja |
| 409 | `THESIS_CANCELLED` | Thesis sudah dihentikan prodi dan baca-saja (`DCR-001`) |
| 409 | `THESIS_ALREADY_EXISTS` | Mahasiswa sudah memiliki skripsi `ACTIVE`/`COMPLETED` (`DCR-001`) |
| 409 | `EMAIL_ALREADY_USED` | Email sudah terdaftar |
| 409 | `NOTE_ALREADY_CORRECTED` | Catatan dosen sudah punya koreksi; ralat dibuat atas koreksi terbarunya (`DCR-002`) |
| 413 | `FILE_TOO_LARGE` | File > 10.485.760 byte |
| 415 | `UNSUPPORTED_FILE_TYPE` | Bukan PDF/DOCX valid |
| 429 | `TOO_MANY_REQUESTS` | Pembatasan percobaan login (jika diterapkan) |
| 500 | `INTERNAL_ERROR` | Kesalahan tak terduga (tanpa detail) |

### Pagination, pencarian, dan filter

- Query umum: `page` (≥ 1, default 1), `pageSize` (1–100, default 20), `q` (teks cari, maks 100 karakter), `sort` (allowlist per endpoint).
- Filter hanya menerima parameter dalam allowlist endpoint. Parameter yang tidak dikenal dibalas `400`.
- Scope role diterapkan **sebelum** filter.

## 2. Autentikasi dan pengguna

| Method | Endpoint | Akses | UC | Keterangan |
|---|---|---|---|---|
| `GET` | `/health` | Publik | — | Health check tanpa detail internal |
| `POST` | `/auth/login` | Publik | UC-01 | Body `{ email, password }` → cookie sesi + profil (`id`, `name`, `email`, `role`, `identityNumber`) |
| `POST` | `/auth/logout` | Login | UC-01 | Cabut sesi, hapus cookie |
| `GET` | `/auth/me` | Login | UC-01 | Profil user aktif, termasuk `identityNumber` (CLR-015) |
| `GET` | `/auth/csrf` | Login | UC-01 | Token CSRF untuk request tulis |
| `GET` | `/users` | ADMIN | UC-02 | Filter: `q` (nama/email/nomor identitas), `role`, `status` |
| `POST` | `/users` | ADMIN | UC-02 | Body `{ name, email, identityNumber, password, role }`. `role` hanya `MAHASISWA` atau `DOSEN` (CLR-017). `identityNumber` wajib dan mengikuti CLR-015 |
| `GET` | `/users/:id` | ADMIN | UC-02 | Tanpa `passwordHash` |
| `PATCH` | `/users/:id` | ADMIN | UC-02 | Field diizinkan: `name`, `email`, `identityNumber`, `role`, `password` |
| `DELETE` | `/users/:id` | ADMIN | UC-02 | Menonaktifkan (`status = INACTIVE`) dan mencabut sesi, tanpa menghapus baris |
| `POST` | `/users/:id/activate` | ADMIN | UC-02 | Mengaktifkan kembali akun `INACTIVE` (CLR-017). Akun yang sudah aktif dikembalikan tanpa perubahan |

Validasi: email format valid dan unik (huruf kecil), password minimal 8 karakter, `role` dalam enum. Nomor identitas mengikuti CLR-015: NIM 10 digit dengan digit pertama `0`–`3` untuk `MAHASISWA`, NIP 18 digit (tanggal lahir valid, bulan TMT `01`–`12`, digit jenis kelamin `1`/`2`) untuk `DOSEN`, dan kosong untuk `ADMIN`. Spasi dibuang sebelum disimpan. Aturan ini diperiksa saat akun dibuat dan saat `role` atau `identityNumber` diubah; pelanggaran ditolak `400 VALIDATION_ERROR` pada field `identityNumber`. Nomor yang sudah dipakai akun lain ditolak dengan field yang sama. Admin tidak dapat menonaktifkan akunnya sendiri. Perubahan `role` ditolak `409 INVALID_STATE_TRANSITION` bila akun sudah memiliki data akademik atau bila admin mengubah role akunnya sendiri (CLR-007). Penonaktifan ditolak `409 INVALID_STATE_TRANSITION` bila target masih menjadi pembimbing aktif pada skripsi `ACTIVE` atau masih memiliki skripsi `ACTIVE` (CLR-013).

Akun admin (CLR-017): `POST /users` dengan `role: ADMIN` ditolak `400 VALIDATION_ERROR` pada field `role`. Perubahan role menjadi atau dari `ADMIN`, serta `PATCH`, `DELETE`, atau aktivasi pada akun `ADMIN` lain, ditolak `409 INVALID_STATE_TRANSITION`. Admin tetap boleh mengubah nama, email, dan password akunnya sendiri. Akun admin dibuat dan dikelola lewat perintah `admin:upsert` di server (`docs/deployment.md` §7.2), bukan lewat API.

## 3. Pengajuan judul

| Method | Endpoint | Akses | UC | Keterangan |
|---|---|---|---|---|
| `GET` | `/title-submissions` | ADMIN, MAHASISWA (S) | UC-03, UC-12 | Filter: `q` (judul/nama mahasiswa), `status`, `from`, `to`. `from`/`to` menyaring `createdAt`; tanggal saja (`YYYY-MM-DD`) dihitung inklusif satu hari penuh (UTC) |
| `POST` | `/title-submissions` | MAHASISWA | UC-11 | Body `{ title, abstract? }` → `DRAFT`. `409 ACTIVE_SUBMISSION_EXISTS` jika sudah ada yang aktif |
| `GET` | `/title-submissions/:id` | ADMIN, MAHASISWA (S) | UC-03, UC-12 | Termasuk riwayat `decisions` |
| `PATCH` | `/title-submissions/:id` | MAHASISWA (S) | UC-11 | Ubah `title`/`abstract`, hanya pada status `DRAFT` |
| `POST` | `/title-submissions/:id/submit` | MAHASISWA (S) | UC-11 | `DRAFT → SUBMITTED`, isi `submittedAt` |
| `POST` | `/title-submissions/:id/withdraw` | MAHASISWA (S) | UC-11 | Status aktif → `WITHDRAWN`, body `{ note? }` |
| `POST` | `/title-submissions/:id/start-review` | ADMIN | UC-03 | `SUBMITTED → UNDER_REVIEW` |
| `PATCH` | `/title-submissions/:id/review` | ADMIN | UC-03 | Hanya dari `UNDER_REVIEW` (CLR-012). Body `{ decision: "APPROVED" \| "REJECTED", note }`. `note` wajib untuk `REJECTED`. `APPROVED` membuat Thesis secara atomik dan mengembalikan `thesisId`. `APPROVED` untuk mahasiswa `INACTIVE` → `409 INVALID_STATE_TRANSITION` (CLR-013) |

Validasi: `title` 10–255 karakter, `abstract` maks 5.000 karakter, `note` (withdraw dan review) maks 500 karakter. State machine: CLR-005 dan CLR-012. `POST /title-submissions`, `/submit`, dan `review` dengan `APPROVED` ditolak `409 THESIS_ALREADY_EXISTS` bila mahasiswa sudah memiliki skripsi `ACTIVE`/`COMPLETED` (`DCR-001`).

## 4. Thesis, pembimbing, dan progres

| Method | Endpoint | Akses | UC | Keterangan |
|---|---|---|---|---|
| `GET` | `/theses` | Semua (S) | UC-05, UC-06, UC-12 | Filter: `q` (judul/nama mahasiswa), `stage`, `status`, `supervisorId` (ADMIN saja), `inactive` (hanya nilai `true`: skripsi `ACTIVE` tanpa aktivitas 30 hari, CLR-009). Item memuat `lastActivityAt`, `isInactive`, dan `completedGuidanceSchedules` |
| `GET` | `/theses/:id` | Semua (S) | UC-05, UC-06, UC-12 | Termasuk pembimbing aktif dan field indikator yang sama dengan item daftar. `sourceSubmission.decisions` hanya untuk ADMIN & mahasiswa pemilik (UC-12); DOSEN menerima objek tanpa `decisions`. `revisions`, `guidanceSchedules`, dan `lecturerNotes` berisi maks. 20 item terbaru, jumlah lengkapnya di `counts`; daftar lengkap lewat endpoint SBS-08–SBS-10 |
| `PATCH` | `/theses/:id/supervisor-assignment` | ADMIN | UC-04 | Body `{ supervisorId, endReason? }`. `endReason` wajib saat mengganti pembimbing |
| `GET` | `/theses/:id/supervisor-assignments` | Semua (S) | UC-04, UC-12 | ADMIN melihat seluruh riwayat, DOSEN/MAHASISWA hanya assignment aktif |
| `GET` | `/theses/:id/stage-history` | Semua (S) | UC-05, UC-10, UC-15 | Timeline tahap + `TITLE_SUBMITTED` dari `submittedAt` pengajuan asal |
| `POST` | `/theses/:id/complete` | DOSEN (S) | UC-10 | CLR-001. Hanya dari `REVISION_IN_PROGRESS`, body `{ note? }` |
| `POST` | `/theses/:id/cancel` | ADMIN | UC-05 | `DCR-001`. Body `{ reason }` (wajib, 10–500 karakter). Hanya dari `status = ACTIVE`; jadwal terbuka ikut dibatalkan |
| `GET` | `/theses/:id/guidance-card` | Semua (S) | UC-05, UC-10, UC-15 | CLR-010. Tanpa query parameter. Isi: `thesis`, `student` (nama, NIM), `supervisor` (aktif, atau terakhir dengan `isActive: false`), `sessions` (sesi `COMPLETED` urut waktu, maks. 100, masing-masing dengan `completedAt`, `completedBy`, dan `notes` tertaut beserta koreksinya; setiap catatan membawa `correctsNoteId`), `summary { completed, minimum: 8, fulfilled }`, `truncated`, dan `generatedAt` |
| `GET` | `/dashboard/summary` | Semua (S) | UC-05, UC-10, UC-15 | Ringkasan sesuai role (jumlah per status/tahap, jadwal mendatang). ADMIN: `inactiveTheses`; DOSEN: `inactiveStudents` (CLR-009) |

Tidak ada endpoint untuk menulis tahap atau persentase secara manual (ADR-009).

Penulisan pada Thesis yang tidak `ACTIVE` (jadwal baru dan aksi jadwal, upload revisi, catatan baru, `/complete`) ditolak `409 THESIS_COMPLETED` atau `409 THESIS_CANCELLED` sesuai statusnya (CLR-001, `DCR-001`).

## 5. Jadwal bimbingan

| Method | Endpoint | Akses | UC | Keterangan |
|---|---|---|---|---|
| `GET` | `/theses/:id/schedules` | Semua (S) | UC-07, UC-13 | Filter: `status`, `from`, `to` |
| `GET` | `/schedules` | Semua (S) | UC-07, UC-13 | Daftar lintas Thesis sesuai scope. Filter: `status`, `from`, `to`, `q` (topik/nama mahasiswa) |
| `POST` | `/theses/:id/schedules` | MAHASISWA (S) | UC-13 | Body `{ scheduledAt, topic, locationOrLink? }` → `PENDING` |
| `GET` | `/schedules/:id` | Semua (S) | UC-07, UC-13 | Termasuk riwayat event |
| `POST` | `/schedules/:id/decision` | DOSEN (S) | UC-07 | Body `{ action: "CONFIRM" \| "REJECT", reason? }` |
| `POST` | `/schedules/:id/reschedule` | DOSEN (S), MAHASISWA (S) | UC-07, UC-13 | Body `{ proposedTime, reason? }`, dari `PENDING`/`CONFIRMED` |
| `POST` | `/schedules/:id/reschedule-response` | Pihak penerima (S) | UC-07, UC-13 | Body `{ action: "ACCEPT" \| "DECLINE" }` |
| `POST` | `/schedules/:id/cancel` | DOSEN (S), MAHASISWA (S) | UC-07, UC-13 | Body `{ reason }` (wajib) |
| `POST` | `/schedules/:id/complete` | DOSEN (S) | UC-07 | `CONFIRMED → COMPLETED` |

Validasi: `scheduledAt`/`proposedTime` harus di masa depan, `topic` 3–200 karakter, `reason` 3–500 karakter. Cek bentrok slot 60 menit: CLR-004 dan CLR-014. Jadwal terlewat (CLR-008): respons membawa `isOverdue`; `CONFIRM` dan `ACCEPT` atas waktu yang sudah lewat ditolak `409 INVALID_STATE_TRANSITION`. State machine: [`../../database/erd.md`](../../database/erd.md#guidanceschedule-adr-008).

## 6. Revisi

| Method | Endpoint | Akses | UC | Keterangan |
|---|---|---|---|---|
| `GET` | `/theses/:id/revisions` | Semua (S) | UC-08, UC-14 | Metadata versi (tanpa `storedFileName`). Filter: `from`, `to` |
| `POST` | `/theses/:id/revisions` | MAHASISWA (S) | UC-14 | `multipart/form-data`: `file` (wajib), `summaryOfChanges` (opsional) |
| `GET` | `/revisions/:id/download` | Semua (S) | UC-08, UC-14 | Stream file dengan `Content-Disposition: attachment` memakai `originalFileName` |

Validasi file (ADR-011): ekstensi `.pdf`/`.docx`, MIME sesuai, signature/struktur valid, ukuran 1–10.485.760 byte. Reverse proxy mengizinkan body sedikit lebih besar dari batas ini untuk overhead multipart.

## 7. Catatan dosen

| Method | Endpoint | Akses | UC | Keterangan |
|---|---|---|---|---|
| `GET` | `/theses/:id/notes` | Semua (S) | UC-09, UC-15 | Urut terbaru, filter `from`, `to` |
| `POST` | `/theses/:id/notes` | DOSEN (S) | UC-09 | Body `{ content, revisionId?, scheduleId?, correctsNoteId? }` |

Tidak ada `PATCH`/`DELETE` untuk catatan (ADR-010). `content` 1–5.000 karakter. ID yang ditautkan harus milik Thesis yang sama.

Koreksi (`DCR-002`):

- Satu catatan dikoreksi paling banyak sekali. Koreksi kedua atas catatan yang sama dibalas `409 NOTE_ALREADY_CORRECTED`, termasuk bila dua request datang bersamaan (index unik `LecturerNote_correctsNoteId_key`).
- Ralat berikutnya dibuat atas koreksinya, sehingga koreksi membentuk rantai A → B → C.
- Setiap item `GET` dan respons `POST` membawa `latestCorrection`: ujung rantai koreksi catatan itu (`{ id, content, createdAt, revisionId, scheduleId }`), atau `null` bila belum dikoreksi. Untuk A dan B pada contoh di atas nilainya C, walaupun C berada di halaman lain atau di luar filter tanggal.

## 8. Modul CRUD utama (syarat minimal 3 CRUD)

| Modul | Create | Read | Update | Delete (aman) |
|---|---|---|---|---|
| Pengguna | `POST /users` | `GET /users`, `/users/:id` | `PATCH /users/:id` | `DELETE /users/:id` = nonaktifkan |
| Pengajuan judul | `POST /title-submissions` | `GET /title-submissions`, `/:id` | `PATCH /:id`, `/submit`, `/review` | `/withdraw` = tarik (riwayat tetap) |
| Jadwal bimbingan | `POST /theses/:id/schedules` | `GET /schedules`, `/schedules/:id` | `/decision`, `/reschedule`, `/reschedule-response`, `/complete` | `/cancel` = batalkan beralasan |
