# Spesifikasi Use Case — Versi v1.0

Diagram: [`baseline-v1.0/use-case-diagram.png`](baseline-v1.0/use-case-diagram.png) (sumber [`use-case-diagram.drawio`](baseline-v1.0/use-case-diagram.drawio)). Aktor, use case, dan relasi di bawah **sama persis** dengan baseline: 3 aktor, 15 use case inti, dan 5 use case pendukung (include/extend).

Semua use case selain UC-01 mensyaratkan sesi login aktif. Setiap akses data melewati pemeriksaan role dan scope di backend ([`rbac-matrix.md`](rbac-matrix.md)). Endpoint dirinci di [`api-contract.md`](api-contract.md). Tabel dirinci di [`../../database/erd.md`](../../database/erd.md).

## Aktor

| Aktor | Role sistem | Deskripsi |
|---|---|---|
| Administrator | `ADMIN` | Pengelola program studi/sistem |
| Dosen Pembimbing | `DOSEN` | Dosen yang menjadi pembimbing utama aktif suatu skripsi |
| Mahasiswa | `MAHASISWA` | Mahasiswa penyusun skripsi |

## Daftar use case

| ID | Nama | Aktor | Modul | Issue |
|---|---|---|---|---|
| UC-01 | Login & Logout (JWT HttpOnly Cookie) | ADMIN, DOSEN, MAHASISWA | Umum | SBS-05 |
| UC-02 | Kelola Akun Pengguna | ADMIN | Administrasi | SBS-06 |
| UC-03 | Tinjau & Putus Pengajuan Judul | ADMIN | Administrasi | SBS-07 |
| UC-04 | Tetapkan / Ganti Pembimbing Utama | ADMIN | Administrasi | SBS-06 |
| UC-05 | Monitor Seluruh Proses & Progres | ADMIN | Administrasi | SBS-11 |
| UC-06 | Lihat Mahasiswa Bimbingan Aktif | DOSEN | Dosen | SBS-06, SBS-11 |
| UC-07 | Tinjau & Kelola Jadwal Bimbingan | DOSEN | Dosen | SBS-08 |
| UC-08 | Unduh & Tinjau Berkas Revisi | DOSEN | Dosen | SBS-09 |
| UC-09 | Tulis Catatan Dosen (Append-Only) | DOSEN | Dosen | SBS-10 |
| UC-10 | Monitor Progres Bimbingan | DOSEN | Dosen | SBS-11 |
| UC-11 | Ajukan & Tarik Pengajuan Judul | MAHASISWA | Mahasiswa | SBS-07 |
| UC-12 | Lihat Status Judul & Pembimbing | MAHASISWA | Mahasiswa | SBS-07, SBS-06 |
| UC-13 | Ajukan & Kelola Jadwal Bimbingan | MAHASISWA | Mahasiswa | SBS-08 |
| UC-14 | Upload & Unduh Riwayat Revisi | MAHASISWA | Mahasiswa | SBS-09 |
| UC-15 | Lihat Catatan Dosen & Progres | MAHASISWA | Mahasiswa | SBS-10, SBS-11 |

### Use case pendukung

| Use case | Relasi | Ke | Makna |
|---|---|---|---|
| Bentuk Entitas Thesis (Transaksi Atomik) | `<<extend>> [Approved]` | UC-03 | Saat judul disetujui, Thesis dibuat dalam transaksi yang sama |
| Catat Histori Tahapan & Keputusan | `<<include>>` | UC-03, UC-04 | Keputusan dan perubahan tahap selalu dicatat |
| Usul / Respon Reschedule & Batalkan (Beralasan) | `<<extend>>` | UC-07, UC-13 | Alur reschedule dan pembatalan jadwal |
| Tambah Catatan Koreksi (Rujuk Catatan Lama) | `<<extend>>` | UC-09 | Koreksi dibuat sebagai catatan baru dengan `correctsNoteId` |
| Validasi Scope & Anti-IDOR | `<<include>>` | UC-08, UC-14 | Unduh/unggah berkas selalu dicek kepemilikannya |

## Spesifikasi

### UC-01 — Login & Logout

