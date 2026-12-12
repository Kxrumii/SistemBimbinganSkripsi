# Spesifikasi Use Case — Versi v1.1

Diagram: [`baseline-v1.0/use-case-diagram.png`](baseline-v1.0/use-case-diagram.png) (sumber [`use-case-diagram.drawio`](baseline-v1.0/use-case-diagram.drawio)). Aktor, use case, dan relasi di bawah **sama persis** dengan baseline: 3 aktor, 15 use case inti, dan 5 use case pendukung (include/extend). Versi v1.1 (`DCR-001`, CLR-007–CLR-013) hanya merinci alur di dalam use case yang ada, sehingga gambar diagram tidak berubah.

Semua use case selain UC-01 mensyaratkan sesi login aktif. Setiap akses data melewati pemeriksaan role dan scope di backend ([`rbac-matrix.md`](rbac-matrix.md)). Endpoint dirinci di [`api-contract.md`](api-contract.md). Tabel dirinci di [`../../database/erd.md`](../../database/erd.md).

## Aktor

| Aktor | Role sistem | Deskripsi |
|---|---|---|
| Administrator | `ADMIN` | Pengelola program studi/sistem; mewakili Program Studi (Kaprodi/operator prodi) yang mengesahkan proposal dan menetapkan pembimbing (CLR-011) |
| Dosen Pembimbing | `DOSEN` | Dosen yang menjadi pembimbing utama aktif (Pembimbing I) suatu skripsi (CLR-011) |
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
- **Alur utama:** admin melihat daftar pengguna (cari nama/email, filter role/status, pagination) → membuat akun mahasiswa atau dosen (password di-hash) → mengubah data yang diizinkan → menonaktifkan akun → mengaktifkan kembali akun nonaktif bila diperlukan.
- **Aturan:** menonaktifkan akun mengisi `User.status = INACTIVE` dan mencabut semua sesi aktifnya. Akun tidak dihapus fisik agar riwayat akademik tetap utuh.
- **Aturan role (CLR-007):** role hanya dapat diubah bila akun belum memiliki data akademik. Admin tidak dapat mengubah role akunnya sendiri.
- **Aturan nomor identitas (CLR-015):** akun mahasiswa wajib memiliki NIM 10 digit sesuai Pedoman Akademik, akun dosen wajib memiliki NIP 18 digit, dan akun admin tidak memakai nomor identitas. Diperiksa saat akun dibuat dan saat role atau nomor identitas diubah.
- **Aturan akun admin dan siklus hidup akun (CLR-017):** akun admin tidak dapat dibuat, dijadikan, atau dicabut lewat aplikasi, dan admin lain tidak dapat diubah, dinonaktifkan, atau diaktifkan. Admin tetap boleh mengubah nama, email, dan password akunnya sendiri. Akun admin dikelola pengelola server lewat perintah `admin:upsert`. Akun nonaktif dapat diaktifkan kembali; tidak ada hapus permanen maupun hapus otomatis.
- **Aturan penonaktifan (CLR-013):** dosen yang masih menjadi pembimbing aktif pada skripsi `ACTIVE` dan mahasiswa yang masih memiliki skripsi `ACTIVE` tidak dapat dinonaktifkan. Admin mengganti pembimbing atau menghentikan skripsi lebih dulu.
- **Data:** `User`, `AuthSession`.

### UC-03 — Tinjau & Putus Pengajuan Judul

- **Aktor:** ADMIN.
- **Alur utama:** admin melihat daftar pengajuan (filter status, cari judul/mahasiswa) → membuka pengajuan `SUBMITTED` dan menandainya `UNDER_REVIEW` → memutus `APPROVED` atau `REJECTED` dengan catatan.
- **Extend [Approved]:** dalam satu transaksi: status `APPROVED` + `SubmissionDecision` + `Thesis` baru (`currentStage = TITLE_APPROVED`, `status = ACTIVE`) + `ThesisStageHistory`.
- **Include:** keputusan dicatat di `SubmissionDecision`.
- **Aturan (CLR-012):** keputusan hanya dapat diberikan pada pengajuan `UNDER_REVIEW`.
- **Data:** `TitleSubmission`, `SubmissionDecision`, `Thesis`, `ThesisStageHistory`. **ADR:** ADR-006, CLR-005, CLR-012.

### UC-04 — Tetapkan / Ganti Pembimbing Utama

- **Aktor:** ADMIN.
- **Alur utama:** admin memilih Thesis `ACTIVE` → memilih user `DOSEN` berstatus `ACTIVE` → sistem membuat `SupervisorAssignment` aktif. Untuk penetapan pertama, tahap maju ke `SUPERVISOR_ASSIGNED` dan dicatat di `ThesisStageHistory`.
- **Ganti pembimbing:** dalam satu transaksi, assignment lama ditutup (`endedAt`, `endReason`) dan assignment baru dibuat. Dosen lama langsung kehilangan akses operasional.
- **Data:** `SupervisorAssignment`, `Thesis`, `ThesisStageHistory`. **ADR:** ADR-007, CLR-002.

### UC-05 — Monitor Seluruh Proses & Progres

