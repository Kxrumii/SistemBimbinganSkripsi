# ERD dan Kamus Data — Versi v1.2

Dokumen ini adalah kamus data resmi untuk ERD baseline v1.0 ([`../docs/design/baseline-v1.0/erd.png`](../docs/design/baseline-v1.0/erd.png), sumber [`erd.drawio`](../docs/design/baseline-v1.0/erd.drawio)). Tabel, kolom, tipe, dan relasi di bawah **sama persis** dengan baseline. Versi v1.1 hanya menambah satu nilai enum, satu nilai `CHECK` constraint, dan satu partial unique index (`DCR-001`); versi v1.2 menambah satu index unik (`DCR-002`). Keduanya tidak tergambar di diagram, sehingga gambar ERD tetap. Aturan yang dirinci tanpa mengubah struktur ditandai dengan rujukan CLR dari [`../docs/design/change-register.md`](../docs/design/change-register.md).

Target implementasi: PostgreSQL 16 dan Prisma ORM `7.10.1` (`SBS-19`).

## Ringkasan

- 11 tabel relasional: `User`, `AuthSession`, `TitleSubmission`, `SubmissionDecision`, `Thesis`, `SupervisorAssignment`, `GuidanceSchedule`, `GuidanceScheduleEvent`, `Revision`, `LecturerNote`, `ThesisStageHistory`.
- Semua primary key berupa `uuid`.
- Tidak ada `ON DELETE CASCADE` pada data akademik. Semua foreign key memakai `ON DELETE RESTRICT`, karena riwayat tidak boleh hilang.
- Penghapusan akun dilakukan dengan menonaktifkan (`User.status = INACTIVE`), bukan menghapus baris.

## Diagram relasi

```mermaid
erDiagram
    User ||--o{ AuthSession : "has"
    User ||--o{ TitleSubmission : "submits"
    TitleSubmission ||--o{ SubmissionDecision : "has"
    User ||--o{ SubmissionDecision : "decides"
    TitleSubmission ||--o| Thesis : "creates"
    User ||--o{ Thesis : "owns (studentId)"
    Thesis ||--o{ SupervisorAssignment : "assigned"
    User ||--o{ SupervisorAssignment : "supervises / assigns"
    Thesis ||--o{ GuidanceSchedule : "schedules"
    User ||--o{ GuidanceSchedule : "creates"
    GuidanceSchedule ||--o{ GuidanceScheduleEvent : "records"
    User ||--o{ GuidanceScheduleEvent : "acts"
    Thesis ||--o{ Revision : "contains"
    User ||--o{ Revision : "uploads"
    Thesis ||--o{ LecturerNote : "receives"
    User ||--o{ LecturerNote : "authors"
    Revision o|--o{ LecturerNote : "linked (optional)"
    GuidanceSchedule o|--o{ LecturerNote : "linked (optional)"
    LecturerNote o|--o{ LecturerNote : "corrects"
    Thesis ||--o{ ThesisStageHistory : "tracks"
    User o|--o{ ThesisStageHistory : "triggers"
```

## Enum