- **Aktor:** semua role.
- **Alur utama (login):** pengguna mengisi email dan password → backend memverifikasi hash bcrypt dan `User.status = ACTIVE` → membuat `AuthSession` → mengirim JWT (berisi `jti`) dalam cookie `HttpOnly` → frontend memanggil `GET /auth/me` dan menampilkan dashboard sesuai role.
- **Alur utama (logout):** backend mengisi `AuthSession.revokedAt` dan menghapus cookie.
- **Alternatif:** kredensial salah atau akun `INACTIVE` → `401` dengan pesan umum (tidak membedakan email salah dan password salah).
- **Data:** `User`, `AuthSession`. **ADR:** ADR-005, CLR-003.

### UC-02 — Kelola Akun Pengguna

- **Aktor:** ADMIN.
- **Alur utama:** admin melihat daftar pengguna (cari nama/email, filter role/status, pagination) → membuat akun (password di-hash) → mengubah data yang diizinkan → menonaktifkan akun.
- **Aturan:** menonaktifkan akun mengisi `User.status = INACTIVE` dan mencabut semua sesi aktifnya. Akun tidak dihapus fisik agar riwayat akademik tetap utuh.
- **Data:** `User`, `AuthSession`.

### UC-03 — Tinjau & Putus Pengajuan Judul

- **Aktor:** ADMIN.
- **Alur utama:** admin melihat daftar pengajuan (filter status, cari judul/mahasiswa) → membuka pengajuan `SUBMITTED` dan menandainya `UNDER_REVIEW` → memutus `APPROVED` atau `REJECTED` dengan catatan.
- **Extend [Approved]:** dalam satu transaksi: status `APPROVED` + `SubmissionDecision` + `Thesis` baru (`currentStage = TITLE_APPROVED`, `status = ACTIVE`) + `ThesisStageHistory`.
- **Include:** keputusan dicatat di `SubmissionDecision`.
- **Data:** `TitleSubmission`, `SubmissionDecision`, `Thesis`, `ThesisStageHistory`. **ADR:** ADR-006, CLR-005.

### UC-04 — Tetapkan / Ganti Pembimbing Utama

- **Aktor:** ADMIN.
- **Alur utama:** admin memilih Thesis `ACTIVE` → memilih user `DOSEN` berstatus `ACTIVE` → sistem membuat `SupervisorAssignment` aktif. Untuk penetapan pertama, tahap maju ke `SUPERVISOR_ASSIGNED` dan dicatat di `ThesisStageHistory`.
- **Ganti pembimbing:** dalam satu transaksi, assignment lama ditutup (`endedAt`, `endReason`) dan assignment baru dibuat. Dosen lama langsung kehilangan akses operasional.
- **Data:** `SupervisorAssignment`, `Thesis`, `ThesisStageHistory`. **ADR:** ADR-007, CLR-002.

### UC-05 — Monitor Seluruh Proses & Progres

- **Aktor:** ADMIN.
- **Alur utama:** admin melihat ringkasan dashboard (jumlah pengajuan per status, Thesis per tahap, jadwal mendatang) → membuka daftar Thesis (filter tahap/status/dosen, cari judul/mahasiswa) → melihat timeline tahap dan riwayat assignment.
- **Aturan:** progres berbasis tahapan, tanpa persentase.
- **Data:** semua tabel (baca). **ADR:** ADR-009.

### UC-06 — Lihat Mahasiswa Bimbingan Aktif

- **Aktor:** DOSEN.
- **Alur utama:** dosen membuka daftar Thesis yang assignment-nya aktif atas nama dosen tersebut (cari nama/judul, filter tahap).
- **Aturan:** Thesis dari assignment yang sudah berakhir tidak muncul. Dosen tidak dapat melihat `TitleSubmission` sebelum menjadi pembimbing aktif.
- **Data:** `Thesis`, `SupervisorAssignment`, `User`.

### UC-07 — Tinjau & Kelola Jadwal Bimbingan

- **Aktor:** DOSEN.
- **Alur utama:** dosen melihat permintaan jadwal → mengonfirmasi (`CONFIRMED`) atau menolak (`REJECTED`) → setelah sesi berlangsung, menandai `COMPLETED`.
- **Extend (reschedule & batal):** dosen dapat mengusulkan waktu baru, merespons usulan mahasiswa, atau membatalkan jadwal `CONFIRMED` dengan alasan.
- **Aturan:** cek bentrok slot 60 menit (CLR-004). Jadwal `COMPLETED` pertama memajukan tahap ke `GUIDANCE_IN_PROGRESS` (CLR-002).
- **Data:** `GuidanceSchedule`, `GuidanceScheduleEvent`, `ThesisStageHistory`. **ADR:** ADR-008.

### UC-08 — Unduh & Tinjau Berkas Revisi

