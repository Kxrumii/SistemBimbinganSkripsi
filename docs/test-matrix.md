# Test Matrix Integrasi dan Audit Keamanan (`SBS-13`)

Matrix ini adalah daftar skenario wajib yang harus memiliki hasil uji aktual sebelum `SBS-13` ditutup. Sumbernya adalah [`rbac-matrix.md`](design/rbac-matrix.md), [`api-contract.md`](design/api-contract.md), dan kolom "Pengujian minimum" di [`traceability.md`](design/traceability.md).

Cara memakai:

- Setiap PR fitur (`SBS-06`–`SBS-11`) memperbarui baris miliknya: isi kolom **Bukti** dengan file test atau rujukan log di [`testing.md`](testing.md), lalu ubah **Status**.
- Reviewer memakai matrix ini sebagai checklist: baris berstatus `Belum diuji` untuk fitur yang sedang di-review berarti PR belum lengkap.
- Status hanya diubah berdasarkan test yang benar-benar dijalankan.

Status: `Belum diuji` → `Lulus (otomatis)` (test di repository, dijalankan CI) / `Lulus (manual)` (langkah dan hasil dicatat di `testing.md`) / `Gagal` (tulis nomor Issue perbaikan).

Kolom **Role**: `A` = `ADMIN`, `D` = `DOSEN`, `M` = `MAHASISWA`, `—` = tidak bergantung role. Jenis: `P` = positif, `N` = negatif.

## 1. Autentikasi dan sesi (`SBS-05`)

| ID | Skenario | Role | Jenis | Hasil diharapkan | Bukti | Status |
|---|---|---|---|---|---|---|
| AUTH-01 | Login kredensial benar | A, D, M | P | `200`, role benar di response dan `/auth/me`, cookie `HttpOnly; SameSite=Lax`, tanpa `passwordHash` | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-02 | Cookie sesi di production | — | P | Atribut `Secure` aktif | `database/auth.test.ts`, `auth.unit.test.ts` | Lulus (otomatis) |
| AUTH-03 | Password salah / email tidak terdaftar | — | N | `401 INVALID_CREDENTIALS`, pesan sama | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-04 | Login akun `INACTIVE` | — | N | `401` | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-05 | Body login tidak valid | — | N | `400 VALIDATION_ERROR` + `details` per field | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-06 | Endpoint privat tanpa sesi / cookie palsu | — | N | `401 UNAUTHENTICATED` | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-07 | Sesi kedaluwarsa | — | N | `401` | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-08 | Akun dinonaktifkan saat sesi aktif | — | N | Request berikutnya `401` | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-09 | Logout sah lalu replay cookie lama | — | N | Logout `200`, replay `401` | `database/auth.test.ts` | Lulus (otomatis) |
| AUTH-10 | Rate limit login per klien | — | N | Percobaan ke-21 dalam 15 menit → `429 TOO_MANY_REQUESTS`, klien lain tidak terdampak | `auth.unit.test.ts` (rantai proxy production), `health.test.ts` (`TRUST_PROXY`) | Lulus (otomatis) |
| AUTH-11 | Login dan `/auth/me` memuat nomor identitas (CLR-015) | A, M | P | `identityNumber` mahasiswa berisi NIM, admin `null`; tanpa `passwordHash` | `database/auth.test.ts` | Lulus (otomatis) |

## 2. CSRF dan Origin

| ID | Skenario | Jenis | Hasil diharapkan | Bukti | Status |
|---|---|---|---|---|---|
| CSRF-01 | Request tulis tanpa token CSRF / token salah | N | `403 CSRF_INVALID` | `auth.unit.test.ts`, `database/auth.test.ts` (logout) | Lulus (otomatis) |
| CSRF-02 | Request tulis dengan `Origin` asing atau tanpa `Origin`/`Referer` | N | `403 CSRF_INVALID` | `auth.unit.test.ts`, `database/auth.test.ts` | Lulus (otomatis) |
| CSRF-03 | Setiap endpoint tulis fitur (`POST`/`PATCH`/`DELETE`) memakai `csrfProtect` | N | `403` tanpa token | Per PR fitur. `SBS-11`: `database/monitoring.test.ts` (`POST /theses/:id/complete`). `SBS-22`: `database/monitoring.test.ts` (`POST /theses/:id/cancel`). `SBS-07`: `database/title-submission.api.test.ts` (`POST /title-submissions`). `SBS-10`: `database/lecturer-notes.api.test.ts` (`POST /theses/:id/notes` tanpa Origin dan tanpa token `403 CSRF_INVALID`). `SBS-06`: `database/users.api.test.ts` dan `database/supervisor-assignment.api.test.ts` (`POST`/`PATCH`/`DELETE /users` dan `PATCH /theses/:id/supervisor-assignment` tanpa token dan dengan Origin asing `403`) | Lulus (manual, domain: 22 endpoint tulis × tanpa token dan `Origin` asing → `403 CSRF_INVALID`; bagian otomatis per PR tetap) |

## 3. RBAC dan anti-IDOR

Mekanisme (`requireRole`, `thesisScope`) sudah teruji. Baris "per endpoint" diisi oleh setiap PR fitur.

