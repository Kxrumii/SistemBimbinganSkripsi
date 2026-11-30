# Register Perubahan dan Klarifikasi Rancangan

Register ini mencatat setiap perbedaan antara rancangan yang diimplementasikan dan **baseline v1.0** (Proposal Proyek, 26 November 2026). Prosedur pengisian ada di [`README.md`](README.md#prosedur-kontrol-perubahan).

## Ringkasan status

| Versi | Tanggal | Perubahan struktur | Keterangan |
|---|---|---|---|
| v1.0 | 2026-11-26 | — | Baseline dari proposal (Use Case 15 UC, ERD 11 tabel) |

**Status saat ini: belum ada perubahan struktur (DCR) terhadap baseline v1.0.** Seluruh entri di bawah adalah klarifikasi (CLR): aturan yang dirinci tanpa menambah, menghapus, atau mengganti tabel, kolom, enum, relasi, aktor, maupun use case.

## Perubahan struktur (DCR)

| ID | Tanggal | Perubahan | Alasan | Dampak | ADR | Disetujui |
|---|---|---|---|---|---|---|
| — | — | Belum ada | — | — | — | — |

## Klarifikasi (CLR)

| ID | Tanggal | Topik | Dampak Issue | Rujukan | Disetujui |
|---|---|---|---|---|---|
| CLR-001 | 2026-11-29 | Penanda skripsi selesai (`COMPLETED`) | SBS-11, SBS-19 | ADR-009 | Project Owner |
| CLR-002 | 2026-11-29 | Aturan transisi tahap Thesis | SBS-06–SBS-11, SBS-19 | ADR-009 | Project Owner |
| CLR-003 | 2026-11-29 | Mekanisme CSRF tanpa tabel tambahan | SBS-05 | ADR-005 | Project Owner |
| CLR-004 | 2026-11-29 | Slot reservasi jadwal 60 menit untuk cek bentrok | SBS-08 | ADR-008, ADR-017 | Project Owner |
| CLR-005 | 2026-11-29 | State machine `TitleSubmission` dan pencatatan keputusan | SBS-07, SBS-19 | ADR-006 | Project Owner |
| CLR-006 | 2026-11-29 | Nilai yang diizinkan untuk kolom `varchar`/`enum` yang belum dirinci | SBS-08, SBS-11, SBS-19 | ADR-008, ADR-009 | Project Owner |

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

- Peristiwa hanya memajukan tahap jika tahap tujuan lebih tinggi dari tahap saat ini. Contoh: jika revisi diunggah sebelum ada jadwal selesai, tahap langsung ke `REVISION_IN_PROGRESS`. Peristiwa yang tidak memajukan tahap tidak menambah baris histori.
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
- **Definisi bentrok:** ada jadwal lain berstatus `CONFIRMED` milik dosen pembimbing aktif yang sama dengan selisih `scheduledAt` kurang dari 60 menit (sesuai ADR-008).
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
| `SUBMITTED`/`UNDER_REVIEW` | `APPROVED` | Admin | `PATCH /title-submissions/:id/review` | `APPROVED` + Thesis dibuat atomik |
| `SUBMITTED`/`UNDER_REVIEW` | `REJECTED` | Admin | `PATCH /title-submissions/:id/review` | `REJECTED` (catatan wajib) |
| `DRAFT`/`SUBMITTED`/`UNDER_REVIEW` | `WITHDRAWN` | Mahasiswa pemilik | `POST /title-submissions/:id/withdraw` | `WITHDRAWN` (`actorId` = mahasiswa) |

- `APPROVED`, `REJECTED`, dan `WITHDRAWN` bersifat terminal. Isi pengajuan tidak dapat diubah setelah `DRAFT`.
- Setiap keputusan terminal menghasilkan tepat satu baris `SubmissionDecision`. Perpindahan non-terminal (`SUBMITTED`, `UNDER_REVIEW`) cukup dicatat oleh `status` dan `updatedAt`.

### CLR-006 — Nilai yang diizinkan untuk kolom yang belum dirinci

- `ThesisStageHistory.stage` memakai enum yang sama dengan `Thesis.currentStage`: `TITLE_APPROVED | SUPERVISOR_ASSIGNED | GUIDANCE_IN_PROGRESS | REVISION_IN_PROGRESS | COMPLETED`.
- `ThesisStageHistory.sourceEvent` (`varchar`): `TITLE_APPROVED`, `SUPERVISOR_ASSIGNED`, `FIRST_GUIDANCE_COMPLETED`, `FIRST_REVISION_UPLOADED`, `THESIS_COMPLETED`.
- `GuidanceScheduleEvent.eventType` (`varchar`): `CREATED`, `CONFIRMED`, `REJECTED`, `RESCHEDULE_PROPOSED`, `RESCHEDULE_ACCEPTED`, `RESCHEDULE_DECLINED`, `CANCELLED`, `COMPLETED`.
- `GuidanceScheduleEvent.previousStatus` dan `newStatus` (`varchar`) berisi nilai enum status `GuidanceSchedule`.
- `GuidanceSchedule.proposedAt` menyimpan waktu yang **sedang diusulkan** selama status `RESCHEDULE_PROPOSED`. `scheduledAt` tetap berisi waktu yang berlaku. Jika usulan diterima, `scheduledAt ← proposedAt`. Jika ditolak, `scheduledAt` tidak berubah. Dalam kedua kasus `proposedAt` dikosongkan kembali. Pengusul dan status asal dibaca dari event `RESCHEDULE_PROPOSED` terakhir (`actorId`, `previousStatus`).
- Nilai `varchar` di atas divalidasi oleh backend (allowlist) dan juga ditegakkan dengan `CHECK` constraint di migration: `GuidanceScheduleEvent_eventType_allowed`, `GuidanceScheduleEvent_status_values_allowed`, dan `ThesisStageHistory_sourceEvent_allowed` (lihat `database/erd.md`). Tipe kolom tetap `varchar` sesuai ERD.