| Enum | Nilai | Dipakai oleh |
|---|---|---|
| `UserRole` | `ADMIN`, `DOSEN`, `MAHASISWA` | `User.role` |
| `UserStatus` | `ACTIVE`, `INACTIVE` | `User.status` |
| `TitleSubmissionStatus` | `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `WITHDRAWN` | `TitleSubmission.status` |
| `SubmissionDecisionType` | `APPROVED`, `REJECTED`, `WITHDRAWN` | `SubmissionDecision.decision` |
| `ThesisStage` | `TITLE_APPROVED`, `SUPERVISOR_ASSIGNED`, `GUIDANCE_IN_PROGRESS`, `REVISION_IN_PROGRESS`, `COMPLETED` | `Thesis.currentStage`, `ThesisStageHistory.stage` (CLR-006) |
| `ThesisStatus` | `ACTIVE`, `COMPLETED`, `CANCELLED` (`DCR-001`) | `Thesis.status` |
| `GuidanceScheduleStatus` | `PENDING`, `RESCHEDULE_PROPOSED`, `CONFIRMED`, `REJECTED`, `CANCELLED`, `COMPLETED` | `GuidanceSchedule.status` |

## Kamus data

Keterangan kolom: **PK** primary key, **FK** foreign key, **UK** unique, **N** nullable (Ya = boleh kosong).

### `User`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `name` | varchar | | | Nama tampilan (data sintetis untuk seed/demo) |
| `email` | varchar | UK | | Login identifier, disimpan dalam huruf kecil |
| `identityNumber` | varchar | UK | Ya | NIM/NIDN sintetis, unik jika diisi |
| `passwordHash` | varchar | | | Hash bcrypt, tidak pernah dikembalikan API |
| `role` | `UserRole` | | | |
| `status` | `UserStatus` | | | `INACTIVE` = akun nonaktif, tidak bisa login |
| `createdAt` | timestamp | | | |
| `updatedAt` | timestamp | | | |

### `AuthSession`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `userId` | uuid | FK → `User.id` | | |
| `tokenId` | varchar | UK | | `jti` pada JWT |
| `expiresAt` | timestamp | | | |
| `revokedAt` | timestamp | | Ya | Diisi saat logout atau akun dinonaktifkan |
| `createdAt` | timestamp | | | |

Sesi valid jika `revokedAt IS NULL` dan `expiresAt > now()`. Token CSRF tidak disimpan di tabel (CLR-003).

### `TitleSubmission`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `studentId` | uuid | FK → `User.id` | | Partial UK saat status aktif. Nilai diambil dari sesi, bukan dari body request |
| `title` | varchar | | | |
| `abstract` | text | | Ya | |
| `status` | `TitleSubmissionStatus` | | | State machine CLR-005 |
| `submittedAt` | timestamp | | Ya | Diisi saat `DRAFT → SUBMITTED` |
| `createdAt` | timestamp | | | |
| `updatedAt` | timestamp | | | |

### `SubmissionDecision`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `submissionId` | uuid | FK → `TitleSubmission.id` | | |
| `actorId` | uuid | FK → `User.id` | | Admin (`APPROVED`/`REJECTED`) atau mahasiswa (`WITHDRAWN`) |
| `decision` | `SubmissionDecisionType` | | | |
| `note` | text | | Ya | Wajib diisi untuk `REJECTED` (validasi backend) |
| `createdAt` | timestamp | | | |

### `Thesis`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `sourceSubmissionId` | uuid | FK → `TitleSubmission.id`, UK | | Satu submission menghasilkan maksimal satu Thesis |
| `studentId` | uuid | FK → `User.id` | | Pemilik skripsi |
| `title` | varchar | | | Salinan judul yang disetujui |
| `currentStage` | `ThesisStage` | | | Mulai dari `TITLE_APPROVED` |
| `status` | `ThesisStatus` | | | `COMPLETED` = baca-saja (CLR-001); `CANCELLED` = dihentikan prodi, baca-saja (`DCR-001`) |
| `createdAt` | timestamp | | | |
| `updatedAt` | timestamp | | | |

### `SupervisorAssignment`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `thesisId` | uuid | FK → `Thesis.id` | | Partial UK saat `endedAt IS NULL` |
| `supervisorId` | uuid | FK → `User.id` | | Wajib role `DOSEN` dan status `ACTIVE` (validasi backend) |
| `assignedById` | uuid | FK → `User.id` | | Admin yang menetapkan |
| `assignedAt` | timestamp | | | |
| `endedAt` | timestamp | | Ya | `NULL` = assignment aktif |
| `endReason` | text | | Ya | Wajib saat assignment ditutup karena pergantian |

### `GuidanceSchedule`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `thesisId` | uuid | FK → `Thesis.id` | | |
| `createdById` | uuid | FK → `User.id` | | Mahasiswa pemilik thesis |
| `scheduledAt` | timestamp | | | Waktu yang berlaku, memesan slot 60 menit (CLR-004) |
| `proposedAt` | timestamp | | Ya | Waktu usulan selama `RESCHEDULE_PROPOSED` (CLR-006) |
| `topic` | varchar | | | |
| `locationOrLink` | varchar | | Ya | Ruangan atau tautan pertemuan daring |
| `status` | `GuidanceScheduleStatus` | | | |
| `createdAt` | timestamp | | | |
| `updatedAt` | timestamp | | | |

### `GuidanceScheduleEvent`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `scheduleId` | uuid | FK → `GuidanceSchedule.id` | | |
| `actorId` | uuid | FK → `User.id` | | |
| `eventType` | varchar | | | Allowlist CLR-006 |
| `previousStatus` | varchar | | Ya | Status sebelum event, nilai enum `GuidanceScheduleStatus` (CLR-006) |
| `newStatus` | varchar | | Ya | Status setelah event, nilai enum `GuidanceScheduleStatus` (CLR-006) |
| `reason` | text | | Ya | Wajib untuk `CANCELLED`, opsional untuk `REJECTED` |
| `oldTime` | timestamp | | Ya | Waktu lama pada reschedule |
| `proposedTime` | timestamp | | Ya | Waktu usulan pada reschedule |
| `createdAt` | timestamp | | | Untuk event `COMPLETED` = waktu selesai aktual |

### `Revision`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `thesisId` | uuid | FK → `Thesis.id`, UK bersama `versionNumber` | | |
| `uploadedById` | uuid | FK → `User.id` | | Mahasiswa pemilik thesis |
| `versionNumber` | int | UK bersama `thesisId` | | Mulai 1, bertambah 1 per thesis |
| `originalFileName` | varchar | | | Nama asli yang sudah disanitasi |
| `storedFileName` | varchar | UK | | UUID acak di volume privat |
| `mimeType` | varchar | | | `application/pdf` atau `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `fileSizeBytes` | int | | | `1 ≤ nilai ≤ 10485760` |
| `summaryOfChanges` | text | | Ya | |
| `uploadedAt` | timestamp | | | |