| ID | Skenario | Jenis | Hasil diharapkan | Bukti | Status |
|---|---|---|---|---|---|
| RBAC-01 | `M`/`D` memanggil endpoint khusus `A` | N | `403 FORBIDDEN` | `database/rbac-scope.test.ts` (mekanisme) | Lulus (otomatis) |
| RBAC-02 | Mahasiswa A membuka Thesis mahasiswa B | N | `404` | `database/rbac-scope.test.ts` (mekanisme) | Lulus (otomatis) |
| RBAC-03 | Dosen membuka Thesis yang bukan bimbingan aktifnya | N | `404` | `database/rbac-scope.test.ts` (mekanisme) | Lulus (otomatis) |
| RBAC-04 | Mantan pembimbing setelah assignment ditutup | N | `404` | `database/rbac-scope.test.ts` (mekanisme) | Lulus (otomatis) |
| RBAC-05 | Dosen membuka `TitleSubmission` | N | `403` | `SBS-07`: `database/title-submission.api.test.ts` (daftar, detail, buat, mulai tinjau) | Lulus (otomatis) |
| RBAC-06 | Mahasiswa mengirim `studentId`/`authorId` milik orang lain di body | N | Diabaikan, data milik user sesi | `SBS-07`: `database/title-submission.api.test.ts` (`studentId` dan `status` di body pengajuan). `SBS-08`: `database/guidance.http.test.ts` (`createdById`, `thesisId`, dan `status` di body pengajuan jadwal). `SBS-09`: `database/revisions.api.test.ts` (`studentId`, `authorId`, `versionNumber`, dan `thesisId` di body upload revisi; revisi tercatat atas mahasiswa sesi dan skripsi di URL). `SBS-10`: `database/lecturer-notes.api.test.ts` (`authorId`, `thesisId`, dan `createdAt` di body catatan diabaikan; penulis dari sesi). `SBS-06`: `database/supervisor-assignment.api.test.ts` (`studentId` dan `assignedById` di body penetapan diabaikan; `assignedById` selalu admin sesi), `database/users.api.test.ts` (`status` dan `passwordHash` di body `PATCH /users/:id` diabaikan) | Lulus (otomatis) |
| RBAC-07 | Endpoint nested (revisi, catatan, jadwal, `stage-history`) di luar scope | N | `404` | `SBS-11`: `database/monitoring.test.ts` (`/theses/:id`, `stage-history`, `complete`). `SBS-08`: `database/guidance.http.test.ts` (`GET /theses/:id/schedules`, detail, `decision`, `cancel`, `reschedule-response`, `complete` oleh mahasiswa atau dosen lain dan mantan pembimbing). `SBS-09`: `database/revisions.api.test.ts` (daftar dan unduh revisi oleh mahasiswa lain, upload ke skripsi orang lain dibalas `404` apa pun isi berkasnya, mantan pembimbing kehilangan akses dan pembimbing pengganti mendapatkannya). `SBS-10`: `database/lecturer-notes.api.test.ts` (baca dan tulis catatan oleh mahasiswa lain, dosen lain, dan mantan pembimbing dibalas `404`; tautan `revisionId`/`scheduleId`/`correctsNoteId` milik skripsi lain dibalas `400` dengan pesan yang sama seperti ID yang tidak ada). `SBS-06`: `database/supervisor-assignment.api.test.ts` (`GET /theses/:id/supervisor-assignments` oleh dosen lain, mantan pembimbing, dan mahasiswa lain dibalas `404`; dosen dan mahasiswa dalam scope hanya melihat assignment aktif tanpa `endReason` dan `assignedBy`) | Lulus (otomatis) |
| RBAC-08 | Aksi tulis pada Thesis `COMPLETED` atau `CANCELLED` (DCR-001) | N | `409 THESIS_COMPLETED` / `409 THESIS_CANCELLED` | `SBS-11`: `database/monitoring.test.ts` (`complete` ulang dan bersamaan). `SBS-22`: `complete`/`cancel` pada Thesis `CANCELLED`, `cancel` pada Thesis `COMPLETED`. `SBS-08`: `database/guidance.http.test.ts` (ajukan dan konfirmasi pada Thesis `CANCELLED`, batalkan pada Thesis `COMPLETED`). `SBS-09`: `database/revisions.api.test.ts` (upload revisi pada Thesis `COMPLETED` dan `CANCELLED`, tanpa record maupun berkas tertinggal; riwayat dan unduhan revisi lama tetap dapat diakses pemilik, pembimbing aktif, dan ADMIN). `SBS-10`: `database/lecturer-notes.api.test.ts` (catatan baru pada Thesis `COMPLETED` dan `CANCELLED` ditolak, catatan lama tetap terbaca). `SBS-06`: `database/supervisor-assignment.api.test.ts` (penetapan pembimbing pada Thesis `COMPLETED` dan `CANCELLED` ditolak tanpa assignment baru) | Lulus (otomatis) |
| RBAC-09 | Response tidak memuat `passwordHash`, `tokenId`, `storedFileName`, atau path file | N | Field tidak ada | `database/auth.test.ts` (auth); fitur per PR. `SBS-09`: `database/revisions.api.test.ts` (metadata upload dan daftar revisi tanpa `storedFileName` maupun path file). `SBS-06`: `database/users.api.test.ts` (buat, ubah, daftar, dan detail pengguna tanpa `passwordHash`) | Lulus (manual, domain: setiap response JSON selama gladi dan 16 GET eksplisit tanpa kunci terlarang; header unduhan tanpa path) |

