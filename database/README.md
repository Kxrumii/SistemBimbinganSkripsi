# Database Foundation (`database/`)

Direktori ini memuat dokumentasi rancangan ERD dan artefak pendukung basis data (`SBS-03` dan `SBS-19`).

- **Kamus data ERD v1.1:** [`erd.md`](erd.md), berisi 11 tabel, enum, constraint, partial unique index, dan state machine. Skema Prisma pada `SBS-19` wajib mengikuti dokumen ini.
- **Diagram baseline (tidak diubah):** [`../docs/design/baseline-v1.0/erd.png`](../docs/design/baseline-v1.0/erd.png).
- **Perubahan rancangan:** setiap perubahan terhadap baseline wajib dicatat di [`../docs/design/change-register.md`](../docs/design/change-register.md) sebelum schema atau migration diubah.

## Kontrak Service PostgreSQL (dari `SBS-04`)

- **Engine:** PostgreSQL 16 (`postgres:16-alpine`).
- **Isolasi Mode Full Stack (`compose.yaml`):**
  - Berjalan hanya pada jaringan `internal` (`internal: true`), **tanpa publikasi port ke host**.
  - Service `api` terhubung melalui hostname internal **`db:5432`**.
- **Akses Mode Development Lokal (`compose.dev.yaml`):**
  - Override `compose.dev.yaml` menambahkan port binding khusus loopback **`127.0.0.1:5432:5432`** agar backend atau tools migrasi di host lokal dapat terhubung melalui `127.0.0.1:5432`.
  - Dijalankan dengan project terpisah `sbs-dev` melalui `npm run dev:db:up` dan dihentikan melalui `npm run dev:db:down` (tanpa menghapus volume).
- **Named Volume:** `sbs_pgdata` terpasang pada `/var/lib/postgresql/data`.
- **Variabel & Kredensial:** `POSTGRES_DB`, `POSTGRES_USER` (`[a-z0-9_]+`), `POSTGRES_PASSWORD` (hex URL-safe dari `openssl rand -hex 32`), dan `DATABASE_URL` yang memakai password identik.
- **Implementasi `SBS-19`:** Prisma ORM **`7.10.1`**, canonical `server/prisma7.config.ts`, `server/prisma/schema.prisma`, migration PostgreSQL, seed data sintetis, dan pengujian integritas database. Rinciannya ada di bagian "Implementasi Database (`SBS-19`)" di bawah.

## Implementasi Database (`SBS-19`)

Struktur database diimplementasikan dengan Prisma ORM `7.10.1` dan mengikuti ERD baseline v1.0 (11 tabel). Versi kerja v1.1 menambah satu nilai enum, satu nilai `CHECK` constraint, dan satu partial unique index lewat migration baru (`DCR-001`), tanpa menambah tabel atau kolom.

| Lokasi | Isi |
|---|---|
| `server/prisma/schema.prisma` | 7 enum dan 11 model sesuai ERD, termasuk partial unique index (preview feature `partialIndexes`) |
| `server/prisma/migrations/20261130000000_init_baseline_v1_0/` | Migration awal, ditambah CHECK constraint yang belum didukung schema Prisma |
| `server/prisma7.config.ts` | Konfigurasi Prisma kanonis (memuat `.env` di root repository) |
| `server/src/database/prisma.ts` | Helper `createPrismaClient()` dan `getPrismaClient()` dengan driver adapter `@prisma/adapter-pg` |
| `server/src/database/seed.ts` | Logika seed data sintetis yang idempoten (dipanggil oleh `server/prisma/seed.ts`) |
| `server/src/__tests__/database/` | Test integritas database terhadap PostgreSQL nyata |
| `server/src/generated/prisma/` | Prisma Client hasil generate (tidak masuk Git) |

### Menjalankan database lokal

Jalankan dari root repository. Pastikan `.env` sudah dibuat dari `.env.example`.

```bash
npm run dev:db:up                              # PostgreSQL 16 di 127.0.0.1:5432
npm ci                                         # sekaligus membuat Prisma Client (postinstall)
npm run db:generate --workspace=server         # buat ulang Prisma Client setelah schema berubah
npm run db:validate --workspace=server         # validasi schema
npm run db:migrate:deploy --workspace=server   # terapkan migration
npm run db:seed --workspace=server             # isi data sintetis (aman dijalankan berulang)
npm run test:db --workspace=server             # test integritas database (format TAP)
```

`test:db` membuat data test sendiri (domain email `test.example.test`) dan menghapusnya setelah selesai. Jangan jalankan `test:db` pada database production.