### `LecturerNote`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `thesisId` | uuid | FK → `Thesis.id` | | |
| `authorId` | uuid | FK → `User.id` | | Dosen pembimbing aktif saat catatan dibuat |
| `revisionId` | uuid | FK → `Revision.id` | Ya | Harus milik thesis yang sama |
| `scheduleId` | uuid | FK → `GuidanceSchedule.id` | Ya | Harus milik thesis yang sama |
| `correctsNoteId` | uuid | FK → `LecturerNote.id` | Ya | Catatan koreksi, harus milik thesis yang sama |
| `content` | text | | | |
| `createdAt` | timestamp | | | Tidak ada `updatedAt`: append-only |

### `ThesisStageHistory`

| Kolom | Tipe | Kunci | N | Keterangan |
|---|---|---|---|---|
| `id` | uuid | PK | | |
| `thesisId` | uuid | FK → `Thesis.id` | | |
| `actorId` | uuid | FK → `User.id` | Ya | Pengguna yang memicu peristiwa |
| `stage` | `ThesisStage` | | | Tahap tujuan (CLR-006) |
| `sourceEvent` | varchar | | | Allowlist CLR-006 |
| `note` | text | | Ya | |
| `changedAt` | timestamp | | | |

## Constraint dan index

### Unique dan partial unique index

Index berikut ditulis sebagai SQL di migration. Dua yang pertama berasal dari `SBS-19`, yang ketiga dari migration `DCR-001`:

```sql
-- Satu pengajuan aktif per mahasiswa (ADR-006)
CREATE UNIQUE INDEX "TitleSubmission_one_active_per_student"
  ON "TitleSubmission" ("studentId")
  WHERE "status" IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW');

-- Satu pembimbing utama aktif per thesis (ADR-007)
CREATE UNIQUE INDEX "SupervisorAssignment_one_active_per_thesis"
  ON "SupervisorAssignment" ("thesisId")
  WHERE "endedAt" IS NULL;

-- Satu skripsi ACTIVE/COMPLETED per mahasiswa (ADR-019, DCR-001)
CREATE UNIQUE INDEX "Thesis_one_open_per_student"
  ON "Thesis" ("studentId")
  WHERE "status" IN ('ACTIVE', 'COMPLETED');
```