## 4. Fitur wajib A4

| ID | Fitur | Skenario | Role | Jenis | Hasil diharapkan | Issue | Status |
|---|---|---|---|---|---|---|---|
| F1-01 | Pengajuan judul | Buat draf, ubah, kirim | M | P | `DRAFT` → `SUBMITTED` | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F1-02 | Pengajuan judul | Pengajuan aktif kedua (termasuk request bersamaan) | M | N | `409 ACTIVE_SUBMISSION_EXISTS`, hanya satu tersimpan | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F1-03 | Pengajuan judul | Tarik lalu ajukan ulang | M | P | `WITHDRAWN`, pengajuan baru diterima | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F1-04 | Pengajuan judul | Ubah pengajuan yang bukan `DRAFT` | M | N | `409 INVALID_STATE_TRANSITION` | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F1-05 | Pengajuan judul | Daftar `GET /title-submissions`: scope, `q`, `status`, `from`/`to`, pagination | A, M | P/N | Mahasiswa hanya melihat miliknya, admin juga mencari nama mahasiswa. `data` dan `meta` di tingkat atas. Parameter asing/tidak valid → `400 VALIDATION_ERROR` + `details` | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F2-01 | Persetujuan judul | Approve | A | P | Tepat satu Thesis + riwayat `TITLE_APPROVED` dibuat atomik, juga saat dua admin menyetujui bersamaan. Kegagalan di tengah transaksi tidak meninggalkan status atau keputusan | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F2-02 | Persetujuan judul | Reject tanpa catatan | A | N | `400 VALIDATION_ERROR` | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F2-03 | Persetujuan judul | Review oleh `D`/`M` | D, M | N | `403` | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F2-04 | Persetujuan judul | Keputusan langsung dari `SUBMITTED` (CLR-012) | A | N | `409 INVALID_STATE_TRANSITION`, tanpa keputusan maupun Thesis | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F3-01 | Penetapan pembimbing | Tetapkan pembimbing pertama | A | P | Satu assignment aktif | SBS-06, `database/supervisor-assignment.api.test.ts` (tahap maju ke `SUPERVISOR_ASSIGNED` dan tercatat di histori tahap) | Lulus (otomatis) |
| F3-02 | Penetapan pembimbing | Ganti pembimbing tanpa `endReason` | A | N | `400` | SBS-06, `database/supervisor-assignment.api.test.ts` (kosong atau hanya spasi; pembimbing lama tetap) | Lulus (otomatis) |
| F3-03 | Penetapan pembimbing | Ganti pembimbing | A | P | Assignment lama ditutup, dosen lama kehilangan akses (`404`) | SBS-06, `database/supervisor-assignment.api.test.ts` | Lulus (otomatis) |
| F3-04 | Penetapan pembimbing | Dua penetapan bersamaan pada skripsi yang sama | A | N | Tepat satu assignment aktif. Request yang kalah: `409` bila dosennya sama; `400 VALIDATION_ERROR` pada field `endReason` bila dosennya berbeda, karena request itu kini menjadi penggantian tanpa alasan | SBS-06, `database/supervisor-assignment.api.test.ts` | Lulus (otomatis) |
| F4-01 | Jadwal bimbingan | Ajukan, konfirmasi, selesai | M, D | P | `PENDING` → `CONFIRMED` → `COMPLETED`, event tercatat | SBS-08, `database/guidance.http.test.ts`; alur UI di `testing.md` "Verifikasi `SBS-08`" | Lulus (otomatis) |
| F4-02 | Jadwal bimbingan | Slot 60 menit dosen bentrok | M | N | `409 SCHEDULE_CONFLICT` tanpa identitas mahasiswa lain | SBS-08, `database/guidance.http.test.ts` (dua konfirmasi bersamaan, usulan reschedule dari `PENDING`, slot jadwal terkonfirmasi yang sedang diusulkan ulang tetap dipesan sesuai CLR-014), `database/guidance.repository.test.ts` | Lulus (otomatis) |
| F4-03 | Jadwal bimbingan | Reschedule ditolak penerima | D, M | P | Status kembali ke asal (ADR-008) | SBS-08, `database/guidance.http.test.ts` (termasuk usulan dari dosen yang sudah diganti) | Lulus (otomatis) |
| F4-04 | Jadwal bimbingan | Transisi tidak sah (mis. selesai dari `PENDING`) | D | N | `409 INVALID_STATE_TRANSITION` | SBS-08, `database/guidance.http.test.ts` (selesai dari `PENDING`, selesai ulang), `guidance.service.test.ts` | Lulus (otomatis) |
| F4-05 | Jadwal bimbingan (dosen) | Filter per mahasiswa bimbingan di 1280 px dan 375 px | D | P/N | Pilihan "Semua mahasiswa" dan mahasiswa bimbingan; tab "Perlu tanggapan" dan "Semua jadwal" hanya memuat mahasiswa terpilih; pilihan tersimpan di URL `?thesis=` dan bertahan setelah reload; ID skripsi di luar bimbingan diabaikan tanpa request; mahasiswa tidak mendapat filter | SBS-13, `testing.md` "Verifikasi `SBS-13`: kesiapan demo" (lanjutan) | Lulus (manual) |
| F5-01 | Upload revisi | PDF dan DOCX valid | M | P | Versi bertambah, metadata tanpa `storedFileName` | SBS-09, `database/revisions.api.test.ts` (upload PDF dan DOCX, unduh oleh pemilik, dosen pembimbing aktif, dan ADMIN; tahap maju ke `REVISION_IN_PROGRESS` sekali dengan satu histori sesuai CLR-002; nama berkas UTF-8 utuh lewat `filename*`). UI: `testing.md` "Verifikasi `SBS-09`" | Lulus (otomatis) |
| F5-02 | Upload revisi | Tepat 10.485.760 byte | M | P | Diterima | SBS-09, `database/revisions.api.test.ts` | Lulus (otomatis) |
| F5-03 | Upload revisi | 10.485.761 byte | M | N | `413 FILE_TOO_LARGE` | SBS-09, `database/revisions.api.test.ts` | Lulus (otomatis) |
| F5-04 | Upload revisi | Format terlarang / MIME palsu (ekstensi `.pdf`, isi bukan PDF) | M | N | `415 UNSUPPORTED_FILE_TYPE` | SBS-09, `database/revisions.api.test.ts` (isi bukan PDF, PDF terpotong tanpa `%%EOF`, ZIP biasa dan `.docm` yang diganti nama `.docx`, `.doc`, MIME `application/zip`, isi DOCX bernama `.pdf`), `revisions.test.ts` (validasi struktur PDF/DOCX, ADR-011) | Lulus (otomatis) |
| F5-05 | Upload revisi | Dua upload bersamaan | M | N | Nomor versi unik dan berurutan | SBS-09, `database/revisions.api.test.ts` | Lulus (otomatis) |
| F5-06 | Upload revisi | Unduh revisi di luar scope | D, M | N | `404` | SBS-09, `database/revisions.api.test.ts` (mahasiswa lain, mantan pembimbing) | Lulus (otomatis) |
| F5-07 | Upload revisi | Kegagalan database setelah file ditulis | M | N | Request gagal dan file sementara dibersihkan; tidak ada record revisi | SBS-09, `database/revisions.api.test.ts`, `revisions.test.ts` | Lulus (otomatis) |
| F5-08 | Upload revisi | Data revisi dan berkas tetap tersedia setelah container database direstart | M | P | Record revisi di database dan file fisik tetap ada setelah restart | SBS-09, `testing.md` "Verifikasi `SBS-09`" (restart container PostgreSQL dan proses API; 22 versi, isi unduhan identik) | Lulus (manual, lokal) |
| F6-01 | Catatan dosen | Tulis catatan dan koreksi | D | P | Koreksi merujuk catatan lama, catatan lama tidak berubah | SBS-10, `database/lecturer-notes.api.test.ts` (catatan bertaut revisi dan jadwal, koreksi, catatan asli identik di database, tahap dan `ThesisStageHistory` tidak berubah) | Lulus (otomatis) |
| F6-02 | Catatan dosen | Ubah/hapus catatan | D | N | Tidak ada endpoint (append-only) | SBS-10, `database/lecturer-notes.api.test.ts` (`PATCH`/`PUT`/`DELETE` ke tiga bentuk URL dibalas `404`, isi catatan tetap) | Lulus (otomatis) |
| F6-03 | Catatan dosen | Mahasiswa menulis catatan | M | N | `403` | SBS-10, `database/lecturer-notes.api.test.ts` (mahasiswa dan ADMIN `403`; dosen lain dan mantan pembimbing `404`) | Lulus (otomatis) |
| F6-04 | Catatan dosen | Koreksi kedua atas catatan yang sama, termasuk tiga request bersamaan | D | N | `409 NOTE_ALREADY_CORRECTED`; hanya satu koreksi tersimpan (`DCR-002`) | SBS-13, `database/lecturer-notes.api.test.ts` (DCR-002), `testing.md` "Perbaikan temuan gladi" (API di browser) | Lulus (otomatis) |
| F6-05 | Catatan dosen | Ralat atas koreksi dan penanda "Sudah dikoreksi" lintas halaman | D, M | P | `latestCorrection` menunjuk ujung rantai A → B → C walau berbeda halaman; riwayat menandai catatan yang dikoreksi; dosen mendapat tombol **Ralat Koreksi** yang membuka form untuk koreksi terbaru; mahasiswa hanya membaca | SBS-13, `database/lecturer-notes.api.test.ts`, `testing.md` "Perbaikan temuan gladi" (Playwright 1280/375 px) | Lulus (otomatis + manual) |
| F7-01 | Monitoring progres | Timeline tahap sesuai CLR-002 | A, D, M | P | Urutan tahap benar, tanpa persentase | SBS-11, `database/monitoring.test.ts` (sisi baca; event pemicu tahap di `SBS-06`–`SBS-10`) | Lulus (otomatis) |
| F7-02 | Monitoring progres | Tandai selesai oleh pembimbing aktif | D | P | Hanya dari `REVISION_IN_PROGRESS`, Thesis jadi baca-saja; dua request bersamaan → satu `200`, satu `409` | SBS-11, `database/monitoring.test.ts` | Lulus (otomatis) |
| F7-03 | Monitoring progres | Tandai selesai oleh `M`/`A` | A, M | N | `403` | SBS-11, `database/monitoring.test.ts` | Lulus (otomatis) |
| F7-04 | Dashboard | Ringkasan per role | A, D, M | P | Data hanya dalam scope role | SBS-11, `database/monitoring.test.ts` | Lulus (otomatis) |
| F7-05 | Pencarian dan filter | `q`, `stage`, `status`, `supervisorId`, pagination di `/theses` | A, D, M | P/N | Scope diterapkan sebelum filter; parameter asing/tidak valid → `400 VALIDATION_ERROR` + `details`; `supervisorId` hanya ADMIN dan hanya pembimbing aktif | SBS-11, `database/monitoring.test.ts`, `query.unit.test.ts` | Lulus (otomatis) |
| F8-01 | Penghentian skripsi (DCR-001) | Admin menghentikan skripsi `ACTIVE` dengan alasan | A | P | `status = CANCELLED`, `currentStage` tetap, satu riwayat `THESIS_CANCELLED` berisi alasan dan aktor, jadwal terbuka ikut `CANCELLED` beserta event, jadwal `COMPLETED` tidak berubah | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F8-02 | Penghentian skripsi (DCR-001) | Penghentian oleh `D`/`M` | D, M | N | `403 FORBIDDEN` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F8-03 | Penghentian skripsi (DCR-001) | Alasan kosong atau kurang dari 10 karakter, ID tidak ada | A | N | `400 VALIDATION_ERROR` + `details`; ID acak → `404` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F8-04 | Penghentian skripsi (DCR-001) | Dua penghentian bersamaan | A | N | Satu `200`, satu `409 THESIS_CANCELLED`, tepat satu baris riwayat | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F8-05 | Satu skripsi per mahasiswa (DCR-001) | Skripsi `ACTIVE` kedua untuk mahasiswa yang sama | — | N | Ditolak index `Thesis_one_open_per_student` (`P2002`); diterima setelah skripsi lama `CANCELLED` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F8-06 | Satu skripsi per mahasiswa (DCR-001) | Pengajuan judul oleh mahasiswa yang sudah punya skripsi `ACTIVE`/`COMPLETED` | M, A | N | `409 THESIS_ALREADY_EXISTS` | SBS-07, `database/title-submission.api.test.ts` | Lulus (otomatis) |
| F9-01 | Tanpa aktivitas (CLR-009) | `GET /theses?inactive=true` | A, D | P | Hanya skripsi `ACTIVE` tanpa aktivitas 30 hari; catatan dosen tidak dihitung; skripsi `CANCELLED` tidak ikut; batas 29,5 dan 30,5 hari | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F9-02 | Tanpa aktivitas (CLR-009) | Field `lastActivityAt`, `isInactive`, `completedGuidanceSchedules` di daftar, detail, dan dashboard mahasiswa | A, D, M | P | Nilai sesuai aktivitas terakhir (event jadwal, riwayat tahap, pembuatan) dan jumlah sesi `COMPLETED` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F9-03 | Tanpa aktivitas (CLR-009) | Dashboard `inactiveTheses` / `inactiveStudents` | A, D | P | Sama dengan total `GET /theses?inactive=true` dalam scope role | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F9-04 | Tanpa aktivitas (CLR-009) | `inactive` bernilai selain `true` | A | N | `400 VALIDATION_ERROR` + `details` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F10-01 | Kartu bimbingan (CLR-010) | Kartu skripsi dengan 8 sesi selesai | M | P | Sesi `COMPLETED` urut waktu dengan aktor penanda selesai dan catatan tertaut, termasuk koreksi tanpa tautan jadwal (juga berantai) dengan `correctsNoteId`; koreksi yang menautkan jadwal lain tetap di jadwalnya; koreksi atas catatan tanpa jadwal tidak ikut; jadwal lain tidak ikut; `fulfilled: true` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F10-02 | Kartu bimbingan (CLR-010) | Kurang dari 8 sesi | A | P | `fulfilled: false` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F10-03 | Kartu bimbingan (CLR-010) | Akses di luar scope, tanpa sesi, ID/query tidak valid | A, D, M | N | Dosen lain dan mahasiswa lain → `404`; tanpa sesi → `401`; ID bukan UUID atau query asing → `400` | SBS-22, `database/monitoring.test.ts` | Lulus (otomatis) |
| F10-04 | Kartu bimbingan (CLR-010) | Tampilan cetak | A, D, M | P | Sidebar dan tombol tersembunyi saat print, kolom "Paraf" tersedia | SBS-22, `docs/testing.md` (Playwright) | Lulus (manual) |
| F11-01 | Kelola pengguna (UC-02) | Buat, lihat, cari, dan ubah akun | A | P | Password di-hash, respons tanpa `passwordHash`, `data` dan `meta` di tingkat atas | SBS-06, `database/users.api.test.ts` (termasuk filter `role`/`status`, `q`, allowlist query, dan ganti password mencabut sesi lama) | Lulus (otomatis) |
| F11-02 | Kelola pengguna (UC-02) | Email sudah terdaftar (beda huruf besar/kecil) | A | N | `409 EMAIL_ALREADY_USED` | SBS-06, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-03 | Kelola pengguna (UC-02) | Nonaktifkan akun | A | P | `status = INACTIVE`, baris tetap ada, semua sesi dicabut (`401` pada request berikutnya) | SBS-06, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-04 | Kelola pengguna (UC-02) | Admin menonaktifkan atau mengubah role akunnya sendiri | A | N | `409 INVALID_STATE_TRANSITION` | SBS-06, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-05 | Kelola pengguna (CLR-007) | Ubah role akun yang sudah memiliki data akademik | A | N | `409 INVALID_STATE_TRANSITION`, role tidak berubah | SBS-06, `database/users.api.test.ts` (akun tanpa data akademik tetap boleh diubah) | Lulus (otomatis) |
| F11-06 | Kelola pengguna (CLR-013) | Nonaktifkan dosen pembimbing aktif atau mahasiswa dengan skripsi `ACTIVE` | A | N | `409 INVALID_STATE_TRANSITION`, akun dan sesi tetap. Setelah pembimbing diganti atau skripsi dihentikan, penonaktifan berhasil. Assignment pada skripsi `COMPLETED`/`CANCELLED` tidak menghalangi. Pengajuan milik mahasiswa yang sudah dinonaktifkan tidak dapat disetujui (`409`), tetapi tetap dapat ditolak | SBS-06, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-07 | Kelola pengguna (UC-02) | Akses `/users` oleh `D`/`M` | D, M | N | `403 FORBIDDEN` | SBS-06, `database/users.api.test.ts` (semua endpoint `/users`; mahasiswa tidak dapat menaikkan role sendiri) | Lulus (otomatis) |
| F11-08 | Kelola pengguna (CLR-015) | NIM mahasiswa: kosong, 9/11 digit, jenjang `4`, mengandung huruf | A | N | `400 VALIDATION_ERROR` pada field `identityNumber` dengan penjelasan struktur NIM; NIM 10 digit berjenjang `0–3` diterima | SBS-13, `identityNumber.unit.test.ts`, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-09 | Kelola pengguna (CLR-015) | NIP dosen: kosong, panjang salah, tanggal lahir tidak valid, bulan TMT `13`, TMT sebelum tahun lahir, digit jenis kelamin `3` | A | N | `400 VALIDATION_ERROR`; NIP 18 digit valid diterima, termasuk format berspasi yang dinormalisasi | SBS-13, `identityNumber.unit.test.ts`, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-10 | Kelola pengguna (CLR-015) | Admin dengan nomor identitas; `PATCH` mengosongkan NIM atau mengganti role tanpa nomor baru; akun lama dengan nomor tidak sah diubah nama/email/password saja | A | N/P | Dua kasus pertama `400`; edit tanpa menyentuh role/nomor tetap `200` | SBS-13, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-11 | Kelola pengguna (CLR-015) | Form Tambah/Ubah Pengguna di 1280 px dan 375 px | A | N/P | Label NIM/NIP mengikuti role, field tersembunyi untuk Admin, nomor salah ditolak di bawah field sebelum request dikirim; aturan client identik dengan server (`identityNumber.unit.test.ts` membandingkan kedua salinan) | SBS-13, `testing.md` "Verifikasi `SBS-13`: kesiapan demo" | Lulus (manual) |
| F11-12 | Profil Saya (read-only) | Dibuka dari sidebar desktop, avatar topbar mobile, dan drawer; ditutup dengan Esc atau tombol | A, D, M | P | Nama, role, email, NIM/NIP, dan pembimbing aktif untuk mahasiswa; tanpa form ubah; tombol Keluar berfungsi | SBS-13, `testing.md` "Verifikasi `SBS-13`: kesiapan demo" | Lulus (manual) |
| F11-13 | Halaman tidak ditemukan | URL `/app/...` yang tidak dikenal saat login; URL apa pun saat belum login | A, D, M | P | Halaman "Halaman tidak ditemukan" dengan tautan ke Dashboard; tanpa sesi diarahkan ke `/login`; setelah Keluar, login akun lain tidak membuka halaman terakhir akun sebelumnya | SBS-13, `testing.md` "Verifikasi `SBS-13`: kesiapan demo" | Lulus (manual) |
| F11-14 | Akun admin (CLR-017) | `POST /users` dengan role `ADMIN`; ubah role menjadi atau dari `ADMIN`; `PATCH`/`DELETE`/aktivasi admin lain | A | N | `400 VALIDATION_ERROR` pada field `role`; perubahan role dan aksi pada admin lain `409 INVALID_STATE_TRANSITION`, data tidak berubah. Admin tetap bisa mengubah nama dan password sendiri (`200`) | SBS-13, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-15 | Aktifkan kembali akun (CLR-017) | `POST /users/:id/activate` pada akun `INACTIVE` dan `ACTIVE`; oleh dosen; tanpa token CSRF | A, D | P/N | `INACTIVE` → `ACTIVE`, sesi lama tetap tercabut; akun aktif `200` tanpa perubahan; dosen `403`; tanpa CSRF `403` dan status tetap | SBS-13, `database/users.api.test.ts` | Lulus (otomatis) |
| F11-16 | Perintah `admin:upsert` (CLR-017) | Buat admin, reset password, nonaktifkan, aktifkan; email milik dosen/mahasiswa; password pendek; penonaktifan admin aktif terakhir; password lewat argumen | — | P/N | Reset password mencabut sesi; penolakan dengan pesan jelas; password tidak pernah dicetak. CI menjalankannya di image `migrate` production | SBS-13, `adminAccount.unit.test.ts`, `database/admin-account.test.ts`, job `Docker Compose Integration` | Lulus (otomatis) |
| F11-17 | Kelola Pengguna dan login (CLR-017) | Form, daftar, dan halaman login di 1280 px dan 375 px | A | P | Pilihan role hanya Mahasiswa dan Dosen; role admin sendiri terkunci; baris admin lain "Dikelola sistem" tanpa aksi; tombol **Aktifkan** dengan konfirmasi; login tanpa daftar akun demo; branding nama lengkap "Sistem Bimbingan Skripsi" | SBS-13, `testing.md` "Verifikasi `SBS-13`: kesiapan demo" | Lulus (manual) |