Untuk mengosongkan database development lalu menerapkan ulang migration, jalankan `npx prisma migrate reset` dari direktori `server/`. Perintah ini menghapus seluruh data, jadi hanya untuk database development.

### Akun demo

Seed membuat 21 akun berikut, semuanya berdomain `@seed.example.test`. Password semua akun diambil dari `SEED_DEMO_PASSWORD`. Jika variabel itu kosong dan `NODE_ENV` bukan `production`, password default-nya `DemoSBS2026!`. Pada `production`, `SEED_DEMO_PASSWORD` wajib diisi.

Nomor identitas mengikuti format CLR-015 tetapi fiktif: NIM `1yy7059xxx` (nomor urut 9xxx) dan NIP 18 digit dengan nomor urut `9xx`. Enam persona memakai nama anggota kelompok dengan persetujuan mereka (CLR-016); gelar dosen, NIM, NIP, dan email tetap fiktif. Seluruh data lain sintetis.

| Akun | Role | Skenario |
|---|---|---|
| `admin` | `ADMIN` | Admin Prodi; diperagakan Aldi saat demo. Akun admin lain dibuat lewat `admin:upsert` (CLR-017, `docs/deployment.md` §7.2), bukan lewat aplikasi |
| `fahri` | `DOSEN` | Persona anggota. Pembimbing Aulia, Aldi, dan `mhs8`; akan menjadi pembimbing Azkiya saat demo |
| `alden` | `DOSEN` | Persona anggota. Pembimbing Azmi, `mhs7`, dan `mhs10`; ada dua permintaan jadwal `PENDING` dan satu usulan ganti waktu |
| `dosen1` | `DOSEN` | Pembimbing `mhs1` |
| `dosen2` | `DOSEN` | Pembimbing `mhs9` dan `mhs6` (dihentikan), mantan pembimbing `mhs5` |
| `dosen3` | `DOSEN` | Pembimbing `mhs5` |
| `azkiya` | `MAHASISWA` | Persona anggota. Draf judul belum dikirim (awal alur demo) |
| `azmi` | `MAHASISWA` | Persona anggota. `GUIDANCE_IN_PROGRESS` bersama Alden: 4 sesi selesai dengan catatan, 1 dibatalkan, 1 `CONFIRMED` pagi hari seed dijalankan (siap ditandai selesai), 1 `PENDING` |
| `aulia` | `MAHASISWA` | Persona anggota. `GUIDANCE_IN_PROGRESS` bersama Fahri: 6 sesi selesai, 1 ditolak, 1 `CONFIRMED` dua hari lagi. Menjadi `REVISION_IN_PROGRESS` setelah `infra/demo_data.py` |
| `aldi` | `MAHASISWA` | Persona anggota, tetapi tidak dipakai login saat demo (Aldi memperagakan admin). `GUIDANCE_IN_PROGRESS` bersama Fahri: 4 sesi selesai dengan catatan, 1 `CONFIRMED` enam hari lagi, tanpa permintaan `PENDING` |
| `mhs1` | `MAHASISWA` | `GUIDANCE_IN_PROGRESS`, 8 sesi selesai (minimal sesi terpenuhi, CLR-009), 1 `CONFIRMED`, catatan beserta koreksinya |
| `mhs2` | `MAHASISWA` | Pengajuan judul `UNDER_REVIEW` |
| `mhs3` | `MAHASISWA` | Pengajuan `REJECTED` dan pengajuan baru berstatus `DRAFT` |
| `mhs4` | `MAHASISWA` | `TITLE_APPROVED`, belum ada pembimbing |
| `mhs5` | `MAHASISWA` | `SUPERVISOR_ASSIGNED` dengan riwayat ganti pembimbing, tanpa aktivitas lebih dari 30 hari (CLR-009) |
| `mhs6` | `MAHASISWA` | `CANCELLED` (dihentikan prodi, `DCR-001`) dan pengajuan pengganti `DRAFT` |
| `mhs7` | `MAHASISWA` | `GUIDANCE_IN_PROGRESS` bersama Alden, dengan usulan ganti waktu (`RESCHEDULE_PROPOSED`) |
| `mhs8` | `MAHASISWA` | 8 sesi selesai bersama Fahri. Menjadi `COMPLETED` setelah `infra/demo_data.py` |
| `mhs9` | `MAHASISWA` | 6 sesi selesai bersama `dosen2`. Menjadi `REVISION_IN_PROGRESS` setelah `infra/demo_data.py` |
| `mhs10` | `MAHASISWA` | `SUPERVISOR_ASSIGNED` (Alden), permintaan jadwal pertama `PENDING` |
| `mhs11` | `MAHASISWA` | Pengajuan judul `SUBMITTED` |