Unique biasa (dapat dinyatakan di schema Prisma):

- `User.email`, `User.identityNumber` (nullable unique), `AuthSession.tokenId`, `Thesis.sourceSubmissionId`, `Revision.storedFileName`.
- `LecturerNote.correctsNoteId` (nullable unique, `DCR-002`): satu koreksi per catatan.
- `Revision (thesisId, versionNumber)` (ADR-003).

### Check constraint

```sql
ALTER TABLE "Revision"
  ADD CONSTRAINT "Revision_fileSizeBytes_range"
  CHECK ("fileSizeBytes" BETWEEN 1 AND 10485760);

ALTER TABLE "Revision"
  ADD CONSTRAINT "Revision_versionNumber_positive"
  CHECK ("versionNumber" >= 1);

ALTER TABLE "LecturerNote"
  ADD CONSTRAINT "LecturerNote_not_self_correction"
  CHECK ("correctsNoteId" IS NULL OR "correctsNoteId" <> "id");

-- Allowlist CLR-006. Tipe kolom tetap varchar sesuai ERD.
ALTER TABLE "GuidanceScheduleEvent"
  ADD CONSTRAINT "GuidanceScheduleEvent_eventType_allowed"
  CHECK ("eventType" IN ('CREATED', 'CONFIRMED', 'REJECTED', 'RESCHEDULE_PROPOSED', 'RESCHEDULE_ACCEPTED', 'RESCHEDULE_DECLINED', 'CANCELLED', 'COMPLETED'));

ALTER TABLE "GuidanceScheduleEvent"
  ADD CONSTRAINT "GuidanceScheduleEvent_status_values_allowed"
  CHECK (
    ("previousStatus" IS NULL OR "previousStatus" IN ('PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'))
    AND ("newStatus" IS NULL OR "newStatus" IN ('PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'))
  );

ALTER TABLE "ThesisStageHistory"
  ADD CONSTRAINT "ThesisStageHistory_sourceEvent_allowed"
  CHECK ("sourceEvent" IN ('TITLE_APPROVED', 'SUPERVISOR_ASSIGNED', 'FIRST_GUIDANCE_COMPLETED', 'FIRST_REVISION_UPLOADED', 'THESIS_COMPLETED', 'THESIS_CANCELLED'));
```

Ada 6 CHECK constraint. Tiga terakhir menegakkan allowlist CLR-006 di level database, jadi nilai di luar daftar ditolak walaupun backend lupa memvalidasi. Tipe kolom tetap `varchar` sesuai ERD.

### Index pencarian dan urutan waktu

| Tabel | Index | Tujuan |
|---|---|---|
| `AuthSession` | `(userId)` | Mencabut semua sesi pengguna |
| `TitleSubmission` | `(status, createdAt)`, `(studentId)` | Daftar admin dan riwayat mahasiswa |
| `SubmissionDecision` | `(submissionId, createdAt)` | Riwayat keputusan |
| `Thesis` | `(studentId)`, `(currentStage)`, `(status)` | Scope mahasiswa dan filter monitoring |
| `SupervisorAssignment` | `(supervisorId, endedAt)` | Scope dosen (assignment aktif) |
| `GuidanceSchedule` | `(thesisId, scheduledAt)`, `(status, scheduledAt)` | Daftar jadwal dan cek bentrok |
| `GuidanceScheduleEvent` | `(scheduleId, createdAt)` | Riwayat jadwal |
| `Revision` | `(thesisId, versionNumber)` (unique) | Riwayat versi |
| `LecturerNote` | `(thesisId, createdAt)` | Timeline catatan |
| `ThesisStageHistory` | `(thesisId, changedAt)` | Timeline monitoring |