## 5. Keamanan lintas fitur

| ID | Skenario | Hasil diharapkan | Bukti | Status |
|---|---|---|---|---|
| SEC-01 | Sink XSS di frontend: `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, URL `javascript:` | Ditolak `npm run lint` | `client/eslint.config.js` | Lulus (otomatis) |
| SEC-02 | Error `500` di production | `500 INTERNAL_ERROR` dengan pesan generik, tanpa stack trace atau secret di response dan log | `health.test.ts` | Lulus (otomatis) |
| SEC-09 | Kesalahan body dari klien: JSON rusak, body > 1 MB, `Content-Encoding` tidak didukung | `400 VALIDATION_ERROR` + `details` field `body`, tidak dicatat sebagai error server | `health.test.ts` | Lulus (otomatis) |
| SEC-10 | Kode error di luar kontrak atau status yang tidak cocok dipakai di server | Gagal `typecheck`; daftar kode sama persis dengan `api-contract.md` §1 | `appError.test.ts` | Lulus (otomatis) |
| SEC-03 | Header keamanan (`helmet`, Nginx) | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` ada | `smoke_test.py` pemeriksaan `header-keamanan` (juga CSP `script-src 'self'`); `testing.md` "Deploy manual `SBS-14`: `main` `2c942ad`" | Lulus (manual, domain) |
| SEC-04 | IP klien di belakang rantai proxy production | IP publik klien, prefix `X-Forwarded-For` palsu diabaikan | `health.test.ts` | Lulus (otomatis) |
| SEC-05 | Data seed | Email hanya `seed.example.test`; NIM/NIP fiktif berformat CLR-015 dengan nomor urut 9xx; nama anggota hanya pada enam persona CLR-016 | `database/integrity.test.ts`, `seed.unit.test.ts` | Lulus (otomatis) |
| SEC-06 | XSS tersimpan: judul, abstrak, catatan, topik jadwal, dan nama file berisi `<script>`/`<img onerror>` | Ditampilkan sebagai teks, tidak dieksekusi | Per PR fitur `SBS-07`–`SBS-10`, E2E. `SBS-07`: `database/title-submission.api.test.ts` (judul tersimpan dan dikembalikan apa adanya sebagai JSON). UI dirender React sebagai teks (SEC-01). `SBS-09`: nama berkas `<img src=x onerror=alert(1)>.pdf` dan ringkasan `<script>` tampil sebagai teks di halaman revisi, tanpa dialog (`testing.md` "Verifikasi `SBS-09`"). `SBS-10`: catatan berisi `<img src=x onerror=alert(1)>` dan `<script>` tampil sebagai teks di halaman catatan dan di cuplikan koreksi, tanpa dialog (`testing.md` "Verifikasi `SBS-10`") | Lulus (manual, domain: catatan, ringkasan dan nama berkas revisi, topik dan lokasi jadwal tampil sebagai teks) |
| SEC-07 | Link dari user (`locationOrLink` jadwal) | Tidak bisa menjadi `javascript:`: backend hanya menerima `http(s)`, atau frontend menampilkannya sebagai teks | `SBS-08`: `ScheduleCard.tsx` menampilkan `locationOrLink` sebagai teks, bukan tautan; dicek di browser (`testing.md` "Verifikasi `SBS-08`") | Lulus (manual, lokal) |
| SEC-08 | Content-Security-Policy di container `web` | SPA tiga role berjalan tanpa pelanggaran CSP; script inline dan `<img onerror>` yang disuntikkan diblokir | `testing.md` Audit `SBS-13` (XSS dan rate limit) | Lulus (manual, lokal) |
| SEC-11 | Header keamanan tunggal dan HTML tanpa transformasi perantara | Setiap header keamanan di `/api/*` dan HTML muncul sekali; HTML membawa `Cache-Control: no-cache, no-transform` sehingga Cloudflare tidak menyisipkan beacon yang diblokir CSP; aset statis tanpa header itu | CI job `Docker Compose Integration`, `testing.md` "Perbaikan temuan gladi" (stack Compose lokal) | Lulus (otomatis) |