Semua tanggal relatif terhadap waktu seed dijalankan (jam dinding WIB), sehingga riwayat sesi tersebar sekitar 10 minggu ke belakang dan jadwal mendatang berada beberapa hari ke depan. Data akan menua: muat ulang data demo bila tanggalnya sudah terlalu jauh dari hari demo. Seed tidak menimpa baris yang sudah ada, jadi data segar hanya bisa dimuat ke database kosong.

### Data demo lewat API (`infra/demo_data.py`)

`Revision` tidak dibuat oleh seed, karena berkas harus tersimpan di volume upload dan container `migrate` tidak memasang volume itu. Setelah seed, jalankan:

```bash
python3 infra/demo_data.py --base-url http://127.0.0.1:8080   # Mode B lokal; Mode A: http://127.0.0.1:5173
```

Skrip ini (stdlib saja) login lewat API, lalu Aulia, `mhs8`, dan `mhs9` mengunggah PDF sintetis, Fahri menulis catatan untuk revisi Aulia dan menandai skripsi `mhs8` selesai. Langkah yang sudah ada dilewati, sehingga aman dijalankan ulang. Password dibaca dari `SMOKE_PASSWORD` atau ditanyakan dengan `--prompt-secrets`.

Untuk memuat ulang dari kondisi bersih di database development: `npx prisma migrate reset` dari direktori `server/` (menghapus seluruh data), lalu `npm run db:seed --workspace=server` dan skrip di atas. Untuk staging, lihat [`docs/deployment.md`](../docs/deployment.md) §7.1.

### Catatan untuk perubahan schema berikutnya

- Migration yang sudah ada di `main` tidak boleh diubah. Perubahan schema dibuat sebagai migration baru dan harus tercatat sebagai DCR di `docs/design/change-register.md` jika mengubah struktur ERD.
- Kondisi partial index `TitleSubmission_one_active_per_student` ditulis dalam bentuk yang sudah dinormalisasi PostgreSQL (`status = ANY (ARRAY[...])`). Jika ditulis dengan `IN (...)`, Prisma menganggapnya berbeda dan akan membuat ulang index pada setiap migration baru.
- CHECK constraint tidak dilacak Prisma. Saat membuat migration baru, pastikan SQL hasil generate tidak menghapus constraint tersebut. Test `schema-erd.test.ts` akan gagal jika ada constraint yang hilang.

## Kontrak Integrasi GitHub Actions CI (`Database Integration`)

Job `Database Integration` pada [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) menyediakan instance PostgreSQL 16 Mode A (`compose.yaml` + `compose.dev.yaml`) pada `127.0.0.1:5432` dengan `DATABASE_URL` sementara pada setiap Pull Request dan push ke `main`. Sebelum `SBS-19` dimulai (ketika schema, config Prisma, dependency, maupun script DB belum ada), CI menjalankan self-test validator kontrak dan memverifikasi kesiapan PostgreSQL (`PASS`), sementara Step Summary melaporkan `SBS-19 schema/script/migration contract` serta `Prisma application integration` sebagai `N/A`. Bila artefak parsial `SBS-19` ditambahkan tanpa kontrak lengkap, CI langsung menggagalkan job dan tidak turun ke status `N/A`.

Saat **`SBS-19`** (serta Pull Request setelahnya) mengimplementasikan database layer, repository wajib memenuhi seluruh kontrak berikut pada workspace `server/`:
- **Target versi & lockfile (`7.10.1` stable):**
  - `server/package.json` wajib mematok `devDependencies.prisma = "7.10.1"` dan `dependencies["@prisma/client"] = "7.10.1"` secara eksak (tanpa `^`, `~`, `latest`, Prisma 8 RC, maupun Prisma 6).
  - Root `package-lock.json` wajib mengunci kedua paket ke `7.10.1` (tanpa `server/package-lock.json` terpisah maupun override di root `package.json`), serta `npm ci` tidak boleh mengubah `package-lock.json`.
