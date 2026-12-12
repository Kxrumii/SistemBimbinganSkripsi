# Matriks Traceability

Matriks ini membuktikan bahwa setiap kebutuhan tugas dan rencana awal (baseline v1.0) memiliki use case, tabel, endpoint, Issue pelaksana, dan pengujian. Kolom **Status** diperbarui setiap kali Issue terkait di-merge, sehingga dokumen ini juga menjadi bukti kesesuaian hasil akhir dengan rencana awal.

Status: `Rancangan` → `Diimplementasikan` (kode di `main`) → `Teruji` (bukti uji di `docs/testing.md`).

Pembaruan terakhir: `SBS-13` (perbaikan temuan gladi: satu koreksi per catatan `DCR-002`, header Nginx) pada 13 Desember 2026. Sebelumnya `SBS-13` (kesiapan demo: nomor identitas CLR-015, persona demo CLR-016, siklus hidup akun CLR-017, data demo) pada 12 Desember 2026. Sebelumnya `SBS-06` (#54, kelola pengguna dan penetapan pembimbing, CLR-013 diperjelas) pada 9 Desember 2026. Sebelumnya `SBS-10` (#53, catatan dosen) pada 9 Desember 2026, `SBS-09` (#50, upload dan riwayat berkas revisi) pada 8 Desember 2026, `SBS-08` (#51, jadwal bimbingan, CLR-014) pada 7 Desember 2026, `SBS-12` (#48, tampilan mobile dan sinkronisasi dokumen) dan `SBS-14` (deploy manual staging) pada 6 Desember 2026, perbaikan `SBS-07` (#43, #45, #46), CLR-013 (#41), `SBS-07` (#40, pengajuan dan persetujuan judul, CLR-012), `SBS-22` PR 2 (#38, CLR-009 dan CLR-010), `SBS-22` PR 1 (#37, `DCR-001`), dan `SBS-11` (#35).

## 1. Fitur wajib Kelompok A4

| # | Fitur wajib | Use case | Tabel | Endpoint utama | Issue | Pengujian minimum | Status |
|---|---|---|---|---|---|---|---|
| F1 | Pengajuan judul skripsi | UC-11, UC-12 | `TitleSubmission`, `SubmissionDecision` | `POST/GET/PATCH /title-submissions`, `/submit`, `/withdraw` | SBS-07 | Satu pengajuan aktif (termasuk request bersamaan), tarik, ajukan ulang | Teruji (`title-submission.api.test.ts`, `docs/testing.md` "Verifikasi `SBS-07`") |
| F2 | Persetujuan judul | UC-03 | `TitleSubmission`, `SubmissionDecision`, `Thesis`, `ThesisStageHistory` | `/start-review`, `PATCH /title-submissions/:id/review` | SBS-07 | Approve membuat tepat satu Thesis secara atomik, reject wajib disertai catatan, keputusan hanya dari `UNDER_REVIEW` (CLR-012) | Teruji (`title-submission.api.test.ts`, termasuk approve bersamaan dan rollback) |
| F3 | Penetapan dosen pembimbing | UC-04, UC-06, UC-12 | `SupervisorAssignment`, `ThesisStageHistory` | `PATCH /theses/:id/supervisor-assignment` | SBS-06 | Satu pembimbing aktif, ganti pembimbing menutup yang lama, dan dosen lama kehilangan akses | Teruji (`database/supervisor-assignment.api.test.ts`, termasuk penetapan bersamaan dan skripsi final; UI di `testing.md` "Verifikasi `SBS-06`") |
| F4 | Jadwal bimbingan | UC-07, UC-13 | `GuidanceSchedule`, `GuidanceScheduleEvent` | `/theses/:id/schedules`, `/schedules/:id/*` | SBS-08 | Seluruh transisi ADR-008, reschedule ditolak kembali ke status asal, bentrok 60 menit (CLR-004, CLR-014) | Teruji (`guidance.http.test.ts`, `guidance.repository.test.ts`, termasuk konfirmasi bersamaan dan slot yang sedang diusulkan ulang; `docs/testing.md` "Verifikasi `SBS-08`") |
| F5 | Upload berkas revisi | UC-08, UC-14 | `Revision` | `/theses/:id/revisions`, `/revisions/:id/download` | SBS-09 | PDF/DOCX valid, format terlarang, MIME palsu, tepat 10.485.760 byte, lebih 1 byte, nomor versi bersamaan | Teruji (`revisions.api.test.ts`, `revisions.test.ts`, termasuk struktur DOCX dan PDF sesuai ADR-011, upload bersamaan, dan pembersihan berkas saat transaksi gagal; `docs/testing.md` "Verifikasi `SBS-09`") |
| F6 | Catatan dosen | UC-09, UC-15 | `LecturerNote` | `/theses/:id/notes` | SBS-10, SBS-13 | Append-only, koreksi merujuk catatan lama, catatan lama tidak berubah; satu koreksi per catatan, ralat berikutnya atas koreksinya (`DCR-002`) | Teruji (`lecturer-notes.api.test.ts`, `lecturer-notes.service.test.ts`, `lecturer-notes.route.test.ts`; `docs/testing.md` "Verifikasi `SBS-10`") |
| F7 | Monitoring progres | UC-05, UC-10, UC-15 | `Thesis`, `ThesisStageHistory` | `/theses`, `/theses/:id/stage-history`, `/theses/:id/complete`, `/theses/:id/cancel` (DCR-001), `/theses/:id/guidance-card` (CLR-010), `/dashboard/summary` | SBS-11, SBS-22 | Tahap maju sesuai CLR-002, tanpa persentase, penanda selesai oleh dosen, penghentian oleh admin, indikator tanpa aktivitas, kartu bimbingan | Sebagian: timeline, tanpa persentase, dan penanda selesai teruji (`monitoring.test.ts`); penghentian skripsi, indikator tanpa aktivitas, penghitung sesi, dan kartu bimbingan teruji di SBS-22 (`monitoring.test.ts`); tahap maju otomatis menunggu event dari SBS-06–SBS-10 |

## 2. Aturan bisnis Kelompok A4

| Aturan | Penegakan | Rujukan | Issue | Status |
|---|---|---|---|---|
| Mahasiswa hanya melihat skripsinya sendiri | Scope `studentId = user` di setiap query | `rbac-matrix.md`, UC-12/14/15 | SBS-05, SBS-07–SBS-11 | Sebagian: helper `thesisScope` teruji di SBS-05 (`rbac-scope.test.ts`, IDOR lintas mahasiswa → `404`), `/theses` dan `/dashboard/summary` teruji di SBS-11 (`monitoring.test.ts`), `/title-submissions` teruji di SBS-07 (`title-submission.api.test.ts`, IDOR → `404`), jadwal teruji di SBS-08 (`guidance.http.test.ts`, IDOR → `404`), revisi teruji di SBS-09 (`revisions.api.test.ts`, IDOR → `404`), catatan teruji di SBS-10 (`lecturer-notes.api.test.ts`, IDOR → `404`) |
| Dosen hanya melihat mahasiswa bimbingannya | Scope assignment aktif | `rbac-matrix.md`, ADR-007 | SBS-05, SBS-06–SBS-11 | Sebagian: helper `thesisScope` teruji di SBS-05 (`rbac-scope.test.ts`, dosen lain dan mantan pembimbing → `404`), `/theses` dan `/dashboard/summary` teruji di SBS-11 (`monitoring.test.ts`, termasuk mantan pembimbing), jadwal teruji di SBS-08 (`guidance.http.test.ts`, dosen lain dan mantan pembimbing → `404`), revisi teruji di SBS-09 (`revisions.api.test.ts`, mantan pembimbing → `404`), catatan teruji di SBS-10 (`lecturer-notes.api.test.ts`, dosen lain dan mantan pembimbing → `404`), riwayat pembimbing teruji di SBS-06 (`supervisor-assignment.api.test.ts`, dosen lain dan mantan pembimbing → `404`) |
| Riwayat revisi wajib tersimpan | Unique `(thesisId, versionNumber)`, tanpa update/delete, tanpa cascade | ADR-003, ADR-011 | SBS-09, SBS-19 | Teruji: constraint database di SBS-19 (`revision-and-notes.test.ts`), endpoint upload di SBS-09 (`revisions.api.test.ts`: versi berurutan saat upload bersamaan, tanpa endpoint ubah/hapus, data dan berkas tetap ada setelah restart) |
| Satu skripsi `ACTIVE`/`COMPLETED` per mahasiswa (DCR-001) | Partial unique index `Thesis_one_open_per_student`; `409 THESIS_ALREADY_EXISTS` di modul pengajuan | ADR-019, UC-11 | SBS-22, SBS-07 | Teruji: index di SBS-22 (`monitoring.test.ts`, `schema-erd.test.ts`), penolakan buat, kirim, dan setujui pengajuan di SBS-07 (`title-submission.api.test.ts`) |
| Skripsi hanya dihentikan prodi dengan alasan, lalu baca-saja (DCR-001) | `POST /theses/:id/cancel` (ADMIN, `updateMany` bersyarat `ACTIVE`), helper `assertThesisWritable` | ADR-019, UC-05 | SBS-22, SBS-08–SBS-10 | Sebagian: penghentian dan penolakan `complete` teruji di SBS-22 (`monitoring.test.ts`), aksi tulis jadwal teruji di SBS-08 (`guidance.http.test.ts`), upload revisi teruji di SBS-09 (`revisions.api.test.ts`), catatan dosen teruji di SBS-10 (`lecturer-notes.api.test.ts`) |
| Skripsi `ACTIVE` tanpa aktivitas 30 hari ditandai, jumlah sesi selesai ditampilkan terhadap minimal 8 (CLR-009) | `INACTIVITY_DAYS`, `MIN_GUIDANCE_SESSIONS`, filter `inactive`, field `lastActivityAt`/`isInactive`/`completedGuidanceSchedules` | Juknis C.6.b dan D.4, UC-05/UC-10/UC-15 | SBS-22 | Teruji (`monitoring.test.ts`, uji mutasi batas 29 dan 31 hari) |
| Kartu bimbingan dapat dicetak sesuai scope (CLR-010) | `GET /theses/:id/guidance-card`, halaman `/app/progres/:thesisId/kartu` | Juknis C.6.a dan D.4, UC-05/UC-10/UC-15 | SBS-22 | Teruji (`monitoring.test.ts`; tampilan cetak lewat Playwright di `docs/testing.md`) |
| NIM wajib untuk mahasiswa dan NIP wajib untuk dosen sesuai format kampus (CLR-015) | `identityNumberError` di `POST /users` dan `PATCH /users/:id` (saat role/nomor diubah), salinan aturan di form Kelola Pengguna | UC-02, Pedoman Akademik bag. D, juknis B.1 | SBS-13 | Teruji (`identityNumber.unit.test.ts`, `users.api.test.ts`; UI di `testing.md` "Verifikasi `SBS-13`: kesiapan demo") |
| Akun admin dikelola di luar aplikasi, akun nonaktif dapat diaktifkan kembali, tanpa hapus permanen (CLR-017) | `createUserBodySchema` (role `DOSEN`/`MAHASISWA`), `rejectOtherAdmin`, `POST /users/:id/activate`, perintah `admin:upsert` (`server/src/database/adminAccount.ts`) | UC-02, UU 27/2022 Pasal 43 | SBS-13 | Teruji (`users.api.test.ts`, `admin-account.test.ts`, `adminAccount.unit.test.ts`; UI di `testing.md` "Verifikasi `SBS-13`") |
| Role tidak dapat diubah bila akun sudah memiliki data akademik, admin tidak dapat mengubah role sendiri (CLR-007) | `PATCH /users/:id` memeriksa relasi akademik sebelum mengubah `role` | UC-02 | SBS-06 | Teruji (`users.api.test.ts`: role akun dengan data akademik dan role admin sendiri ditolak `409`) |
| Akun yang masih terikat bimbingan aktif tidak dapat dinonaktifkan (CLR-013) | `DELETE /users/:id` menolak dosen dengan assignment aktif pada skripsi `ACTIVE` dan mahasiswa dengan skripsi `ACTIVE`, dalam satu transaksi | UC-02, UC-04, ADR-007, DCR-001 | SBS-06 | Teruji (`users.api.test.ts`: dosen pembimbing aktif dan mahasiswa dengan skripsi `ACTIVE` ditolak; dosen dan mahasiswa pada skripsi `COMPLETED`/`CANCELLED` boleh) |
| Semua fitur terhubung database dan diuji lewat domain online | PostgreSQL + Prisma, smoke test di domain | ADR-002 | SBS-13, SBS-14 | Rancangan |

## 3. Persyaratan umum tugas besar

| Persyaratan | Pemenuhan | Issue | Status |
|---|---|---|---|
| Minimal 2 role | 3 role: `ADMIN`, `DOSEN`, `MAHASISWA` | SBS-05 | Teruji (login 3 role dan `requireRole`, `auth.test.ts`, `rbac-scope.test.ts`) |
| Minimal 3 modul CRUD | Pengguna, Pengajuan Judul, Jadwal Bimbingan (`api-contract.md` §8) | SBS-06, SBS-07, SBS-08 | Sebagian: Pengajuan Judul teruji di SBS-07 (`title-submission.api.test.ts`), Jadwal teruji di SBS-08 (`guidance.http.test.ts`), Pengguna teruji di SBS-06 (`users.api.test.ts`) |
| Minimal 5 tabel relasional | 11 tabel (`database/erd.md`), dicek otomatis oleh `schema-erd.test.ts` | SBS-19 | Teruji |
| Login, logout, dashboard | UC-01, `/dashboard/summary` | SBS-05, SBS-11, SBS-12 | Sebagian: login, logout, dan pemulihan sesi teruji di SBS-05 (`auth.test.ts`, uji UI di PR #27), `/dashboard/summary` per role teruji di SBS-11 (`monitoring.test.ts`) |
| Pencarian dan filter | Query `q` + filter allowlist pada `/users`, `/title-submissions`, `/theses`, `/schedules`, `/revisions`, `/notes` | SBS-06–SBS-11 | Sebagian: `/theses` teruji di SBS-11 (`monitoring.test.ts`, `query.unit.test.ts`), `/title-submissions` di SBS-07 (`title-submission.api.test.ts`), `/users` di SBS-06 (`users.api.test.ts`) |
| Desain responsif | Tailwind CSS, shared layout | SBS-12 | Rancangan |
| Password hashing aman | bcrypt | SBS-05 | Teruji (bcrypt cost 12, hash tidak dikembalikan API, `auth.test.ts`) |
| Validasi input backend | Validasi params/query/body per endpoint | SBS-05–SBS-11 | Sebagian: `parseInput` + `VALIDATION_ERROR` dengan `details` teruji di SBS-05 (endpoint auth), query `/theses` dan `/dashboard/summary` di SBS-11 (`monitoring.test.ts`), params/query/body `/title-submissions` di SBS-07 (`title-submission.api.test.ts`), params/query/body jadwal di SBS-08 (`guidance.http.test.ts`), params/query/berkas revisi di SBS-09 (`revisions.api.test.ts`), params/query/body catatan di SBS-10 (`lecturer-notes.api.test.ts`), params/query/body `/users` dan penetapan pembimbing di SBS-06 (`users.api.test.ts`, `supervisor-assignment.api.test.ts`) |
| Hak akses di server | `rbac-matrix.md` | SBS-05 | Teruji (mekanisme: `authenticate`, `requireRole`, `originCheck`, `csrfProtect`, `thesisScope`, `auth.test.ts`, `rbac-scope.test.ts`); penerapan per endpoint diuji di Issue fitur |
| ORM / parameterized query | Prisma ORM `7.10.1` dengan driver adapter PostgreSQL (`server/src/database/prisma.ts`) | SBS-19 | Diimplementasikan |
| Rahasia tidak di repository | `.env` diabaikan Git, `.env.example` tanpa nilai rahasia | SBS-04 | Diimplementasikan |
| Upload file divalidasi | ADR-011 | SBS-09 | Teruji (`revisions.api.test.ts`, `revisions.test.ts`: ekstensi, MIME, signature dan struktur PDF/DOCX, ukuran maksimal 10.485.760 byte) |
| Tanpa data pribadi nyata | Seed sintetis domain `seed.example.test` (`server/src/database/seed.ts`), dicek oleh `integrity.test.ts` dan `seed.unit.test.ts`. Pengecualian CLR-016: enam persona memakai nama anggota kelompok dengan persetujuan; NIM, NIP, email, dan password tetap fiktif | SBS-19, SBS-13 | Teruji (seed) |
| Dockerfile dan Compose | `client/Dockerfile`, `server/Dockerfile`, `compose.yaml` | SBS-04 | Diimplementasikan |
| Migration dan seed production | Service sekali-jalan `migrate` (profile `tools`, target `builder`) di `compose.yaml`; image `api` tanpa CLI Prisma | SBS-21 | Teruji (CI job `Docker Compose Integration`, `test-matrix.md` OPS-06–OPS-08) |
| Volume persisten | Named volume `sbs_pgdata` (PostgreSQL) dan `sbs_uploads` (berkas revisi) | SBS-04, SBS-15 | Teruji (restart, recreate, backup dan restore ke project baru; `test-matrix.md` OPS-01–OPS-04, `infra/backup_restore.py`) |
| Deployment, domain, HTTPS | Nginx + Cloudflare Tunnel, `sbs.kxrumii.my.id` | SBS-14 | Diimplementasikan (publik tanpa Basic Auth sejak 13 Des 2026, `noindex`; deploy manual, smoke test, dan gladi demo end-to-end di `docs/testing.md`) |

## 4. Use case → Issue

| Use case | Issue | Status |
|---|---|---|
| UC-01 | SBS-05 | Teruji (`auth.test.ts`, `docs/testing.md` "Verifikasi `SBS-05`") |
| UC-02 | SBS-06 | Teruji (`users.api.test.ts`; UI di `testing.md` "Verifikasi `SBS-06`") |
| UC-03 | SBS-07 | Teruji (`title-submission.api.test.ts`, termasuk CLR-012) |
| UC-04 | SBS-06 | Teruji (`supervisor-assignment.api.test.ts`; UI di `testing.md` "Verifikasi `SBS-06`") |
| UC-05 | SBS-11, SBS-22 | Teruji (`monitoring.test.ts`, termasuk penghentian skripsi DCR-001) |
| UC-06 | SBS-06, SBS-11 | Teruji: daftar bimbingan aktif di SBS-11 (`monitoring.test.ts`), penetapan dan pergantian di SBS-06 (`supervisor-assignment.api.test.ts`) |
| UC-07 | SBS-08 | Teruji (`guidance.http.test.ts`) |
| UC-08 | SBS-09 | Teruji (`revisions.api.test.ts`) |
| UC-09 | SBS-10 | Teruji (`lecturer-notes.api.test.ts`) |
| UC-10 | SBS-11, SBS-22 | Teruji (`monitoring.test.ts`, termasuk indikator dan kartu bimbingan CLR-009/CLR-010) |
| UC-11 | SBS-07 | Teruji (`title-submission.api.test.ts`, termasuk aturan satu skripsi per mahasiswa DCR-001) |
| UC-12 | SBS-06, SBS-07 | Teruji: riwayat pengajuan dan keputusan di SBS-07 (`title-submission.api.test.ts`), pembimbing aktif untuk mahasiswa di SBS-06 (`supervisor-assignment.api.test.ts`) |
| UC-13 | SBS-08 | Teruji (`guidance.http.test.ts`) |
| UC-14 | SBS-09 | Teruji (`revisions.api.test.ts`) |
| UC-15 | SBS-10, SBS-11, SBS-22 | Sebagian: progres, penghitung sesi, dan kartu bimbingan teruji di SBS-11/SBS-22 (`monitoring.test.ts`), catatan teruji di SBS-10 (`lecturer-notes.api.test.ts`) |

## 5. Tabel ERD → implementasi

| Tabel | Issue pembuat schema | Issue pengguna utama | Status |
|---|---|---|---|
| `User` | SBS-19 | SBS-05, SBS-06 | Teruji (schema dan constraint, `test:db`) |
| `AuthSession` | SBS-19 | SBS-05 | Teruji (schema dan constraint, `test:db`; dipakai sesi login, pencabutan, dan kedaluwarsa di SBS-05) |
| `TitleSubmission` | SBS-19 | SBS-07 | Teruji (schema dan constraint, `test:db`, endpoint di `title-submission.api.test.ts`) |
| `SubmissionDecision` | SBS-19 | SBS-07 | Teruji (schema dan constraint, `test:db`, keputusan dan penarikan di `title-submission.api.test.ts`) |
| `Thesis` | SBS-19, SBS-22 (DCR-001) | SBS-07, SBS-11, SBS-22 | Teruji (schema dan constraint, `test:db`; status `CANCELLED` dan index `Thesis_one_open_per_student` di `schema-erd.test.ts` dan `monitoring.test.ts`) |
| `SupervisorAssignment` | SBS-19 | SBS-06 | Teruji (schema dan constraint, `test:db`) |
| `GuidanceSchedule` | SBS-19 | SBS-08 | Teruji (schema dan constraint, `test:db`) |
| `GuidanceScheduleEvent` | SBS-19 | SBS-08 | Teruji (schema dan constraint, `test:db`) |
| `Revision` | SBS-19 | SBS-09 | Teruji (schema dan constraint, `test:db`) |
| `LecturerNote` | SBS-19 | SBS-10 | Teruji (schema dan constraint, `test:db`) |
| `ThesisStageHistory` | SBS-19 | SBS-07, SBS-06, SBS-08, SBS-09, SBS-11 | Teruji (schema dan constraint, `test:db`) |

## Aturan untuk antarmuka (frontend)

Agar UI akhir sesuai rencana awal:

- Form dan tampilan hanya memakai field yang ada di ERD. Contoh: form pengajuan judul hanya berisi `title` dan `abstract`.
- Monitoring menampilkan tahap `ThesisStage` dan timeline dari `stage-history`. **Tidak boleh ada persentase atau progress bar numerik** (ADR-009).
- Label status memakai nilai enum ERD (boleh diterjemahkan ke Bahasa Indonesia di tampilan, tetapi tanpa menambah status baru).
- Menu dan halaman disesuaikan per role mengikuti `rbac-matrix.md`.