## 6. Kebersihan repository

| ID | Skenario | Hasil diharapkan | Bukti | Status |
|---|---|---|---|---|
| REPO-01 | Secret di seluruh riwayat Git | Tidak ada temuan gitleaks (ruleset bawaan + password URL PostgreSQL) | CI job `Security Scan`, `.gitleaks.toml` | Lulus (otomatis) |
| REPO-02 | File `.env` selain `.env.example` pernah di-commit | Tidak ada | `scan_repository_hygiene.py --history` | Lulus (otomatis) |
| REPO-03 | Email non-sintetis (data pribadi nyata) | Tidak ada | `scan_repository_hygiene.py --history` | Lulus (otomatis) |
| REPO-04 | Identitas host privat (ADR-012) | Tidak cocok dengan denylist privat | `scan_repository_hygiene.py --history` + secret `HOST_DENYLIST` | Lulus (otomatis) |

## 7. Suite otomatis

| ID | Pemeriksaan | Bukti | Status |
|---|---|---|---|
| SUITE-01 | `npm run lint`, `typecheck`, `build` (client dan server) | CI job `Quality Gate` | Lulus (otomatis) |
| SUITE-02 | `npm test` (unit) | CI job `Quality Gate` | Lulus (otomatis) |
| SUITE-03 | `npm run test:db` (PostgreSQL 16) | CI job `Database Integration` | Lulus (otomatis) |
| SUITE-04 | Stack Compose `healthy` dan endpoint lewat Nginx | CI job `Docker Compose Integration` | Lulus (otomatis) |
| SUITE-05 | End-to-end tiga role lewat browser di domain online | Gladi `demo-e2e.md` langkah 1–15 oleh enam akun di `https://sbs.kxrumii.my.id` | Lulus (manual, domain) |