### Integritas lintas tabel (ditegakkan di service, dalam transaksi)

- `LecturerNote.revisionId`, `scheduleId`, dan `correctsNoteId` harus merujuk data dengan `thesisId` yang sama.
- `SupervisorAssignment.supervisorId` harus user `DOSEN` berstatus `ACTIVE`, sedangkan `assignedById` harus `ADMIN`.
- `Thesis.studentId` sama dengan `TitleSubmission.studentId` asal.
- Nomor versi revisi dihitung di dalam transaksi dengan penguncian baris thesis. Unique `(thesisId, versionNumber)` menjadi pengaman terakhir saat upload bersamaan.

## State machine

### `TitleSubmission`

Lihat tabel transisi lengkap di CLR-005 dan CLR-012. Ringkasnya:

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED : mahasiswa submit
    SUBMITTED --> UNDER_REVIEW : admin mulai tinjau
    UNDER_REVIEW --> APPROVED : admin setujui
    UNDER_REVIEW --> REJECTED : admin tolak
    DRAFT --> WITHDRAWN : mahasiswa tarik
    SUBMITTED --> WITHDRAWN : mahasiswa tarik
    UNDER_REVIEW --> WITHDRAWN : mahasiswa tarik
    APPROVED --> [*]
    REJECTED --> [*]
    WITHDRAWN --> [*]
```

### `GuidanceSchedule` (ADR-008)

| Dari | Aksi | Aktor | Ke | Event |
|---|---|---|---|---|
| — | Ajukan jadwal | Mahasiswa pemilik | `PENDING` | `CREATED` |
| `PENDING` | Konfirmasi | Dosen pembimbing aktif | `CONFIRMED` | `CONFIRMED` |
| `PENDING` | Tolak (alasan opsional) | Dosen pembimbing aktif | `REJECTED` | `REJECTED` |
| `PENDING` | Batalkan (alasan wajib) | Mahasiswa pemilik | `CANCELLED` | `CANCELLED` |
| `PENDING`/`CONFIRMED` | Usulkan waktu baru | Mahasiswa pemilik atau dosen pembimbing aktif | `RESCHEDULE_PROPOSED` | `RESCHEDULE_PROPOSED` (simpan `previousStatus`, `oldTime`, `proposedTime`) |
| `RESCHEDULE_PROPOSED` | Terima usulan | Pihak penerima usulan | `CONFIRMED` (`scheduledAt ← proposedAt`) | `RESCHEDULE_ACCEPTED` |
| `RESCHEDULE_PROPOSED` | Tolak usulan | Pihak penerima usulan | Status asal (`PENDING`/`CONFIRMED`) | `RESCHEDULE_DECLINED` |
| `CONFIRMED` | Batalkan (alasan wajib) | Mahasiswa pemilik atau dosen pembimbing aktif | `CANCELLED` | `CANCELLED` |
| `CONFIRMED` | Tandai selesai | Dosen pembimbing aktif | `COMPLETED` | `COMPLETED` |

`REJECTED`, `CANCELLED`, dan `COMPLETED` adalah status terminal. Cek bentrok slot 60 menit dijalankan sesuai CLR-004; jadwal `CONFIRMED` yang sedang menunggu jawaban usulan jadwal ulang tetap memesan slot lamanya (CLR-014).

### Tahap `Thesis` (ADR-009)

Urutan dan pemicu tahap mengikuti CLR-002. Penanda `COMPLETED` mengikuti CLR-001. Penghentian (`status = CANCELLED`) mengikuti `DCR-001`: tahap tidak berubah, dan satu baris histori `THESIS_CANCELLED` dicatat beserta alasannya.

## Data sintetis

Seed `SBS-19` hanya memakai data buatan: email domain contoh (misalnya `@example.test`), nama fiktif, nomor identitas fiktif, dan password demo yang tidak dipakai di production. Data pribadi nyata dilarang.