- **Canonical Prisma configuration (`server/prisma7.config.ts`) & pemuatan root `.env`:**
  - Wajib menyediakan tepat satu file konfigurasi non-symlink pada **`server/prisma7.config.ts`** dengan isi deterministik kanonis yang memuat root `.env` (`../.env` relatif terhadap `import.meta.url`) dengan `override: false` agar `DATABASE_URL` dari environment proses/CI tetap diprioritaskan (dan `server/.env` tidak dipakai):
    ```ts
    import dotenv from "dotenv";
    import path from "node:path";
    import { fileURLToPath } from "node:url";
    import { defineConfig } from "prisma/config";

    const configDirectory = path.dirname(fileURLToPath(import.meta.url));

    dotenv.config({
      path: path.resolve(configDirectory, "../.env"),
      override: false,
    });

    export default defineConfig({
      schema: "prisma/schema.prisma",
      migrations: {
        path: "prisma/migrations",
      },
      datasource: {
        url: process.env["DATABASE_URL"],
      },
    });
    ```
  - Dilarang membuat `.env` di dalam `server/`, menggunakan `import "dotenv/config"`, `process.cwd()`, atau `DOTENV_PATH`, membuat file konfigurasi alternatif atau symlink pada root repository maupun `server/` (`prisma.config.*`, `prisma7.config.*` selain `server/prisma7.config.ts`, `.config/prisma.*`, `.config/prisma7.*`, `.config/prisma.config.*`, maupun variasi `/index.*` untuk ekstensi `.js`, `.ts`, `.mjs`, `.cjs`, `.mts`, `.cts`), schema liar di luar `server/prisma/schema.prisma`, serta blok `"prisma"` pada root `package.json` maupun `server/package.json`. File `.env` lokal tidak pernah di-commit ke Git.
- **Artefak & lokasi kanonis pada `server/`:**
  - `server/prisma/schema.prisma` (non-empty, non-symlink); `db:validate` dan `db:migrate:deploy` wajib menuliskan eksplisit `--schema=prisma/schema.prisma` (atau `--schema prisma/schema.prisma`), tanpa `--config`, duplikasi `--schema`, traversal `..`, atau path absolut.
  - `server/prisma/migrations/migration_lock.toml` dengan `provider = "postgresql"`
  - Minimal satu `server/prisma/migrations/<nama_migrasi>/migration.sql` yang valid, non-empty, non-symlink, dan berisi SQL executable (bukan komentar atau `;` saja)
  - `server/prisma/seed.ts` (non-empty, non-symlink)
  - Direktori test khusus database `server/src/__tests__/database/*.test.ts` berisi minimal satu file test non-empty yang benar-benar dapat dijalankan
- **Script wajib pada `server/package.json` (harus satu direct local executable *fail-closed* dari dependency workspace tanpa wrapper `npx`/`npm`/`npm exec`, tanpa path `/` atau `\`, tanpa env prefix seperti `PATH=`/`NODE_PATH=`/`NODE_OPTIONS=`/`HOME=`/`IFS=`, dan tanpa `;`, `||`, `|`, `&&`, `&`, redirection, `$()`, backtick, placeholder, maupun unit test generik; hanya `NODE_ENV=test` yang diizinkan khusus pada `test:db`):**
  1. `db:validate` — `prisma validate --schema=prisma/schema.prisma`
  2. `db:migrate:deploy` — `prisma migrate deploy --schema=prisma/schema.prisma`
  3. `db:seed` — `tsx prisma/seed.ts`
  4. `test:db` — menjalankan database test directory memakai runner test bawaan dengan output TAP, misalnya:
     `node --import tsx --test --test-reporter=tap src/__tests__/database/*.test.ts`
- **Ketentuan immutability & batas verifikasi test:**
  - Migration SQL yang sudah ada pada base branch (`main`) bersifat immutable (tidak boleh dihapus, disymlink, diubah, atau diganti nama pada Pull Request berikutnya), dan kegagalan resolusi base commit atau `git ls-tree` akan langsung menggagalkan CI (*fail-closed*). Penambahan migrasi baru dilakukan melalui direktori migrasi baru.
  - Setelah `server/prisma/schema.prisma` tersedia di `main`, Pull Request yang menghapus file tersebut otomatis digagalkan.
  - Output TAP dari `test:db` diperiksa oleh CI untuk memastikan minimal satu test berjalan dan lulus (`# tests > 0`, `# pass > 0`, `# fail == 0`, serta tidak seluruh test berstatus skip). Karena CI tidak memverifikasi isi AST setiap test apakah benar-benar memanggil Prisma/PostgreSQL, reviewer pada `SBS-19` wajib meninjau bahwa test menjalankan operasi database nyata, bukan mock-only atau assertion statis. Detail lengkap dijelaskan pada [`docs/ci.md`](../docs/ci.md).