## 8. Operasional: persistensi, backup, restore, dan migration (`SBS-15`, `SBS-21`)

| ID | Skenario | Hasil diharapkan | Bukti | Status |
|---|---|---|---|---|
| OPS-01 | Stack Compose penuh di-`restart`, `up -d --force-recreate`, dan `down` (tanpa `-v`) lalu `up` | Jumlah baris tiap tabel dan SHA-256 berkas upload tidak berubah, unduhan revisi identik | `testing.md` "Verifikasi `SBS-15`" (persistensi volume) | Lulus (manual, lokal) |
| OPS-02 | Backup database dan volume upload | Folder `700`, berkas `600`, `SHA256SUMS` valid, arsip memuat semua berkas, password tidak tercetak, tanpa `down`/`-v`/`prune` | `infra/test_backup_restore.py`, `testing.md` "Verifikasi `SBS-15`" | Lulus (otomatis + manual, lokal) |
| OPS-03 | Restore ke project Compose baru | Checksum dan jumlah baris cocok, berkas upload identik, `prisma migrate status` *up to date*, smoke test login tiga role PASS, unduhan revisi identik | `testing.md` "Verifikasi `SBS-15`" | Lulus (manual, lokal) |
| OPS-04 | Restore ke target berisi, checksum rusak, folder tujuan di dalam repository, data berubah selama backup | Ditolak tanpa mengubah target; folder backup setengah jadi dihapus | `infra/test_backup_restore.py`, `testing.md` "Verifikasi `SBS-15`" | Lulus (otomatis + manual, lokal) |
| OPS-05 | Backup project server sebelum rilis | `Backup selesai`, folder di luar repository | `testing.md` "Deploy manual `SBS-14`: `main` `2c942ad`" (checksum valid, `700`/`600`, password tidak tercetak) | Lulus (manual, server) |
| OPS-06 | Service `migrate` menerapkan migration ke stack Compose, dijalankan dua kali | Kedua run tanpa error; baris `_prisma_migrations` yang selesai sama dengan jumlah folder migration; `db:migrate:status` *up to date* | CI job `Docker Compose Integration` step `Verify migrate service`; `testing.md` "Verifikasi `SBS-21`" | Lulus (otomatis) |
| OPS-07 | Seed lewat service `migrate` | Dua kali seed menghasilkan jumlah baris semua tabel yang sama; tanpa `SEED_DEMO_PASSWORD` seed ditolak (`NODE_ENV=production`); secret tidak muncul di log | CI job `Docker Compose Integration`; `testing.md` "Verifikasi `SBS-21`" | Lulus (otomatis) |
| OPS-08 | Isolasi service `migrate` dan image `api` | `migrate` tidak ikut `up -d` biasa, tanpa port host, hanya jaringan `internal`; image `api` tidak memuat CLI Prisma | CI job `Docker Compose Integration`; `testing.md` "Verifikasi `SBS-21`" | Lulus (otomatis) |
| OPS-09 | Rilis server memakai `deployment.md` §7 dengan service `migrate` | `migrate` dan `db:migrate:status` *up to date* di server, ketiga service `healthy`, smoke test domain 0 FAIL | Rilis staging `2392a45` (12 Desember 2026): `migrate` *No pending migrations*, status *up to date*, ketiga service `healthy`, smoke test domain 13 PASS, 0 FAIL ([log](testing.md#deploy-manual-sbs-14-main-2392a45-ke-server-12-desember-2026)) | Lulus (manual) |
| OPS-10 | Data demo: seed bertanggal relatif lalu `infra/demo_data.py` dijalankan dua kali pada stack Compose production | Run pertama membuat 5 data, run kedua melewati 5; 3 revisi, 1 skripsi `COMPLETED`, minimal 5 tahap berbeda; smoke test lulus | CI job `Docker Compose Integration`, `infra/test_demo_data.py`, `database/integrity.test.ts` | Lulus (otomatis) |
| OPS-11 | Memuat data demo di staging (`deployment.md` §7.1) | Backup selesai, volume dikosongkan eksplisit, seed dan `demo_data.py` sukses, login akun anggota, smoke test domain 0 FAIL | Setelah PR kesiapan demo `SBS-13` di-merge | Lulus (manual, domain) |