- **Aktor:** ADMIN.
- **Alur utama:** admin melihat ringkasan dashboard (jumlah pengajuan per status, Thesis per tahap, jadwal mendatang, skripsi tanpa aktivitas) → membuka daftar Thesis (filter tahap/status/dosen/tanpa aktivitas, cari judul/mahasiswa) → melihat timeline tahap, riwayat assignment, dan kartu bimbingan.
- **Indikator (CLR-009):** skripsi `ACTIVE` tanpa aktivitas mahasiswa selama 30 hari ditandai, dan jumlah sesi bimbingan selesai ditampilkan terhadap minimal 8 sesi.
- **Kartu bimbingan (CLR-010):** admin dapat membuka dan mencetak kartu bimbingan setiap skripsi.
- **Aksi tambahan (`DCR-001`):** admin dapat **menghentikan skripsi** `ACTIVE` dengan alasan wajib → `status = CANCELLED`, dicatat di `ThesisStageHistory` (`THESIS_CANCELLED`), dan jadwal yang masih terbuka ikut dibatalkan. Skripsi yang dihentikan bersifat baca-saja.
- **Aturan:** progres berbasis tahapan, tanpa persentase.
- **Data:** semua tabel (baca); `Thesis`, `ThesisStageHistory`, `GuidanceSchedule`, `GuidanceScheduleEvent` (tulis, saat penghentian). **ADR:** ADR-009, ADR-019.

### UC-06 — Lihat Mahasiswa Bimbingan Aktif

- **Aktor:** DOSEN.
- **Alur utama:** dosen membuka daftar Thesis yang assignment-nya aktif atas nama dosen tersebut (cari nama/judul, filter tahap).
- **Aturan:** Thesis dari assignment yang sudah berakhir tidak muncul. Dosen tidak dapat melihat `TitleSubmission` sebelum menjadi pembimbing aktif.
- **Data:** `Thesis`, `SupervisorAssignment`, `User`.

### UC-07 — Tinjau & Kelola Jadwal Bimbingan

- **Aktor:** DOSEN.
- **Alur utama:** dosen melihat permintaan jadwal → mengonfirmasi (`CONFIRMED`) atau menolak (`REJECTED`) → setelah sesi berlangsung, menandai `COMPLETED`.
- **Extend (reschedule & batal):** dosen dapat mengusulkan waktu baru, merespons usulan mahasiswa, atau membatalkan jadwal `CONFIRMED` dengan alasan.
- **Aturan:** cek bentrok slot 60 menit (CLR-004, CLR-014). Jadwal `COMPLETED` pertama memajukan tahap ke `GUIDANCE_IN_PROGRESS` (CLR-002). Permintaan yang waktunya sudah lewat tidak dapat dikonfirmasi; jadwal `CONFIRMED` yang lewat tetap dapat ditandai selesai (CLR-008).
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
- **Indikator dan kartu (CLR-009, CLR-010):** dosen melihat jumlah sesi selesai terhadap minimal 8 sesi, penanda mahasiswa tanpa aktivitas 30 hari, dan kartu bimbingan yang dapat dicetak.
- **Data:** `Thesis`, `ThesisStageHistory`, `SupervisorAssignment`, `GuidanceSchedule`, `LecturerNote`. **ADR:** ADR-009.

### UC-11 — Ajukan & Tarik Pengajuan Judul

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa membuat pengajuan (`DRAFT`), mengisi judul dan abstrak, lalu mengirim (`SUBMITTED`).
- **Tarik:** pengajuan `DRAFT`/`SUBMITTED`/`UNDER_REVIEW` dapat ditarik (`WITHDRAWN`) dan dicatat di `SubmissionDecision`.
- **Aturan:** maksimal satu pengajuan aktif, ditegakkan oleh partial unique index. Pengajuan ulang membuat record baru. `studentId` diambil dari sesi.
- **Aturan skripsi (`DCR-001`):** mahasiswa yang sudah memiliki skripsi `ACTIVE`/`COMPLETED` tidak dapat mengajukan judul baru (`409 THESIS_ALREADY_EXISTS`). Ganti judul dilakukan setelah prodi menghentikan skripsi lama.
- **Data:** `TitleSubmission`, `SubmissionDecision`, `Thesis` (baca). **ADR:** ADR-006, ADR-019, CLR-005.

### UC-12 — Lihat Status Judul & Pembimbing

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa melihat riwayat pengajuannya beserta keputusan dan catatan admin, lalu melihat Thesis miliknya dan pembimbing utama aktif.
- **Data:** `TitleSubmission`, `SubmissionDecision`, `Thesis`, `SupervisorAssignment`.

### UC-13 — Ajukan & Kelola Jadwal Bimbingan

- **Aktor:** MAHASISWA.
- **Alur utama:** mahasiswa mengajukan jadwal (waktu, topik, lokasi/tautan) untuk Thesis miliknya → status `PENDING` → memantau respons dosen.
- **Extend (reschedule & batal):** mahasiswa dapat mengusulkan waktu baru, merespons usulan dosen, atau membatalkan dengan alasan.
- **Aturan:** Thesis harus memiliki pembimbing aktif. Cek bentrok slot 60 menit (CLR-004, CLR-014). Pesan bentrok tidak menampilkan data mahasiswa lain. Jadwal yang waktunya lewat ditandai "Terlewat" (CLR-008).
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
- **Indikator dan kartu (CLR-009, CLR-010):** mahasiswa melihat jumlah sesi selesai terhadap minimal 8 sesi dan dapat mencetak kartu bimbingan miliknya. Bila skripsi dihentikan (`DCR-001`), status dan alasannya ditampilkan.
- **Data:** `LecturerNote`, `Thesis`, `ThesisStageHistory`, `TitleSubmission`, `GuidanceSchedule`. **ADR:** ADR-009, ADR-010.
