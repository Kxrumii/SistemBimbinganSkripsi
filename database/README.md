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

### Akun demo (data sintetis)

Seed membuat akun berikut. Password semua akun diambil dari `SEED_DEMO_PASSWORD`. Jika variabel itu kosong dan `NODE_ENV` bukan `production`, password default-nya `DemoSBS2026!`. Pada `production`, `SEED_DEMO_PASSWORD` wajib diisi.

| Email | Role | Skenario |
|---|---|---|
| `admin@seed.example.test` | `ADMIN` | Pengelola sistem |
| `dosen1@seed.example.test` | `DOSEN` | Pembimbing aktif `mhs1` |
| `dosen2@seed.example.test` | `DOSEN` | Mantan pembimbing `mhs5` (assignment sudah berakhir) dan pembimbing `mhs6` yang skripsinya dihentikan |
| `dosen3@seed.example.test` | `DOSEN` | Pembimbing aktif `mhs5` |
| `mhs1@seed.example.test` | `MAHASISWA` | Thesis tahap `GUIDANCE_IN_PROGRESS`, 8 sesi `COMPLETED` (minimal sesi terpenuhi, CLR-009) dan 1 jadwal `CONFIRMED`, catatan dosen beserta koreksinya |
| `mhs2@seed.example.test` | `MAHASISWA` | Pengajuan judul `UNDER_REVIEW` |
| `mhs3@seed.example.test` | `MAHASISWA` | Pengajuan `REJECTED` dan pengajuan baru berstatus `DRAFT` |
| `mhs4@seed.example.test` | `MAHASISWA` | Thesis `TITLE_APPROVED`, belum ada pembimbing |
| `mhs5@seed.example.test` | `MAHASISWA` | Thesis `SUPERVISOR_ASSIGNED` dengan riwayat ganti pembimbing, tanpa aktivitas sejak 20 September 2026 (CLR-009) |
| `mhs6@seed.example.test` | `MAHASISWA` | Thesis `CANCELLED` (dihentikan prodi, `DCR-001`) dan pengajuan judul pengganti berstatus `DRAFT` |

`Revision` tidak di-seed karena membutuhkan file nyata di volume upload (dikerjakan pada `SBS-09`).

Semua tanggal seed bernilai tetap. Penanda tanpa aktivitas 30 hari dihitung dari tanggal saat aplikasi dibuka, jadi `mhs4` (aktivitas terakhir 12 November 2026) dan `mhs1` (3 Desember 2026) ikut tertandai bila demo dilakukan lebih dari 30 hari setelah tanggal tersebut.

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
