# Sistem Bimbingan Skripsi — Kelompok A4

[![CI](https://github.com/Kxrumii/SistemBimbinganSkripsi/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Kxrumii/SistemBimbinganSkripsi/actions/workflows/ci.yml)
[![Staging](https://img.shields.io/website?url=https%3A%2F%2Fsbs.kxrumii.my.id%2Fhealthz&label=staging&up_message=online&down_message=offline)](https://sbs.kxrumii.my.id)
![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7.10.1-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker_Compose-ready-2496ED?logo=docker&logoColor=white)

Aplikasi web pengajuan judul dan pemantauan proses bimbingan skripsi untuk Tugas Besar Pengembangan Aplikasi Web (PAW) Kelompok A4.

- **Repository:** https://github.com/Kxrumii/SistemBimbinganSkripsi
- **Domain:** `https://sbs.kxrumii.my.id` *(publik sejak 13 Desember 2026, tidak diindeks mesin pencari. Rilis manual, smoke test, dan gladi demo end-to-end di domain tercatat di [`docs/testing.md`](docs/testing.md))*

> **Status Repository:** Sudah tersedia di `main`: fondasi aplikasi dan Docker Compose (`SBS-04`), CI (`SBS-20`, `SBS-13`), rancangan sistem v1.2 (`docs/design/`, `SBS-03`, `DCR-001`, `DCR-002`), schema Prisma, migration, dan seed (`SBS-19`), autentikasi dan RBAC (`SBS-05`), shared frontend UI (`SBS-12`), pengajuan dan persetujuan judul (`SBS-07`), monitoring progres, penghentian skripsi, dan kartu bimbingan (`SBS-11`, `SBS-22`), jadwal bimbingan (`SBS-08`), upload dan riwayat berkas revisi (`SBS-09`), catatan dosen (`SBS-10`), kelola pengguna dan penetapan pembimbing (`SBS-06`), perbaikan UI/UX menyeluruh untuk desktop dan mobile (`SBS-23`), serta kesiapan demo: format NIM/NIP per role (CLR-015), panel Profil Saya, dan data demo bertanggal relatif dengan persona anggota kelompok (`SBS-13`, CLR-016). Aplikasi berjalan di domain sebagai staging (`SBS-14`), dengan skrip backup dan restore database serta berkas upload (`SBS-15`, `deployment.md` §9) dan service `migrate` untuk migration dan seed production (`SBS-21`, `deployment.md` §7).

---

## Deskripsi Aplikasi

Aplikasi ini dirancang untuk mengelola alur bimbingan skripsi secara terstruktur antara administrator (`ADMIN`), dosen pembimbing (`DOSEN`), dan mahasiswa (`MAHASISWA`). Sistem mengandalkan basis data relasional PostgreSQL 16, kontrol akses di sisi backend, serta pencatatan riwayat revisi dan catatan dosen secara persisten.

---

## Fitur Target (Kelompok A4)

1. **Pengajuan judul skripsi** (`SBS-07`) — satu pengajuan aktif per mahasiswa; pengajuan ulang membuat record baru tanpa menghapus histori.
2. **Persetujuan judul** (`SBS-07`) — administrator menandai pengajuan sedang ditinjau lalu memutusnya (CLR-012). Persetujuan membentuk entitas skripsi secara atomik.
3. **Penetapan dosen pembimbing** (`SBS-06`) — satu pembimbing utama aktif per skripsi dengan histori assignment terjaga.
4. **Jadwal bimbingan** (`SBS-08`) — pengajuan, konfirmasi, penolakan, usulan waktu baru, pembatalan beralasan, dan pencegahan benturan jadwal dosen.
5. **Upload berkas revisi** (`SBS-09`) — berkas PDF/DOCX maksimal 10 MiB (`10.485.760` byte) ke penyimpanan privat berversi (*append-only*) dengan unduhan terotorisasi.
6. **Catatan dosen** (`SBS-10`) — umpan balik bersifat *append-only*; koreksi dibuat sebagai catatan baru yang merujuk catatan sebelumnya.
7. **Monitoring progres** (`SBS-11`, `SBS-22`) — pelacakan tahapan proses dan lini masa milestone berbasis peristiwa database, dilengkapi pencarian, filter, dan dashboard per peran. Ditambah penanda skripsi tanpa aktivitas 30 hari, penghitung minimal 8 sesi bimbingan, kartu bimbingan yang dapat dicetak, dan penghentian skripsi oleh prodi (`DCR-001`).

---

## Stack Teknologi

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 (`client/`)
- **Backend:** Express.js + TypeScript (`server/`)
- **ORM:** Prisma `7.10.1` dengan driver adapter `@prisma/adapter-pg` *(konfigurasi `server/prisma7.config.ts`, schema dan migration di `server/prisma/`)*
- **Database:** PostgreSQL 16 (`postgres:16-alpine` pada internal Docker network)
- **Containerization:** Docker & Docker Compose (`client/Dockerfile`, `server/Dockerfile`, `compose.yaml`, `compose.dev.yaml`)
- **Web Serving & Reverse Proxy Kontainer:** Nginx unprivileged (`nginxinc/nginx-unprivileged:1.30.6-alpine` pada `client/nginx.conf`)
- **Lingkungan Deployment Target:** Server Linux dengan Docker Engine, Docker Compose, Nginx, dan Cloudflare Tunnel (`SBS-14`)

---

## Struktur Monorepo

```text
SistemBimbinganSkripsi/
├── .github/
│   ├── pull_request_template.md       # Template Pull Request
│   ├── fixtures/
│   │   └── prisma7.config.ts          # Fixture canonical config Prisma 7.10.1
│   ├── scripts/
│   │   ├── validate_db_contract.py    # Validator kontrak SBS-19 & output TAP
│   │   ├── verify_prisma_root_env.py  # Uji runtime root .env pada fixture sementara
│   │   ├── scan_repository_hygiene.py # Pemindaian kebersihan repository (SBS-13)
│   │   └── test_*.py                  # Self-test kedua validator
│   └── workflows/
│       └── ci.yml                     # GitHub Actions CI (4 job checks)
├── .gitattributes                 # Normalisasi line ending dan aturan file biner
├── .gitignore                     # Pengecualian node_modules, dist, .env, dan storage
├── .gitleaks.toml                 # Aturan pemindaian secret (job Security Scan)
├── .dockerignore                  # Pengecualian artefak lokal pada build context Docker
├── .env.example                   # Template placeholder environment variables
├── compose.yaml                   # Orkestrasi utama full stack (db, api, web)
├── compose.dev.yaml               # Override khusus dev lokal untuk akses db di 127.0.0.1:5432
├── package.json                   # Root npm workspaces dan scripts bersama
├── package-lock.json              # Lockfile tunggal monorepo
├── scripts/
│   └── dev.mjs                    # Runner development server client + server bersamaan
├── client/
│   ├── Dockerfile                 # Multi-stage build frontend + Nginx 1.30.6 unprivileged
│   ├── nginx.conf                 # Static SPA serving + proxy /api/ (client_max_body_size 12m)
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.app.json
│   ├── tsconfig.node.json
│   ├── vite.config.ts             # Konfigurasi Vite + Tailwind CSS + dev proxy /api
│   └── src/
│       ├── App.tsx                # Routing aplikasi dan guard per role
│       ├── main.tsx
│       ├── components/            # Layout, routing guard, dan komponen UI bersama (SBS-12, SBS-23)
│       ├── config/navigation.ts   # Menu sidebar per role
│       ├── contexts/              # AuthContext (sesi, CSRF, pemulihan lewat /auth/me)
│       ├── hooks/                 # Hook bersama, mis. useApiData
│       ├── pages/                 # Halaman fitur per menu (judul, progres, jadwal, dll.)
│       ├── types/                 # Tipe data bersama
│       └── lib/                   # apiClient (prefix /api/v1), API monitoring, label, format
├── server/
│   ├── Dockerfile                 # Multi-stage build backend Node.js 22 non-root
│   ├── eslint.config.js
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.build.json
│   ├── prisma7.config.ts          # Konfigurasi Prisma 7.10.1 (memuat .env di root repository)
│   ├── prisma/
│   │   ├── schema.prisma          # Schema database sesuai ERD v1.2 (11 tabel, DCR-001, DCR-002)
│   │   ├── migrations/            # Migration PostgreSQL (yang sudah di main tidak boleh diubah)
│   │   └── seed.ts                # Entry point seed data sintetis
│   └── src/
│       ├── app.ts                 # Konfigurasi Express app, Helmet, CORS, prefix /api/v1
│       ├── server.ts              # Startup server (API_HOST:API_PORT) & graceful shutdown
│       ├── config/env.ts          # Pemuatan & validasi environment variables saat startup
│       ├── database/              # Helper Prisma Client (driver adapter pg) dan logika seed
│       ├── generated/prisma/      # Prisma Client hasil generate (tidak masuk Git)
│       ├── middlewares/           # authenticate, CSRF, requireRole, notFound, dan errorHandler
│       ├── modules/               # Modul fitur: auth, monitoring, submission (judul)
│       ├── routes/                # Router fitur & GET /api/v1/health
│       ├── utils/                 # AppError, validasi, query daftar, response, scope, thesisGuard
│       └── __tests__/
│           ├── *.test.ts          # Unit test tanpa database (npm test)
│           └── database/          # Test integrasi API dan database terhadap PostgreSQL (npm run test:db)
├── database/
│   ├── README.md                  # Kontrak service PostgreSQL 16 untuk SBS-03 & SBS-19
│   └── erd.md                     # Kamus data ERD v1.2 (11 tabel), constraint, state machine
├── infra/
│   ├── README.md                  # Catatan batas jaringan kontainer untuk SBS-14 & SBS-15
│   ├── backup_restore.py          # Backup dan restore database + volume upload (SBS-15)
│   ├── demo_data.py               # Data demo lewat API setelah seed: revisi, catatan, skripsi selesai (SBS-13)
│   ├── smoke_test.py              # Smoke test domain setelah deploy (SBS-14)
│   ├── test_backup_restore.py     # Unit test backup/restore dengan docker palsu
│   ├── test_demo_data.py          # Unit test data demo dengan server API palsu
│   └── test_smoke_test.py         # Self-test smoke test dengan server HTTP palsu
└── docs/
    ├── design/                    # Rancangan resmi SBS-03 (baseline v1.0, versi kerja v1.2)
    │   ├── README.md              # Baseline, checksum, dan prosedur kontrol perubahan
    │   ├── baseline-v1.0/         # Use Case Diagram & ERD asli dari proposal (drawio + png)
    │   ├── use-case.md            # Spesifikasi UC-01 s.d. UC-15
    │   ├── rbac-matrix.md         # Matriks hak akses & aturan anti-IDOR
    │   ├── api-contract.md        # Kontrak REST API /api/v1
    │   ├── traceability.md        # Fitur → UC → tabel → endpoint → Issue → uji
    │   └── change-register.md     # Register perubahan (DCR) & klarifikasi (CLR)
    ├── ci.md                      # Panduan GitHub Actions CI dan troubleshooting
    ├── demo-e2e.md                # Naskah demo end-to-end akun anggota, maks. 10 menit (SBS-13)
    ├── deployment.md              # Panduan Mode A (Dev Lokal), Mode B (Full Compose), dan rilis dengan service migrate
    ├── frontend-components.md     # Katalog komponen UI bersama dan pola halaman (SBS-12, SBS-23)
    ├── test-matrix.md             # Matrix skenario uji integrasi dan keamanan (SBS-13)
    └── testing.md                 # Panduan verifikasi dan log hasil pengujian
```

---

## Prasyarat

- **Git**
- **Node.js** `>= 22.0.0` (LTS) dan **npm** `>= 10.0.0`
- **Docker Engine** dan **Docker Compose** v2 (`docker compose`)
- **OpenSSL** *(untuk menghasilkan password acak URL-safe)*

---

## 1. Clone Repository dan Checkout Branch Issue

Setiap Issue dikerjakan pada remote branch yang sudah disiapkan oleh Project Owner. **Jangan** membuat branch baru secara manual menggunakan `git switch -c`.

Contoh checkout untuk branch Issue yang belum di-merge (ganti dengan branch Issue terkait, misalnya `issue/5-authentication-rbac` untuk `#5`):

```bash
git clone https://github.com/Kxrumii/SistemBimbinganSkripsi.git
cd SistemBimbinganSkripsi
git fetch origin
git switch --track origin/issue/<nomor-issue>-<slug>
```

Jika branch Issue tersebut belum memiliki commit pekerjaan dan tertinggal dari `main`, jalankan `git merge --ff-only origin/main` sebelum mulai bekerja.

---

## 2. Instalasi Dependency

Install seluruh dependency monorepo dari root menggunakan root `package-lock.json` tunggal:

```bash
npm ci
```

*(Gunakan `npm install` hanya saat menambahkan atau memperbarui dependency sesuai persetujuan Issue terkait.)*

---

## 3. Konfigurasi Environment (`.env`)

1. Salin template environment di root repository:
   ```bash
   cp .env.example .env
   ```
2. Buat password PostgreSQL acak yang URL-safe (hex tanpa karakter khusus yang memecah URL):
   ```bash
   openssl rand -hex 32
   ```
3. Buka `.env`, pertahankan `POSTGRES_DB` dan `POSTGRES_USER` sebagai identifier sederhana (`[a-z0-9_]+`), lalu isi password hasil `openssl rand -hex 32` yang **sama persis** ke:
   - `POSTGRES_PASSWORD`
   - segmen password pada `DATABASE_URL` (`postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@127.0.0.1:5432/<POSTGRES_DB>?schema=public`)
4. Isi `JWT_SECRET` dengan nilai acak **berbeda** dari password database (minimal 32 karakter, mis. hasil `openssl rand -hex 32`). Backend menolak start tanpa `JWT_SECRET`, dan `compose.yaml` juga mewajibkannya. `SESSION_TTL_MS` (default `28800000` = 8 jam) mengatur masa berlaku sesi login.
5. Samakan `CLIENT_ORIGIN` dengan alamat yang dibuka di browser. Backend mencocokkan header `Origin` secara persis untuk request tulis (login, logout, dan seterusnya), jadi `http://localhost:5173` dan `http://127.0.0.1:5173` dianggap berbeda. Default-nya `http://127.0.0.1:5173`, sesuai alamat yang dicetak Vite.

> Jangan pernah meng-commit `.env` atau credential asli ke repository Git. File `.env` hanya disimpan di root repository (tidak membuat `server/.env`); konfigurasi Prisma `server/prisma7.config.ts` pada `SBS-19` memuat root `.env` secara eksplisit dengan `override: false`, sehingga variabel environment proses/CI tetap diprioritaskan.

---

## 4. Menjalankan Database Development & Aplikasi Lokal

Gunakan workflow **Mode A (Development Lokal)** agar database PostgreSQL berjalan terisolasi pada loopback `127.0.0.1:5432` tanpa mengubah isolasi `compose.yaml` utama:

1. Nyalakan service database development (menggunakan project name terpisah `sbs-dev`):
   ```bash
   npm run dev:db:up
   ```
2. Buat tabel dan isi akun demo. **Wajib pada pertama kali**, dan diulang setiap kali `main` membawa migration baru. Tanpa langkah ini, login gagal dengan `500` karena tabel belum ada.
   ```bash
   npm run db:migrate:deploy --workspace=server
   npm run db:seed --workspace=server
   ```
   Seed aman dijalankan berulang. Password semua akun demo diambil dari `SEED_DEMO_PASSWORD`; bila kosong, password-nya `DemoSBS2026!`. Akun utama: `admin@seed.example.test`, `dosen1@seed.example.test`, dan `mhs1@seed.example.test`, ditambah persona anggota kelompok untuk demo (CLR-016; daftar lengkap di [`database/README.md`](database/README.md#akun-demo)). Berkas revisi demo diisi lewat API dengan `infra/demo_data.py` setelah aplikasi berjalan. Jika `SEED_DEMO_PASSWORD` diubah, jalankan ulang `db:seed` agar password akun demo ikut berubah.
3. Jalankan frontend Vite dan backend Express secara bersamaan:
   ```bash
   npm run dev
   ```
   Atau jalankan secara terpisah:
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   - Backend API mendengarkan pada `127.0.0.1:3000` (`API_HOST=127.0.0.1` secara default di `.env`).
   - Frontend dev berjalan di `http://127.0.0.1:5173` dan meneruskan request `/api/*` ke backend melalui Vite proxy.
4. Setelah selesai bekerja, hentikan database development **tanpa menghapus volume data**:
   ```bash
   npm run dev:db:down
   ```

### Login gagal saat development

Saat terjadi error `500`, terminal backend mencetak `[sbs-api] Unhandled server error`. Baris terakhir pesannya menunjukkan penyebab:

| Gejala | Penyebab | Solusi |
|---|---|---|
| `500`, log: ``The table `public.User` does not exist`` | Migration belum dijalankan | Jalankan langkah 2 |
| `500`, log: `Authentication failed against the database server` | Password di `DATABASE_URL` tidak sama dengan password database | Lihat catatan di bawah tabel |
| `500`, log: `Can't reach database server` | Database development belum menyala | `npm run dev:db:up` |
| `401 INVALID_CREDENTIALS` dengan akun demo | Seed belum dijalankan, atau `SEED_DEMO_PASSWORD` diubah setelah seed | Jalankan ulang `npm run db:seed --workspace=server` |
| `403 CSRF_INVALID` | `CLIENT_ORIGIN` tidak sama persis dengan alamat di browser (`localhost` ≠ `127.0.0.1`) | Samakan `CLIENT_ORIGIN`, lalu restart backend |
| Backend tidak mau start: `JWT_SECRET must be at least 32 characters` | `JWT_SECRET` kosong | Isi sesuai langkah 4 bagian `.env` |

**Catatan password database:** password PostgreSQL ditetapkan saat volume development **pertama kali** dibuat. Mengubah `POSTGRES_PASSWORD` di `.env` setelahnya tidak mengubah password di database. Pilih salah satu:

- Kembalikan `POSTGRES_PASSWORD` dan password di `DATABASE_URL` ke nilai lama.
- Atau buat ulang database development. Perintah ini **menghapus seluruh data development lokal** (bukan database server), lalu ulangi langkah 1 dan 2:
  ```bash
  docker compose -p sbs-dev -f compose.yaml -f compose.dev.yaml down -v
  ```

---

## 5. Menjalankan Stack Penuh dengan Docker Compose

Untuk menguji seluruh stack container (`web`, `api`, dan `db`) sesuai kondisi produksi lokal, gunakan `compose.yaml` saja (**jangan** menyertakan `compose.dev.yaml`):

1. Pastikan `.env` sudah terisi credential valid. Jika menguji akses melalui `web` pada host yang sama, atur `CLIENT_ORIGIN=http://127.0.0.1:8080`.
2. Validasi, build, dan jalankan seluruh service:
   ```bash
   docker compose config --quiet
   docker compose up -d --build
   docker compose ps
   ```
3. Buat tabel dan isi akun demo lewat service sekali-jalan `migrate` (profile `tools`, `SBS-21`). Wajib pada pertama kali dan setiap ada migration baru; seed menolak berjalan bila `SEED_DEMO_PASSWORD` kosong:
   ```bash
   docker compose --profile tools run --rm migrate
   docker compose --profile tools run --rm migrate npm run db:seed --workspace=server
   ```
4. Verifikasi endpoint melalui satu listener loopback (`127.0.0.1:${WEB_PORT:-8080}`):
   - Frontend: `http://127.0.0.1:8080/`
   - Nginx health: `http://127.0.0.1:8080/healthz`
   - API health melalui proxy: `http://127.0.0.1:8080/api/v1/health`
5. Lihat log atau hentikan container tanpa menghapus volume:
   ```bash
   docker compose logs -f
   docker compose down
   ```
   > **Peringatan:** Jangan menjalankan `docker compose down -v` atau `docker volume prune` karena akan menghapus named volume `sbs_pgdata` dan `sbs_uploads`.

---

## 6. Perintah Build dan Verifikasi

Jalankan dari root repository sebelum membuat Pull Request:

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

Perintah per workspace:
- `npm run build:client`
- `npm run build:server`

---

## 7. Continuous Integration (GitHub Actions)

Repository dilengkapi automated CI pada [`.github/workflows/ci.yml`](.github/workflows/ci.yml) untuk setiap Pull Request menuju `main`, push ke `main`, dan trigger manual (`workflow_dispatch`). Pipeline menjalankan empat job: **`Security Scan`** (pemindaian secret gitleaks dan kebersihan repository), **`Quality Gate`** (self-test validator, uji runtime fixture sementara Prisma `7.10.1` untuk pemuatan root `.env`, typecheck, lint, build, dan unit tests Node.js `22.x`), kemudian **`Database Integration`** (PostgreSQL Mode A `127.0.0.1:5432`, proteksi anti-hapus schema, penguncian versi Prisma `7.10.1` & canonical `server/prisma7.config.ts`, serta gate kondisional `db:validate`, `db:migrate:deploy`, `db:seed`, dan `test:db` mulai `SBS-19`) bersama **`Docker Compose Integration`** (validasi konfigurasi, build, healthcheck, smoke test, serta verifikasi isolasi port, jaringan, dan volume) secara paralel.

Workflow ini tidak melakukan deployment ke server atau publish image ke container registry. Penjelasan detail kontrak database, batas baseline sebelum `SBS-19`, dan panduan troubleshooting tersedia pada [Dokumentasi CI](docs/ci.md) serta [Panduan Pengujian](docs/testing.md).

---

## Dokumentasi Terkait

- [Rancangan Sistem: Use Case, ERD, RBAC, API Contract (`docs/design/`)](docs/design/README.md)
- [Kamus Data ERD (`database/erd.md`)](database/erd.md)
- [Panduan GitHub Actions CI](docs/ci.md)
- [Panduan Deployment & Mode Operasional](docs/deployment.md)
- [Panduan & Log Pengujian](docs/testing.md)
- [Komponen UI Bersama](docs/frontend-components.md)
- [Naskah Demo End-to-End](docs/demo-e2e.md)
- [Kontrak Database (`database/README.md`)](database/README.md)
- [Kontrak Infrastruktur (`infra/README.md`)](infra/README.md)
- [Template Pull Request](.github/pull_request_template.md)
