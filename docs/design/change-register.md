# Register Perubahan dan Klarifikasi Rancangan

Register ini mencatat setiap perbedaan antara rancangan yang diimplementasikan dan **baseline v1.0** (Proposal Proyek, 26 November 2026). Prosedur pengisian ada di [`README.md`](README.md#prosedur-kontrol-perubahan).

## Ringkasan status

| Versi | Tanggal | Perubahan struktur | Keterangan |
|---|---|---|---|
| v1.0 | 2026-11-26 | — | Baseline dari proposal (Use Case 15 UC, ERD 11 tabel) |
| v1.1 | 2026-12-06 | `DCR-001` | Status skripsi `CANCELLED` dan satu skripsi `ACTIVE`/`COMPLETED` per mahasiswa. Gambar ERD dan Use Case tidak berubah |
| v1.2 | 2026-12-13 | `DCR-002` | Satu koreksi per catatan dosen (index unik `LecturerNote.correctsNoteId`). Gambar ERD dan Use Case tidak berubah |

**Status saat ini: v1.2.** Dua perubahan struktur: `DCR-001` menambah satu nilai enum, satu nilai `CHECK` constraint, dan satu index; `DCR-002` menambah satu index unik. Tidak ada tabel, kolom, relasi, aktor, maupun use case yang ditambah, dihapus, atau diganti. Entri lainnya adalah klarifikasi (CLR).

Rujukan domain: entri bertanda *juknis* merujuk ke Petunjuk Teknis Seminar Proposal Jurusan Teknik Informatika FST UIN Sunan Gunung Djati Bandung (2024), dokumen publik jurusan.

## Perubahan struktur (DCR)

| ID | Tanggal | Perubahan | Alasan | Dampak | ADR | Disetujui |
|---|---|---|---|---|---|---|
| DCR-001 | 2026-12-06 | `ThesisStatus.CANCELLED`, `sourceEvent` `THESIS_CANCELLED`, partial unique index `Thesis_one_open_per_student` | Skripsi yang dihentikan (ganti judul, undur diri) belum bisa ditutup, dan mahasiswa bisa memiliki dua skripsi aktif | `SBS-22`, `SBS-07`–`SBS-11`; migration baru | ADR-019 | Project Owner |
| DCR-002 | 2026-12-13 | Index unik `LecturerNote_correctsNoteId_key` | Catatan yang sama bisa dikoreksi berkali-kali, sehingga tidak jelas koreksi mana yang berlaku (temuan gladi `SBS-13`) | `SBS-13`, `SBS-10`; migration baru | ADR-023 | Project Owner |

### DCR-001 — Penghentian skripsi dan satu skripsi aktif per mahasiswa

- **Celah baseline:**
  - `Thesis.status` hanya `ACTIVE | COMPLETED`, jadi skripsi yang tidak dilanjutkan tidak bisa ditutup.
  - ADR-006 membatasi satu *pengajuan* aktif, tetapi tidak membatasi jumlah *skripsi*. Mahasiswa yang judulnya sudah disetujui masih bisa mengajukan judul lagi dan memperoleh skripsi aktif kedua.
- **Dasar domain** (juknis C.6.g): dosen pembimbing dapat mengajukan penghentian bimbingan ke Program Studi bila mahasiswa tidak menyelesaikan Tugas Akhir dalam dua semester berturut-turut. Keputusannya ada di Program Studi (`ADMIN`).
- **Perubahan struktur:**
  - Nilai enum baru `ThesisStatus.CANCELLED`.
  - Nilai baru `THESIS_CANCELLED` pada `CHECK` constraint `ThesisStageHistory_sourceEvent_allowed`.
  - Partial unique index `Thesis_one_open_per_student` pada `Thesis(studentId)` `WHERE status IN ('ACTIVE','COMPLETED')`.
  - Diterapkan lewat migration baru; migration lama tidak diubah.
- **Penghentian** (`POST /api/v1/theses/:id/cancel`):
  - **Aktor:** hanya `ADMIN`, dengan alasan wajib 10–500 karakter. Syaratnya `Thesis.status = ACTIVE`, pada tahap mana pun.
  - **Efek, dalam satu transaksi:**
    - `status = CANCELLED`, `currentStage` tetap.
    - Satu baris `ThesisStageHistory` (`stage` = tahap saat itu, `sourceEvent = THESIS_CANCELLED`, `note` = alasan, `actorId` = admin).
    - Jadwal `PENDING`/`RESCHEDULE_PROPOSED`/`CONFIRMED` menjadi `CANCELLED`, masing-masing dengan event `CANCELLED` beralasan dan `proposedAt` dikosongkan.
  - **Setelah dihentikan:**
    - Skripsi bersifat baca-saja. Jadwal baru, upload revisi, catatan baru, dan `/complete` ditolak dengan `409 THESIS_CANCELLED`.
    - Penetapan pembimbing tidak diakhiri, sehingga riwayat tetap terbaca sesuai scope.
- **Satu skripsi per mahasiswa:**
  - Mahasiswa yang memiliki skripsi `ACTIVE`/`COMPLETED` tidak dapat membuat, mengirim, atau disetujui pengajuan judul baru → `409 THESIS_ALREADY_EXISTS`.
  - Index menjadi pengaman terakhir untuk request bersamaan.
  - **Ganti judul** = prodi menghentikan skripsi lama, lalu mahasiswa mengajukan judul baru. Kedua riwayat tetap tersimpan.
- **Diagram:**
  - Gambar ERD dan Use Case **tidak berubah**: ERD baseline tidak menggambarkan nilai enum maupun index.
  - Penghentian dimasukkan ke **UC-05**, mengikuti preseden CLR-001 yang memasukkan `/complete` ke UC-10.
  - Karena itu tidak ada folder diagram versi baru.
- **Implementasi:**
  - `SBS-22`: struktur, endpoint, dan UI.
  - `SBS-07`: penolakan pengajuan.
  - `SBS-08`–`SBS-10`: helper `assertThesisWritable` sebelum penulisan.

### DCR-002 — Satu koreksi per catatan dosen

- **Celah:** ADR-010 membuat catatan append-only dan ralat ditulis sebagai catatan baru yang merujuk catatan lama. Namun tidak ada batas jumlah koreksi, sehingga satu catatan bisa punya beberapa koreksi yang saling bersaing. Riwayat Catatan Dosen juga dipecah per halaman, jadi dosen tidak tahu bahwa catatan di halaman itu sudah dikoreksi. Ditemukan saat gladi demo `SBS-13` (13 Des 2026).
- **Perubahan struktur:**
  - Index unik `LecturerNote_correctsNoteId_key` pada `LecturerNote(correctsNoteId)`. PostgreSQL tidak menganggap `NULL` sama, jadi catatan biasa tidak terbatas.
  - Di schema Prisma, relasi balik `corrections` (daftar) menjadi `correction` (paling banyak satu).
  - Diterapkan lewat migration baru; migration lama tidak diubah.
- **Aturan:**
  - Satu catatan dikoreksi paling banyak sekali. Koreksi kedua ditolak `409 NOTE_ALREADY_CORRECTED`; index menjadi pengaman terakhir untuk request bersamaan.
  - Ralat lanjutan dibuat atas koreksinya, sehingga koreksi membentuk rantai A → B → C. Catatan tetap tidak bisa diedit atau dihapus (ADR-010).
  - `GET`/`POST` `/theses/:id/notes` membawa `latestCorrection` (ujung rantai, lintas halaman dan filter tanggal).
- **Tampilan:** catatan yang sudah dikoreksi diberi penanda "Sudah dikoreksi" beserta cuplikan koreksi terbarunya. Tombol **Buat Koreksi** berganti menjadi **Ralat Koreksi**, yang membuka form untuk koreksi terbaru.
- **Diagram:** gambar ERD dan Use Case tidak berubah, karena ERD baseline tidak menggambarkan index dan koreksi sudah ada sebagai `<<extend>>` UC-09.
- **Implementasi:** `SBS-13`.

## Klarifikasi (CLR)

| ID | Tanggal | Topik | Dampak Issue | Rujukan | Disetujui |
|---|---|---|---|---|---|
| CLR-001 | 2026-11-29 | Penanda skripsi selesai (`COMPLETED`) | SBS-11, SBS-19 | ADR-009 | Project Owner |
| CLR-002 | 2026-11-29 | Aturan transisi tahap Thesis | SBS-06–SBS-11, SBS-19 | ADR-009 | Project Owner |
| CLR-003 | 2026-11-29 | Mekanisme CSRF tanpa tabel tambahan | SBS-05 | ADR-005 | Project Owner |
| CLR-004 | 2026-11-29 | Slot reservasi jadwal 60 menit untuk cek bentrok | SBS-08 | ADR-008, ADR-017 | Project Owner |
| CLR-005 | 2026-11-29 | State machine `TitleSubmission` dan pencatatan keputusan | SBS-07, SBS-19 | ADR-006 | Project Owner |
| CLR-006 | 2026-11-29 | Nilai yang diizinkan untuk kolom `varchar`/`enum` yang belum dirinci | SBS-08, SBS-11, SBS-19 | ADR-008, ADR-009 | Project Owner |
| CLR-007 | 2026-12-06 | Perubahan role akun yang sudah memiliki data | SBS-06 | — | Project Owner |
| CLR-008 | 2026-12-06 | Jadwal bimbingan yang terlewat | SBS-08 | ADR-008, ADR-017 | Project Owner |
| CLR-009 | 2026-12-06 | Indikator tanpa aktivitas dan penghitung minimal 8 sesi | SBS-22 | ADR-009, juknis C.6.b, D.4 | Project Owner |
| CLR-010 | 2026-12-06 | Kartu bimbingan yang dapat dicetak | SBS-22 | ADR-009, juknis C.6.a | Project Owner |
| CLR-011 | 2026-12-06 | Asumsi domain dan batasan sistem | SBS-16, SBS-22 | juknis D, E, F | Project Owner |
| CLR-012 | 2026-12-06 | Keputusan judul wajib melalui peninjauan (`UNDER_REVIEW`) | SBS-07 | ADR-006, CLR-005, UC-03 | Project Owner |
| CLR-013 | 2026-12-06 | Penonaktifan akun yang masih terikat bimbingan aktif | SBS-06 | ADR-007, DCR-001, UC-02, UC-04 | Project Owner |
| CLR-014 | 2026-12-07 | Slot jadwal terkonfirmasi selama usulan jadwal ulang | SBS-08 | ADR-008, ADR-017, CLR-004, CLR-006 | Project Owner |
| CLR-015 | 2026-12-12 | Format dan kewajiban nomor identitas akun (NIM/NIP) | SBS-13 | ADR-020, UC-02, CLR-011, Pedoman Akademik bag. D, juknis B.1 | Project Owner |
| CLR-016 | 2026-12-12 | Persona demo memakai nama anggota kelompok | SBS-13, SBS-17 | ADR-021, proposal §7.2, NFR *Privacy* | Project Owner |
| CLR-017 | 2026-12-12 | Siklus hidup akun dan akun admin | SBS-13 | ADR-022, UC-02, CLR-007, CLR-013, UU 27/2022 Pasal 43 | Project Owner |

### CLR-001 — Penanda skripsi selesai

- **Celah baseline:** ERD memuat `Thesis.currentStage = COMPLETED` dan `Thesis.status = COMPLETED`, tetapi tidak ada use case yang menyebut siapa yang menandai skripsi selesai.
- **Klarifikasi:** Hanya **dosen pembimbing aktif** yang boleh menandai skripsi selesai. Aksi ini merupakan bagian dari **UC-10 (Monitor Progres Bimbingan)**. Diagram Use Case tidak berubah.
- **Syarat:** `Thesis.status = ACTIVE` dan `currentStage = REVISION_IN_PROGRESS`.
- **Efek (satu transaksi):** `currentStage = COMPLETED`, `status = COMPLETED`, ditambah satu baris `ThesisStageHistory` (`stage = COMPLETED`, `sourceEvent = THESIS_COMPLETED`, `actorId` = dosen).
- **Setelah selesai:** Thesis bersifat baca-saja. Jadwal baru, upload revisi, dan catatan baru ditolak (`409 THESIS_COMPLETED`). Riwayat tetap dapat dibaca sesuai scope.
- **Endpoint:** `POST /api/v1/theses/:id/complete`.

### CLR-002 — Aturan transisi tahap Thesis

- Tahap hanya bergerak **maju** dengan urutan `TITLE_APPROVED → SUPERVISOR_ASSIGNED → GUIDANCE_IN_PROGRESS → REVISION_IN_PROGRESS → COMPLETED`. Tidak ada endpoint untuk mengubah tahap secara manual dan tidak ada persentase.
- Pemicu tahap:

| Tahap tujuan | Peristiwa pemicu | `sourceEvent` |
|---|---|---|
| `TITLE_APPROVED` | Pengajuan judul disetujui admin dan Thesis dibuat | `TITLE_APPROVED` |
| `SUPERVISOR_ASSIGNED` | Pembimbing utama pertama ditetapkan | `SUPERVISOR_ASSIGNED` |
| `GUIDANCE_IN_PROGRESS` | Jadwal bimbingan pertama berstatus `COMPLETED` | `FIRST_GUIDANCE_COMPLETED` |
| `REVISION_IN_PROGRESS` | Berkas revisi pertama diunggah | `FIRST_REVISION_UPLOADED` |
| `COMPLETED` | Dosen pembimbing aktif menandai selesai (CLR-001) | `THESIS_COMPLETED` |

- Peristiwa hanya memajukan tahap jika tahap tujuan lebih tinggi dari tahap saat ini. Contoh: jika revisi diunggah sebelum ada jadwal selesai, tahap langsung ke `REVISION_IN_PROGRESS`. Peristiwa yang tidak memajukan tahap tidak menambah baris histori, kecuali penghentian skripsi (`THESIS_CANCELLED`, `DCR-001`) yang dicatat dengan tahap saat itu.
- Pergantian pembimbing tidak mengubah tahap. Riwayatnya cukup tercatat di `SupervisorAssignment`.
- Jadwal bimbingan dan upload revisi baru dapat dibuat setelah Thesis memiliki pembimbing aktif (tahap ≥ `SUPERVISOR_ASSIGNED`).
- `TITLE_SUBMITTED` pada timeline monitoring diambil dari `TitleSubmission.submittedAt`, bukan dari `ThesisStageHistory` (sesuai ADR-009).

### CLR-003 — Mekanisme CSRF tanpa tabel tambahan

- **Celah baseline:** ADR-005 mewajibkan token CSRF, tetapi ERD tidak memiliki kolom token CSRF.
- **Klarifikasi:** Token CSRF diturunkan dari sesi aktif secara *stateless*, misalnya HMAC dari `AuthSession.tokenId` dengan secret server, lalu diserahkan lewat `GET /api/v1/auth/csrf` dan dikirim kembali di header `X-CSRF-Token`. Pola ini ditambah validasi `Origin`/`Referer`. Tidak ada tabel atau kolom baru. Detail implementasi menjadi bagian `SBS-05`.

### CLR-004 — Slot reservasi jadwal 60 menit

- **Celah baseline:** Proposal menjanjikan "mencegah jadwal dosen bentrok", tetapi `GuidanceSchedule` hanya memiliki `scheduledAt` tanpa waktu selesai.
- **Opsi yang dipertimbangkan:** (a) menambah kolom durasi/waktu selesai, (b) bentrok hanya jika waktu sama persis, (c) slot reservasi tetap. Opsi (a) **ditolak** karena mengubah ERD, dan dalam praktik bimbingan lama sesi memang tidak diketahui di awal. Opsi (b) ditolak karena sesi masih bisa tumpang tindih.
- **Klarifikasi:** Setiap jadwal dianggap memesan slot **60 menit** sejak `scheduledAt`. Nilai ini adalah konstanta backend (`GUIDANCE_SLOT_MINUTES = 60`), bukan kolom database. Slot hanya berfungsi sebagai pengaman, bukan durasi resmi. Sesi nyata boleh lebih lama.
- **Definisi bentrok:** ada jadwal lain berstatus `CONFIRMED` milik dosen pembimbing aktif yang sama dengan selisih `scheduledAt` kurang dari 60 menit (sesuai ADR-008). Diperluas oleh CLR-014: jadwal terkonfirmasi yang sedang menunggu jawaban usulan jadwal ulang tetap memesan slotnya.
- **Titik pemeriksaan:** saat mahasiswa membuat permintaan, saat dosen mengonfirmasi, saat usulan reschedule diajukan, dan saat usulan reschedule diterima. Pemeriksaan dan penulisan dilakukan dalam satu transaksi dengan penguncian per dosen agar dua konfirmasi bersamaan tidak lolos.
- **Waktu selesai aktual:** tercatat oleh `GuidanceScheduleEvent.createdAt` pada event `COMPLETED`.
- **Privasi:** jika bentrok, mahasiswa hanya menerima `409 SCHEDULE_CONFLICT` ("slot tidak tersedia") tanpa identitas atau data mahasiswa lain.
- **Rujukan:** ADR-017.

### CLR-005 — State machine `TitleSubmission` dan pencatatan keputusan

| Dari | Ke | Aktor | Endpoint | Catatan `SubmissionDecision` |
|---|---|---|---|---|
| — | `DRAFT` | Mahasiswa | `POST /title-submissions` | — |
| `DRAFT` | `DRAFT` (ubah isi) | Mahasiswa pemilik | `PATCH /title-submissions/:id` | — |
| `DRAFT` | `SUBMITTED` | Mahasiswa pemilik | `POST /title-submissions/:id/submit` | — (mengisi `submittedAt`) |
| `SUBMITTED` | `UNDER_REVIEW` | Admin | `POST /title-submissions/:id/start-review` | — |
| `UNDER_REVIEW` *(diperketat CLR-012, semula juga `SUBMITTED`)* | `APPROVED` | Admin | `PATCH /title-submissions/:id/review` | `APPROVED` + Thesis dibuat atomik |
| `UNDER_REVIEW` *(diperketat CLR-012, semula juga `SUBMITTED`)* | `REJECTED` | Admin | `PATCH /title-submissions/:id/review` | `REJECTED` (catatan wajib) |
| `DRAFT`/`SUBMITTED`/`UNDER_REVIEW` | `WITHDRAWN` | Mahasiswa pemilik | `POST /title-submissions/:id/withdraw` | `WITHDRAWN` (`actorId` = mahasiswa) |

- `APPROVED`, `REJECTED`, dan `WITHDRAWN` bersifat terminal. Isi pengajuan tidak dapat diubah setelah `DRAFT`.
- Setiap keputusan terminal menghasilkan tepat satu baris `SubmissionDecision`. Perpindahan non-terminal (`SUBMITTED`, `UNDER_REVIEW`) cukup dicatat oleh `status` dan `updatedAt`.

### CLR-006 — Nilai yang diizinkan untuk kolom yang belum dirinci

- `ThesisStageHistory.stage` memakai enum yang sama dengan `Thesis.currentStage`: `TITLE_APPROVED | SUPERVISOR_ASSIGNED | GUIDANCE_IN_PROGRESS | REVISION_IN_PROGRESS | COMPLETED`.
- `ThesisStageHistory.sourceEvent` (`varchar`): `TITLE_APPROVED`, `SUPERVISOR_ASSIGNED`, `FIRST_GUIDANCE_COMPLETED`, `FIRST_REVISION_UPLOADED`, `THESIS_COMPLETED`, dan sejak `DCR-001` juga `THESIS_CANCELLED`.
- `GuidanceScheduleEvent.eventType` (`varchar`): `CREATED`, `CONFIRMED`, `REJECTED`, `RESCHEDULE_PROPOSED`, `RESCHEDULE_ACCEPTED`, `RESCHEDULE_DECLINED`, `CANCELLED`, `COMPLETED`.
- `GuidanceScheduleEvent.previousStatus` dan `newStatus` (`varchar`) berisi nilai enum status `GuidanceSchedule`.
- `GuidanceSchedule.proposedAt` menyimpan waktu yang **sedang diusulkan** selama status `RESCHEDULE_PROPOSED`. `scheduledAt` tetap berisi waktu yang berlaku. Jika usulan diterima, `scheduledAt ← proposedAt`. Jika ditolak, `scheduledAt` tidak berubah. Dalam kedua kasus `proposedAt` dikosongkan kembali. Pengusul dan status asal dibaca dari event `RESCHEDULE_PROPOSED` terakhir (`actorId`, `previousStatus`).
- Nilai `varchar` di atas divalidasi oleh backend (allowlist) dan juga ditegakkan dengan `CHECK` constraint di migration: `GuidanceScheduleEvent_eventType_allowed`, `GuidanceScheduleEvent_status_values_allowed`, dan `ThesisStageHistory_sourceEvent_allowed` (lihat `database/erd.md`). Tipe kolom tetap `varchar` sesuai ERD.

### CLR-007 — Perubahan role akun yang sudah memiliki data

- **Aturan:** `PATCH /users/:id` dengan `role` baru hanya diterima bila akun **belum** memiliki data relasi apa pun selain sesi login, yaitu:
  - pengajuan judul atau keputusan pengajuan;
  - skripsi;
  - penetapan pembimbing (sebagai pembimbing maupun penetap);
  - jadwal atau event jadwal;
  - revisi;
  - catatan dosen;
  - histori tahap.
- **Alasan:** mengubah mahasiswa yang sudah punya skripsi menjadi dosen (atau sebaliknya) membuat data tidak konsisten dan merusak scope akses.
- **Admin dan akunnya sendiri:** admin tidak dapat mengubah role akunnya sendiri, sejalan dengan larangan menonaktifkan akun sendiri.
- **Penolakan:** `409 INVALID_STATE_TRANSITION`, dengan pesan yang menjelaskan alasannya.

### CLR-008 — Jadwal bimbingan yang terlewat

- **Status tidak berubah otomatis.** "Terlewat" adalah kondisi turunan, bukan status baru: waktu berlaku (`scheduledAt`, atau `proposedAt` selama `RESCHEDULE_PROPOSED`) sudah lewat dari waktu server.
- **`PENDING` yang terlewat:**
  - tidak dapat dikonfirmasi → `409 INVALID_STATE_TRANSITION`;
  - tetap dapat ditolak atau dibatalkan.
- **`RESCHEDULE_PROPOSED` yang usulan waktunya terlewat:** usulan tidak dapat diterima → `409 INVALID_STATE_TRANSITION`, tetapi tetap dapat ditolak.
- **`CONFIRMED` yang lewat:** tetap dapat ditandai `COMPLETED`, karena sesi mungkin sudah berlangsung dan belum dicatat, atau dibatalkan dengan alasan.
- **Cek bentrok:** jadwal terlewat diabaikan oleh cek bentrok slot 60 menit (CLR-004).
- **Respons dan UI:** respons jadwal membawa `isOverdue: boolean`. UI menampilkan label "Terlewat" untuk `PENDING`/`RESCHEDULE_PROPOSED` dan "Menunggu ditandai selesai" untuk `CONFIRMED`.
- **Monitoring:** jadwal terlewat tidak muncul di "jadwal mendatang", karena monitoring hanya mengambil `scheduledAt` ≥ waktu server.

### CLR-009 — Indikator tanpa aktivitas dan penghitung minimal 8 sesi

- **Dasar domain:**
  - Juknis C.6.b: pembimbing menginformasikan Program Studi bila mahasiswa tidak melaporkan perkembangan selama satu bulan.
  - Juknis D.4: bimbingan Tugas Akhir minimal 8 kali.
- **Aktivitas mahasiswa** = waktu terbaru dari:
  - pembuatan skripsi;
  - `ThesisStageHistory.changedAt`;
  - `GuidanceScheduleEvent.createdAt` (permintaan, konfirmasi, reschedule, penyelesaian, dan seterusnya);
  - `Revision.uploadedAt`.
  - Catatan dosen tidak dihitung, karena bukan laporan perkembangan dari mahasiswa.
- **Tanpa aktivitas:** skripsi `ACTIVE` tanpa aktivitas selama **30 hari** (konstanta backend `INACTIVITY_DAYS = 30`, bukan kolom database).
  - `GET /theses?inactive=true` hanya mengembalikan skripsi tersebut, setelah scope role diterapkan.
  - Setiap item daftar (dan detail) membawa `lastActivityAt` serta `isInactive`, sehingga ambang 30 hari hanya dihitung di backend.
  - Dashboard menampilkan `inactiveTheses` (ADMIN) dan `inactiveStudents` (DOSEN, dalam scope).
- **Penghitung sesi:** item daftar membawa `completedGuidanceSchedules`, yaitu jumlah jadwal `COMPLETED`. UI menampilkannya terhadap konstanta `MIN_GUIDANCE_SESSIONS = 8`.
- **Sifat:** keduanya indikator, bukan aturan pemblokiran. Sistem tidak menegur atau melarang apa pun secara otomatis.

### CLR-010 — Kartu bimbingan yang dapat dicetak

- **Dasar domain:** juknis C.6.a mewajibkan pembimbing menandatangani Kartu Konsultasi Bimbingan pada setiap pembimbingan, dan juknis D.4 mensyaratkan minimal 8 kali bimbingan.
- **Endpoint:** `GET /api/v1/theses/:id/guidance-card`, dengan scope sama seperti `GET /theses/:id` (di luar scope → `404`). Bagian dari UC-05, UC-10, dan UC-15; diagram Use Case tidak berubah.
- **Isi kartu:**
  - identitas skripsi, mahasiswa (nama, NIM), dan pembimbing aktif atau terakhir;
  - daftar jadwal `COMPLETED` urut waktu: tanggal, topik, lokasi/tautan, waktu dan dosen yang menandai selesai, serta catatan dosen yang tertaut ke jadwal tersebut;
  - koreksi atas catatan sesi ikut tampil di sesi yang sama walaupun koreksinya tidak menautkan jadwal (termasuk koreksi berantai). Setiap catatan membawa `correctsNoteId`, sehingga kartu menandai koreksi dan mencoret catatan yang sudah diralat. Ditambahkan di `SBS-23` (10 Desember 2026) karena kartu cetak sebelumnya hanya memuat catatan lama yang sudah diralat;
  - ringkasan `{ completed, minimum: 8, fulfilled }`.
- **Batas:** maksimal 100 sesi per kartu.
- **Halaman cetak:** memakai print bawaan browser, dengan kolom "Paraf" kosong untuk tanda tangan manual.
- **Status dokumen:** kartu ini rekap dari sistem, **bukan** dokumen resmi pengganti kartu konsultasi jurusan.

### CLR-011 — Asumsi domain dan batasan sistem

Asumsi berikut menjelaskan pemetaan sistem ke proses Tugas Akhir di Jurusan Teknik Informatika UIN SGD (juknis D, E, F). Tidak ada struktur yang berubah.

- **Peran:**
  - `ADMIN` mewakili Program Studi (Kaprodi/operator prodi), yang menyetujui proposal dan menetapkan pembimbing (juknis E.5, F.11.b).
  - `DOSEN` pembimbing dalam sistem adalah **Pembimbing I (utama)**.
- **Tahapan:**
  - "Judul disetujui" setara dengan proposal yang disahkan prodi setelah lulus Seminar Proposal (juknis A.4). Pengajuan yang ditolak setara dengan tidak lulus dan mengajukan ulang (juknis F.9).
  - `COMPLETED` berarti bimbingan selesai dan mahasiswa layak maju ke Seminar Kolokium/Sidang Munaqosah. Kedua tahap itu dikelola di luar sistem.
- **Autentikasi:** menyimulasikan akun portal akademik kampus (SALAM). Akun demo dibuat admin dengan data sintetis. Pemulihan password ditangani portal akademik dan berada di luar sistem.
- **Di luar cakupan** (batasan sistem dan saran pengembangan):
  - Pembimbing II;
  - pendaftaran dan penilaian Seminar Proposal, Kolokium, dan Munaqosah;
  - periode akademik dan angkatan;
  - impor akun massal atau SSO;
  - notifikasi email/WA.

### CLR-012 — Keputusan judul wajib melalui peninjauan

- **Celah:** tabel CLR-005 mengizinkan admin memutus pengajuan langsung dari `SUBMITTED`, sedangkan alur utama UC-03 selalu melewati `UNDER_REVIEW` (buka pengajuan, tandai sedang ditinjau, lalu putus). Kedua aturan berasal dari SBS-03 dan belum pernah diselaraskan.
- **Aturan:** `PATCH /title-submissions/:id/review` hanya menerima pengajuan berstatus `UNDER_REVIEW`. Pengajuan `SUBMITTED` harus lebih dulu melewati `POST /title-submissions/:id/start-review`. Keputusan dari status lain ditolak `409 INVALID_STATE_TRANSITION`.
- **Alasan:** status `UNDER_REVIEW` memberi tahu mahasiswa bahwa pengajuannya sedang diperiksa prodi, dan alur sistem sama dengan alur UC-03 yang tertulis.
- **Dampak:** tidak ada struktur yang berubah. Enum `TitleSubmissionStatus`, tabel, dan diagram Use Case tetap. Diagram state di `database/erd.md` dan kontrak `/review` di `api-contract.md` disesuaikan. Penarikan oleh mahasiswa tetap boleh dari `DRAFT`, `SUBMITTED`, maupun `UNDER_REVIEW`.
- **Implementasi:** `SBS-07`.

### CLR-013 — Penonaktifan akun yang masih terikat bimbingan aktif

- **Celah:** UC-02 dan `DELETE /users/:id` mengatur bahwa akun dinonaktifkan tanpa menghapus baris dan semua sesinya dicabut, tetapi belum mengatur akun yang masih terikat bimbingan berjalan. Dosen yang masih menjadi pembimbing aktif bisa dinonaktifkan sehingga skripsi bimbingannya kehilangan pembimbing tanpa jejak keputusan. Mahasiswa yang skripsinya masih `ACTIVE` juga bisa dinonaktifkan sehingga skripsinya terbuka tanpa pemilik yang dapat masuk.
- **Aturan:** `DELETE /users/:id` ditolak `409 INVALID_STATE_TRANSITION` bila target:
  - ber-role `DOSEN` dan masih memiliki `SupervisorAssignment` aktif (`endedAt` kosong) pada Thesis berstatus `ACTIVE`;
  - ber-role `MAHASISWA` dan masih memiliki Thesis berstatus `ACTIVE`.
- **Jalan keluar:** admin lebih dulu mengganti pembimbing (UC-04, assignment lama ditutup dengan `endReason`) atau menghentikan skripsi (`DCR-001`), lalu menonaktifkan akun. Pesan penolakan menyebutkan alasannya.
- **Yang tetap boleh:** dosen yang seluruh assignment-nya sudah ditutup atau hanya membimbing skripsi `COMPLETED`/`CANCELLED`, mahasiswa yang skripsinya `COMPLETED` atau `CANCELLED`, dan akun tanpa data akademik. Larangan admin menonaktifkan akunnya sendiri tetap berlaku.
- **Diperjelas 2026-12-09 (`SBS-06`):** menyelesaikan skripsi (CLR-001) dan menghentikannya (`DCR-001`) tidak menutup assignment, agar riwayat pembimbing tetap terbaca. Karena itu assignment yang `endedAt`-nya kosong pada skripsi `COMPLETED`/`CANCELLED` tidak memblokir penonaktifan; bila memblokir, jalan keluar "menghentikan skripsi" di atas tidak akan pernah berlaku. Struktur, kode error, dan kontrak tidak berubah.
- **Konsistensi:** pemeriksaan dan penonaktifan berjalan dalam satu transaksi, sehingga penetapan pembimbing atau persetujuan judul yang berlangsung bersamaan tidak lolos di antara keduanya. Sesi baru dicabut setelah penonaktifan berhasil.
- **Ditegakkan 2026-12-09 (`SBS-06`):** mahasiswa tanpa skripsi tetap boleh dinonaktifkan walau pengajuannya masih menunggu keputusan. Agar akun `INACTIVE` tidak memperoleh skripsi `ACTIVE`, `PATCH /title-submissions/:id/review` dengan `APPROVED` untuk mahasiswa nonaktif ditolak `409 INVALID_STATE_TRANSITION`, diperiksa setelah baris mahasiswa dikunci. Keputusan `REJECTED` tetap boleh agar pengajuan tidak menggantung. Kode error dan struktur tidak berubah.
- **Dampak:** tidak ada struktur yang berubah. Enum, tabel, dan diagram Use Case tetap. Kontrak `DELETE /users/:id` dan UC-02 disesuaikan.
- **Implementasi:** `SBS-06`.

### CLR-014 — Slot jadwal terkonfirmasi selama usulan jadwal ulang

- **Celah:** definisi bentrok CLR-004 hanya menghitung jadwal berstatus `CONFIRMED`, sedangkan ADR-008 mengembalikan jadwal ke `CONFIRMED` pada waktu lama bila usulan jadwal ulang ditolak. Akibatnya slot dapat terpakai dua kali:
  1. jadwal A `CONFIRMED` pukul 10.00, lalu salah satu pihak mengusulkan waktu lain sehingga A menjadi `RESCHEDULE_PROPOSED`;
  2. mahasiswa B mengajukan jadwal pukul 10.00 pada dosen yang sama dan dosen mengonfirmasinya, karena A tidak lagi `CONFIRMED`;
  3. usulan A ditolak sehingga A kembali `CONFIRMED` pukul 10.00, dan dua jadwal `CONFIRMED` menempati slot yang sama.
- **Klarifikasi:** jadwal `RESCHEDULE_PROPOSED` yang berasal dari `CONFIRMED` tetap memesan slot pada `scheduledAt` lamanya selama usulan belum dijawab. Asal status dibaca dari event `RESCHEDULE_PROPOSED` dengan `previousStatus = CONFIRMED` (CLR-006).
- **Pelepasan slot:** slot lama dilepas saat usulan diterima (jadwal pindah ke waktu usulan dan cek bentrok berlaku untuk waktu baru) atau saat jadwal dibatalkan. Usulan yang berasal dari `PENDING` tidak memesan slot, karena jadwalnya belum pernah dikonfirmasi.
- **Jadwal terlewat:** slot lama yang waktunya sudah lewat tetap diabaikan oleh cek bentrok (CLR-008).
- **Dampak:**
  - permintaan, konfirmasi, atau usulan jadwal lain pada slot tersebut ditolak `409 SCHEDULE_CONFLICT`, tetap tanpa identitas mahasiswa lain;
  - menolak usulan selalu dapat mengembalikan jadwal ke slot lamanya tanpa bentrok;
  - tidak ada struktur yang berubah: enum, tabel, dan kontrak API tetap.
- **Implementasi:** `SBS-08`.

### CLR-015 — Format dan kewajiban nomor identitas akun (NIM/NIP)

- **Celah:** UC-02 dan `POST /users` menerima `identityNumber` sebagai teks bebas dan opsional, sehingga akun mahasiswa atau dosen bisa dibuat tanpa nomor identitas atau dengan nomor yang tidak mengikuti ketentuan kampus. Kartu bimbingan (CLR-010) menampilkan NIM mahasiswa dan identitas pembimbing, jadi nomor yang kosong atau keliru ikut tercetak.
- **Rujukan:**
  - **NIM:** Pedoman Akademik UIN Sunan Gunung Djati Bandung bagian D. NIM terdiri atas 10 digit: jenjang (1 digit: 0 profesi, 1 S1, 2 S2, 3 S3), tahun masuk (2 digit), kode program studi (3 digit), dan nomor urut (4 digit).
  - **NIP:** juknis B.1 mensyaratkan pembimbing berstatus dosen tetap (PNS/P3K/BLU), dan formulir jurusan memakai "NIP". Struktur NIP 18 digit mengikuti Peraturan Kepala BKN Nomor 22 Tahun 2007: tanggal lahir (8 digit), tahun dan bulan pengangkatan pertama/TMT (6 digit), jenis kelamin 1 atau 2 (1 digit), dan nomor urut (3 digit).
- **Aturan:**
  - `MAHASISWA`: NIM wajib, 10 digit dengan digit pertama `0`–`3`. Kode program studi tidak dibatasi.
  - `DOSEN`: NIP wajib, 18 digit. Digit 1–8 harus tanggal yang valid (tahun 1900 sampai tahun berjalan). Digit 9–14 harus bulan `01`–`12` dengan tahun tidak sebelum tahun lahir dan tidak melewati tahun berjalan. Digit 15 harus `1` atau `2`.
  - `ADMIN`: tidak memakai nomor identitas (`identityNumber` harus kosong).
  - Spasi dibuang sebelum diperiksa dan disimpan, sehingga NIP yang ditulis berkelompok (`19850312 201001 1 001`) tetap diterima. Keunikan nomor tetap berlaku.
- **Kapan diperiksa:** saat akun dibuat (`POST /users`) dan saat `role` atau `identityNumber` diubah (`PATCH /users/:id`). Mengubah nama, email, atau password saja tidak memeriksa ulang nomor lama, sehingga akun lama yang nomornya belum sesuai tetap bisa diubah.
- **Penolakan:** `400 VALIDATION_ERROR` dengan `details` pada field `identityNumber` dan pesan yang menjelaskan struktur nomor. Form Kelola Pengguna memeriksa aturan yang sama sebelum mengirim; server tetap menjadi penentu.
- **Tampilan:** label nomor identitas menjadi "NIM" untuk mahasiswa dan "NIP" untuk dosen (form, daftar pengguna, profil, dan kartu bimbingan). Login dan `GET /auth/me` ikut mengembalikan `identityNumber` untuk panel profil (perubahan aditif).
- **Dampak:** tidak ada struktur yang berubah. Kolom `User.identityNumber` tetap `VARCHAR(255)` unik dan nullable. Kontrak `/users` dan `/auth` di `api-contract.md` serta UC-02 disesuaikan.
- **Implementasi:** `SBS-13`.

### CLR-016 — Persona demo memakai nama anggota kelompok

- **Celah:** proposal §7.2 dan kebutuhan nonfungsional *Privacy* menetapkan seluruh data uji dan demonstrasi bersifat sintetis. Untuk demo pengumpulan akhir, setiap anggota kelompok memperagakan satu peran dengan akun atas namanya sendiri.
- **Penyimpangan yang disetujui:** enam akun seed memakai nama anggota kelompok sebagai persona:
  - mahasiswa: Azkiya Fauzan Sri Hidayat, Azmi Putri Kuswandi, Aulia Safarina Dwi Rahayu;
  - dosen: Fahri Khairun Ariansyah dan Alden Shalih Falah;
  - Aldi Pramana sebagai mahasiswa bimbingan Fahri. Aldi memperagakan akun Admin Prodi saat demo, jadi akun mahasiswanya hanya menjadi data latar untuk pencarian dan filter di sisi dosen.
- **Batasan:**
  - nama dipakai dengan persetujuan tertulis setiap anggota (dicatat di ADR-021);
  - NIM, NIP, gelar dosen, email (`@seed.example.test`), dan password tetap fiktif; NIM asli anggota tidak dipakai;
  - tidak ada data pribadi lain (tanggal lahir asli, nomor telepon, alamat, foto);
  - seluruh data lain di seed, termasuk akun pengaya, judul, sesi, catatan, dan berkas revisi, tetap sintetis.
- **Dampak:** tidak ada struktur maupun aturan bisnis yang berubah. Isi seed, `docs/demo-e2e.md`, dan baris *Privacy* di `traceability.md` disesuaikan. Penyimpangan ini dicantumkan di laporan (BAB III) melalui tabel register perubahan.
- **Implementasi:** `SBS-13`.

### CLR-017 — Siklus hidup akun dan akun admin

- **Celah:** UC-02 hanya menyebut "admin mengelola akun pengguna". Akibatnya admin bisa membuat akun Admin baru, menjadikan akun lain Admin, serta mengubah atau menonaktifkan admin lain lewat aplikasi. Akun yang sudah dinonaktifkan juga tidak bisa diaktifkan kembali, sehingga salah klik membuat akun tidak terpakai selamanya.
- **Rujukan:**
  - praktik umum sistem identitas: akun dinonaktifkan, tidak dihapus, agar relasi data dan jejak audit tetap utuh dan akun bisa dipulihkan;
  - UU 27/2022 tentang Pelindungan Data Pribadi Pasal 43: data pribadi dihapus bila tidak lagi diperlukan atau masa retensinya berakhir;
  - masa retensi arsip akademik ditetapkan Jadwal Retensi Arsip (JRA) perguruan tinggi (Perka ANRI 14/2015 dan 22/2015), bukan oleh aplikasi.
- **Aturan:**
  - **Membuat akun:** `POST /users` hanya menerima role `MAHASISWA` dan `DOSEN`. Role `ADMIN` ditolak `400 VALIDATION_ERROR` pada field `role`.
  - **Mengubah role:** perubahan role menjadi atau dari `ADMIN` ditolak `409 INVALID_STATE_TRANSITION`.
  - **Admin lain:** `PATCH /users/:id`, `DELETE /users/:id`, dan `POST /users/:id/activate` pada akun `ADMIN` lain ditolak `409 INVALID_STATE_TRANSITION`.
  - **Akun sendiri:** admin tetap boleh mengubah nama, email, dan password akunnya sendiri. Larangan mengubah role sendiri (CLR-007) dan menonaktifkan diri sendiri tetap berlaku.
  - **Aktifkan kembali:** `POST /users/:id/activate` (ADMIN, CSRF) mengubah `INACTIVE` menjadi `ACTIVE`. Akun yang sudah aktif dikembalikan tanpa perubahan. Sesi lama tetap tercabut sehingga pengguna login ulang. Nomor identitas tidak diperiksa ulang (sama dengan CLR-015 untuk perubahan selain role dan nomor).
  - **Tanpa hapus permanen dan tanpa hapus otomatis:** penonaktifan tetap satu-satunya cara menghentikan akun. Kesalahan data diperbaiki lewat **Ubah**. Pemusnahan atau anonimisasi data setelah masa retensi JRA kampus berada di luar lingkup sistem ini.
  - **Akun admin dikelola pengelola server:** dibuat, di-reset password, diaktifkan, atau dinonaktifkan lewat perintah `admin:upsert` di service `migrate` (`docs/deployment.md` §7.2). Password dibaca dari stdin dan tidak pernah dicetak. Reset password mencabut semua sesi akun itu. Email milik akun non-admin dan penonaktifan admin aktif terakhir ditolak.
- **Tampilan:** form Kelola Pengguna hanya menawarkan role Mahasiswa dan Dosen. Baris admin lain menampilkan "Dikelola sistem" tanpa tombol aksi. Baris akun nonaktif mendapat tombol **Aktifkan** dengan dialog konfirmasi.
- **Dampak:** tidak ada struktur yang berubah. Kontrak `/users` di `api-contract.md` (§2) dan UC-02 disesuaikan. Endpoint `POST /users/:id/activate` bersifat aditif.
- **Implementasi:** `SBS-13`.