- **Aktor:** DOSEN.
- **Alur utama:** dosen melihat daftar versi revisi Thesis bimbingannya → mengunduh versi tertentu melalui endpoint backend.
- **Include (scope & anti-IDOR):** backend memeriksa bahwa revisi milik Thesis dengan assignment aktif atas nama dosen sebelum file dikirim.
- **Data:** `Revision`. **ADR:** ADR-003, ADR-011.

### UC-09 — Tulis Catatan Dosen (Append-Only)

- **Aktor:** DOSEN.
- **Alur utama:** dosen menulis catatan pada Thesis bimbingannya, opsional ditautkan ke revisi atau jadwal tertentu.
- **Extend (koreksi):** dosen membuat catatan baru yang merujuk catatan lama (`correctsNoteId`). Catatan lama tidak berubah.
- **Aturan:** tidak ada edit/hapus. Tautan revisi/jadwal/catatan harus milik Thesis yang sama.
- **Data:** `LecturerNote`. **ADR:** ADR-010.

### UC-10 — Monitor Progres Bimbingan

- **Aktor:** DOSEN.
- **Alur utama:** dosen melihat tahap saat ini dan timeline milestone setiap mahasiswa bimbingan aktif.
- **Aksi tambahan (CLR-001):** jika tahap `REVISION_IN_PROGRESS`, dosen dapat **menandai skripsi selesai** → `currentStage = COMPLETED`, `status = COMPLETED`, dicatat di `ThesisStageHistory`.
- **Data:** `Thesis`, `ThesisStageHistory`, `SupervisorAssignment`. **ADR:** ADR-009.

### UC-11 — Ajukan & Tarik Pengajuan Judul

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa membuat pengajuan (`DRAFT`), mengisi judul dan abstrak, lalu mengirim (`SUBMITTED`).
- **Tarik:** pengajuan `DRAFT`/`SUBMITTED`/`UNDER_REVIEW` dapat ditarik (`WITHDRAWN`) dan dicatat di `SubmissionDecision`.
- **Aturan:** maksimal satu pengajuan aktif, ditegakkan oleh partial unique index. Pengajuan ulang membuat record baru. `studentId` diambil dari sesi.
- **Data:** `TitleSubmission`, `SubmissionDecision`. **ADR:** ADR-006, CLR-005.

### UC-12 — Lihat Status Judul & Pembimbing

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa melihat riwayat pengajuannya beserta keputusan dan catatan admin, lalu melihat Thesis miliknya dan pembimbing utama aktif.
- **Data:** `TitleSubmission`, `SubmissionDecision`, `Thesis`, `SupervisorAssignment`.

### UC-13 — Ajukan & Kelola Jadwal Bimbingan

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa mengajukan jadwal (waktu, topik, lokasi/tautan) untuk Thesis miliknya → status `PENDING` → memantau respons dosen.
- **Extend (reschedule & batal):** mahasiswa dapat mengusulkan waktu baru, merespons usulan dosen, atau membatalkan dengan alasan.
- **Aturan:** Thesis harus memiliki pembimbing aktif. Cek bentrok slot 60 menit (CLR-004). Pesan bentrok tidak menampilkan data mahasiswa lain.
- **Data:** `GuidanceSchedule`, `GuidanceScheduleEvent`. **ADR:** ADR-008.

### UC-14 — Upload & Unduh Riwayat Revisi

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa mengunggah PDF/DOCX ≤ 10.485.760 byte → backend memvalidasi ekstensi, MIME, signature, dan ukuran → menyimpan dengan nama acak di volume privat → membuat `Revision` dengan nomor versi berikutnya. Mahasiswa dapat mengunduh semua versi miliknya.
- **Include (scope & anti-IDOR):** unggah dan unduh hanya untuk Thesis milik mahasiswa tersebut.
- **Aturan:** versi lama tidak pernah ditimpa. Upload pertama memajukan tahap ke `REVISION_IN_PROGRESS` (CLR-002).
- **Data:** `Revision`, `ThesisStageHistory`. **ADR:** ADR-003, ADR-011.

### UC-15 — Lihat Catatan Dosen & Progres

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa membaca catatan dosen pada Thesis miliknya (termasuk rantai koreksi) dan melihat tahap saat ini beserta timeline milestone.
- **Data:** `LecturerNote`, `Thesis`, `ThesisStageHistory`, `TitleSubmission`. **ADR:** ADR-009, ADR-010.
