<div align="center">

<p><img src="docs/assets/readme/banner.webp" width="100%" alt="Banner Sistem Bimbingan Skripsi, Kelompok A4: kolase dashboard admin, halaman login di ponsel, tahapan skripsi, topi toga, catatan nama anggota, dan stempel ACC" /></p>

<br />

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

[![Buka Demo](https://img.shields.io/badge/Buka_Demo-sbs.kxrumii.my.id-1B5E48?style=for-the-badge&logo=googlechrome&logoColor=white)](https://sbs.kxrumii.my.id)
[![Rancangan Sistem](https://img.shields.io/badge/Rancangan-Use_Case_·_ERD_·_API-113D2F?style=for-the-badge&logo=readthedocs&logoColor=white)](docs/design/README.md)

[Tampilan](#tampilan) · [Fitur](#fitur-utama) · [Alur Skripsi](#alur-skripsi) · [Arsitektur](#arsitektur) · [Mulai Cepat](#mulai-cepat) · [Tim](#tim-pengembang) · [Dokumentasi](#dokumentasi-terkait)

</div>

> [!NOTE]
> Aplikasi dapat dicoba langsung di [sbs.kxrumii.my.id](https://sbs.kxrumii.my.id) dengan data demo sintetis. Situs ini terbuka untuk umum tetapi tidak diindeks mesin pencari. Ketujuh fitur wajib Kelompok A4 sudah tersedia, dan hasil pengujian (termasuk uji end-to-end di domain) tercatat di [`docs/testing.md`](docs/testing.md). Rancangan sistem berada di versi kerja v1.2: baseline v1.0 dari proposal ditambah perubahan `DCR-001` dan `DCR-002` (lihat [change register](docs/design/change-register.md)).

---

## Deskripsi Aplikasi

Aplikasi ini dirancang untuk mengelola alur bimbingan skripsi secara terstruktur antara administrator (`ADMIN`), dosen pembimbing (`DOSEN`), dan mahasiswa (`MAHASISWA`). Sistem mengandalkan basis data relasional PostgreSQL 16, kontrol akses di sisi backend, serta pencatatan riwayat revisi dan catatan dosen secara persisten.

---

## Tampilan

| Halaman login | Mahasiswa: dashboard dan langkah berikutnya |
|---|---|
| <img src="docs/assets/readme/login.webp" alt="Halaman login" /> | <img src="docs/assets/readme/mahasiswa-dashboard.webp" alt="Dashboard mahasiswa" /> |
| **Admin: dashboard dan pekerjaan yang menunggu** | **Dosen: jadwal bimbingan dengan filter mahasiswa** |
| <img src="docs/assets/readme/admin-dashboard.webp" alt="Dashboard administrator" /> | <img src="docs/assets/readme/dosen-jadwal.webp" alt="Jadwal bimbingan dosen" /> |
| **Dosen: catatan dosen per mahasiswa bimbingan** | **Admin: monitoring progres semua skripsi** |
| <img src="docs/assets/readme/dosen-catatan.webp" alt="Catatan dosen" /> | <img src="docs/assets/readme/admin-progres.webp" alt="Monitoring progres admin" /> |

<p align="center">
  <img src="docs/assets/readme/mobile-dashboard.webp" width="250" alt="Dashboard mahasiswa di layar 375 px" />
  &nbsp;&nbsp;
  <img src="docs/assets/readme/mobile-revisi.webp" width="250" alt="Berkas revisi di layar 375 px" />
  <br />
  <sub>Tampilan mobile (375 px): dashboard mahasiswa dan riwayat berkas revisi.</sub>
</p>

<sub>Semua screenshot memakai data demo sintetis (`db:seed` dan `infra/demo_data.py`). Nama anggota tim dipakai sebagai persona demo dengan persetujuan mereka; NIM, NIP, dan email bersifat fiktif (CLR-016).</sub>

---

## Fitur Utama

1. **Pengajuan judul skripsi** (`SBS-07`) — satu pengajuan aktif per mahasiswa; pengajuan ulang membuat record baru tanpa menghapus histori.
2. **Persetujuan judul** (`SBS-07`) — administrator menandai pengajuan sedang ditinjau lalu memutusnya (CLR-012). Persetujuan membentuk entitas skripsi secara atomik.
3. **Penetapan dosen pembimbing** (`SBS-06`) — satu pembimbing utama aktif per skripsi dengan histori assignment terjaga.
4. **Jadwal bimbingan** (`SBS-08`) — pengajuan, konfirmasi, penolakan, usulan waktu baru, pembatalan beralasan, dan pencegahan benturan jadwal dosen.
5. **Upload berkas revisi** (`SBS-09`) — berkas PDF/DOCX maksimal 10 MiB (`10.485.760` byte) ke penyimpanan privat berversi (*append-only*) dengan unduhan terotorisasi.
6. **Catatan dosen** (`SBS-10`) — umpan balik bersifat *append-only*; koreksi dibuat sebagai catatan baru yang merujuk catatan sebelumnya, satu koreksi per catatan (`DCR-002`).
7. **Monitoring progres** (`SBS-11`, `SBS-22`) — pelacakan tahapan proses dan lini masa milestone berbasis peristiwa database, dilengkapi pencarian, filter, dan dashboard per peran. Ditambah penanda skripsi tanpa aktivitas 30 hari, penghitung minimal 8 sesi bimbingan, kartu bimbingan yang dapat dicetak, dan penghentian skripsi oleh prodi (`DCR-001`).

### Fitur per Role

Ringkasan dari [matriks RBAC](docs/design/rbac-matrix.md).

<img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> bisa, untuk semua data &nbsp;·&nbsp; <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> bisa, hanya data miliknya (mahasiswa) atau mahasiswa bimbingan aktifnya (dosen) &nbsp;·&nbsp; <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> tidak bisa

| Kemampuan | Admin | Dosen | Mahasiswa |
|---|:---:|:---:|:---:|
| Login, logout, dan Profil Saya | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> |
| Kelola akun mahasiswa dan dosen (CLR-015, CLR-017) | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |
| Buat, kirim, dan tarik pengajuan judul | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Tinjau lalu setujui atau tolak pengajuan judul | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |
| Tetapkan atau ganti dosen pembimbing | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |
| Ajukan jadwal bimbingan | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Konfirmasi, tolak, dan tandai selesai jadwal | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |
| Usulkan ganti waktu dan batalkan jadwal | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Unggah berkas revisi | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Lihat dan unduh berkas revisi | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Tulis catatan dan koreksi | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |
| Baca catatan dosen | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Monitoring progres, timeline, dan kartu bimbingan | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> |
| Tandai skripsi selesai | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-terbatas.svg" width="14" alt="Ya, terbatas" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |
| Hentikan skripsi | <img src="docs/assets/readme/akses-penuh.svg" width="14" alt="Ya, semua data" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> | <img src="docs/assets/readme/akses-tidak-ada.svg" width="14" alt="Tidak" /> |

---

## Alur Skripsi

Tahap skripsi naik otomatis dari peristiwa di database, bukan diisi manual (CLR-002).

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#E7F4EE', 'primaryBorderColor': '#1B5E48', 'primaryTextColor': '#113D2F', 'lineColor': '#1B5E48', 'clusterBkg': '#F6FBF8', 'clusterBorder': '#9CC9B5', 'edgeLabelBackground': '#FFFFFF'}}}%%
flowchart LR
    A["Pengajuan Judul<br/>mahasiswa mengirim judul"] --> B
    subgraph aktif["Skripsi aktif"]
        direction LR
        B["Judul Disetujui<br/>admin menyetujui"] --> C["Pembimbing Ditetapkan<br/>admin menetapkan"]
        C --> D["Bimbingan Berjalan<br/>sesi pertama selesai"]
        D --> E["Revisi Berjalan<br/>berkas revisi pertama diunggah"]
    end
    E --> F(["Selesai<br/>ditandai pembimbing"])
    aktif -. "dihentikan prodi (DCR-001)" .-> X(["Dihentikan"])
    classDef done fill:#1B5E48,stroke:#113D2F,color:#FFFFFF
    classDef stop fill:#FDECEC,stroke:#B42318,color:#7A271A
    class F done
    class X stop
```

Pengajuan yang ditolak tidak membentuk skripsi; mahasiswa dapat membuat pengajuan baru tanpa menghapus riwayat sebelumnya.

---

## Arsitektur

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#E7F4EE', 'primaryBorderColor': '#1B5E48', 'primaryTextColor': '#113D2F', 'lineColor': '#1B5E48', 'clusterBkg': '#F6FBF8', 'clusterBorder': '#9CC9B5', 'edgeLabelBackground': '#FFFFFF'}}}%%
flowchart LR
    U["Browser"] -->|HTTPS| CF["Cloudflare Tunnel"]
    CF --> HN["Nginx host"]
    HN --> WEB["web<br/>Nginx + build React"]
    WEB -->|"/api/*"| API["api<br/>Express + Prisma"]
    API --> DB[("PostgreSQL 16<br/>volume pgdata")]
    API --> UP[("Berkas revisi<br/>volume uploads")]
    MIG["migrate<br/>profile tools"] -. "migration dan seed" .-> DB
    classDef store fill:#FFFFFF,stroke:#1B5E48,color:#113D2F
    classDef ext fill:#F1F5F9,stroke:#64748B,color:#1E293B
    class DB,UP store
    class U,CF,HN ext
```

Hanya `web` yang membuka port, dan hanya di loopback host. `api`, `db`, dan `migrate` berada di jaringan Docker internal. Detail ada di [`docs/deployment.md`](docs/deployment.md).

---

## Stack Teknologi

<p align="center">
  <img src="https://skillicons.dev/icons?i=react,vite,ts,tailwind,nodejs,express,prisma,postgres,docker,nginx,cloudflare,githubactions&perline=12" alt="React, Vite, TypeScript, Tailwind CSS, Node.js, Express, Prisma, PostgreSQL, Docker, Nginx, Cloudflare, GitHub Actions" />
</p>

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 (`client/`)
- **Backend:** Express.js + TypeScript (`server/`)
- **ORM:** Prisma `7.10.1` dengan driver adapter `@prisma/adapter-pg` *(konfigurasi `server/prisma7.config.ts`, schema dan migration di `server/prisma/`)*
- **Database:** PostgreSQL 16 (`postgres:16-alpine` pada internal Docker network)
- **Containerization:** Docker & Docker Compose (`client/Dockerfile`, `server/Dockerfile`, `compose.yaml`, `compose.dev.yaml`)
- **Web Serving & Reverse Proxy Kontainer:** Nginx unprivileged (`nginxinc/nginx-unprivileged:1.30.6-alpine` pada `client/nginx.conf`)
- **Lingkungan Deployment Target:** Server Linux dengan Docker Engine, Docker Compose, Nginx, dan Cloudflare Tunnel (`SBS-14`)

---

## Mulai Cepat

Untuk mencoba aplikasi di komputer sendiri dengan database development (Mode A). Penjelasan tiap langkah ada di bagian 1–4 di bawah.

```bash
git clone https://github.com/Kxrumii/SistemBimbinganSkripsi.git
cd SistemBimbinganSkripsi
npm ci
cp .env.example .env          # isi password database dan JWT_SECRET (bagian 3)
npm run dev:db:up
npm run db:migrate:deploy --workspace=server
npm run db:seed --workspace=server
npm run dev                   # buka http://127.0.0.1:5173
```

Akun demo lokal tercantum di [`database/README.md`](database/README.md#akun-demo), misalnya `admin@seed.example.test`.

---

## Struktur Monorepo

<details>
<summary>Tampilkan struktur folder</summary>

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
    ├── assets/readme/             # Screenshot dan ikon untuk README ini
    ├── design/                    # Rancangan resmi SBS-03 (baseline v1.0, versi kerja v1.2)
    │   ├── README.md              # Baseline, checksum, dan prosedur kontrol perubahan
    │   ├── baseline-v1.0/         # Use Case Diagram & ERD asli dari proposal (drawio + png)
    │   ├── use-case.md            # Spesifikasi UC-01 s.d. UC-15
    │   ├── rbac-matrix.md         # Matriks hak akses & aturan anti-IDOR
    │   ├── api-contract.md        # Kontrak REST API /api/v1
    │   ├── traceability.md        # Fitur → UC → tabel → endpoint → Issue → uji
    │   └── change-register.md     # Register perubahan (DCR) & klarifikasi (CLR)
    ├── ci.md                      # Panduan GitHub Actions CI dan troubleshooting
    ├── demo-e2e.md                # Naskah demo end-to-end untuk video presentasi (SBS-13)
    ├── deployment.md              # Panduan Mode A (Dev Lokal), Mode B (Full Compose), dan rilis dengan service migrate
    ├── frontend-components.md     # Katalog komponen UI bersama dan pola halaman (SBS-12, SBS-23)
    ├── test-matrix.md             # Matrix skenario uji integrasi dan keamanan (SBS-13)
    └── testing.md                 # Panduan verifikasi dan log hasil pengujian
```

</details>

---

## Prasyarat

- **Git**
- **Node.js** `>= 22.0.0` (LTS) dan **npm** `>= 10.0.0`
- **Docker Engine** dan **Docker Compose** v2 (`docker compose`)
- **OpenSSL** *(untuk menghasilkan password acak URL-safe)*

---

## 1. Clone Repository

```bash
git clone https://github.com/Kxrumii/SistemBimbinganSkripsi.git
cd SistemBimbinganSkripsi
```

---

## 2. Instalasi Dependency

Install seluruh dependency monorepo dari root menggunakan root `package-lock.json` tunggal:

```bash
npm ci
```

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

> [!CAUTION]
> Jangan pernah meng-commit `.env` atau credential asli ke repository Git. File `.env` hanya disimpan di root repository (tidak membuat `server/.env`); konfigurasi Prisma `server/prisma7.config.ts` pada `SBS-19` memuat root `.env` secara eksplisit dengan `override: false`, sehingga variabel environment proses/CI tetap diprioritaskan.

---

## 4. Menjalankan Database Development & Aplikasi Lokal

Gunakan workflow **Mode A (Development Lokal)** agar database PostgreSQL berjalan terisolasi pada loopback `127.0.0.1:5432` tanpa mengubah isolasi `compose.yaml` utama:

1. Nyalakan service database development (menggunakan project name terpisah `sbs-dev`):
   ```bash
   npm run dev:db:up
   ```
2. Buat tabel dan isi akun demo. **Wajib pada pertama kali**, dan diulang setelah memperbarui kode yang membawa migration baru. Tanpa langkah ini, login gagal dengan `500` karena tabel belum ada.
   ```bash
   npm run db:migrate:deploy --workspace=server
   npm run db:seed --workspace=server
   ```
   Seed aman dijalankan berulang. Password semua akun demo diambil dari `SEED_DEMO_PASSWORD`; bila kosong, password-nya `DemoSBS2026!` (hanya untuk lokal; akun demo di domain memakai password berbeda). Akun utama: `admin@seed.example.test`, `dosen1@seed.example.test`, dan `mhs1@seed.example.test`, ditambah persona anggota kelompok untuk demo (CLR-016; daftar lengkap di [`database/README.md`](database/README.md#akun-demo)). Berkas revisi demo diisi lewat API dengan `infra/demo_data.py` setelah aplikasi berjalan. Jika `SEED_DEMO_PASSWORD` diubah, jalankan ulang `db:seed` agar password akun demo ikut berubah.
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
4. Setelah selesai, hentikan database development **tanpa menghapus volume data**:
   ```bash
   npm run dev:db:down
   ```

### Login gagal saat development

<details>
<summary>Tabel gejala, penyebab, dan solusi</summary>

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

</details>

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

> [!WARNING]
> Jangan menjalankan `docker compose down -v` atau `docker volume prune` karena akan menghapus named volume `sbs_pgdata` dan `sbs_uploads`.

---

## 6. Perintah Build dan Verifikasi

Jalankan dari root repository untuk memeriksa kode:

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

Setiap push dan Pull Request ke `main` diperiksa otomatis oleh GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Empat job berjalan pada setiap pemeriksaan:

| Job | Yang diperiksa |
|---|---|
| **Security Scan** | Pemindaian secret dengan gitleaks dan kebersihan repository (tanpa `.env`, email asli, atau identitas server) |
| **Quality Gate** | Typecheck, lint, build, dan unit test di Node.js 22 |
| **Database Integration** | Migration, seed, dan test integrasi database di PostgreSQL 16 |
| **Docker Compose Integration** | Build image, healthcheck, smoke test, header keamanan, serta isolasi port, jaringan, dan volume |

CI tidak melakukan deployment ke server dan tidak menerbitkan image ke container registry. Penjelasan lengkap ada di [Dokumentasi CI](docs/ci.md) dan [Panduan Pengujian](docs/testing.md).

---

## Tim Pengembang

<table>
  <tr>
    <td align="center"><a href="https://github.com/Kxrumii"><img src="https://github.com/Kxrumii.png?size=120" width="80" alt="Fahri" /><br /><b>Fahri</b></a><br /><sub>Project Manager</sub></td>
    <td align="center"><a href="https://github.com/Azkiya51"><img src="https://github.com/Azkiya51.png?size=120" width="80" alt="Azkiya" /><br /><b>Azkiya</b></a><br /><sub>Autentikasi &amp; pengguna</sub></td>
    <td align="center"><a href="https://github.com/auliasdr24"><img src="https://github.com/auliasdr24.png?size=120" width="80" alt="Aulia" /><br /><b>Aulia</b></a><br /><sub>Judul &amp; jadwal</sub></td>
    <td align="center"><a href="https://github.com/putriazmi657-collab"><img src="https://github.com/putriazmi657-collab.png?size=120" width="80" alt="Azmi" /><br /><b>Azmi</b></a><br /><sub>Revisi &amp; catatan</sub></td>
    <td align="center"><a href="https://github.com/allprmn"><img src="https://github.com/allprmn.png?size=120" width="80" alt="Aldi" /><br /><b>Aldi</b></a><br /><sub>Monitoring &amp; UI</sub></td>
    <td align="center"><a href="https://github.com/aldenfalah26-dotcom"><img src="https://github.com/aldenfalah26-dotcom.png?size=120" width="80" alt="Alden" /><br /><b>Alden</b></a><br /><sub>Database, backup &amp; migration</sub></td>
  </tr>
</table>

| Anggota | Issue | Lingkup |
|---|---|---|
| Fahri (Project Manager) | [`SBS-01`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/1)–[`SBS-04`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/4), [`SBS-13`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/13), [`SBS-14`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/14), [`SBS-19`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/19), [`SBS-20`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/21), [`SBS-22`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/36), [`SBS-23`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/55) | Rancangan, fondasi aplikasi, database, CI, deployment, integrasi, audit keamanan, dan UI/UX |
| Azkiya | [`SBS-05`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/5), [`SBS-06`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/6) | Login, RBAC, kelola pengguna, dan penetapan pembimbing |
| Aulia | [`SBS-07`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/7), [`SBS-08`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/8) | Pengajuan dan persetujuan judul, jadwal bimbingan |
| Azmi | [`SBS-09`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/9), [`SBS-10`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/10) | Unggah dan riwayat berkas revisi, catatan dosen |
| Aldi | [`SBS-11`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/11), [`SBS-12`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/12) | Monitoring progres, pencarian, filter, dan komponen UI bersama |
| Alden | [`SBS-15`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/15), [`SBS-21`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/26) | Database production: backup dan restore, service `migrate` untuk migration dan seed |

[`SBS-16`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/16) sampai [`SBS-18`](https://github.com/Kxrumii/SistemBimbinganSkripsi/issues/18) (dokumen pengujian, laporan, slide, video demo, dan paket pengumpulan) dikerjakan bersama.

---

## Dokumentasi Terkait

- [Rancangan Sistem: Use Case, ERD, RBAC, API Contract (`docs/design/`)](docs/design/README.md)
- [Kamus Data ERD (`database/erd.md`)](database/erd.md)
- [Panduan GitHub Actions CI](docs/ci.md)
- [Panduan Deployment & Mode Operasional](docs/deployment.md)
- [Panduan & Log Pengujian](docs/testing.md)
- [Komponen UI Bersama](docs/frontend-components.md)
- [Kontrak Database (`database/README.md`)](database/README.md)
- [Kontrak Infrastruktur (`infra/README.md`)](infra/README.md)
- [Matriks Skenario Uji](docs/test-matrix.md)

<sub>Banner README memakai foto topi toga berstatus public domain (Waas and Son, koleksi Missouri Historical Society, via <a href="https://commons.wikimedia.org/wiki/File:Academic_Cap_Worn_by_Charles_Lindbergh_When_Receiving_Honorary_Degree_from_St._Joseph%27s_College_-_DPLA_-_29a14cce9563ff2c32cf921a2befc67e_(page_3).jpg">Wikimedia Commons</a>), screenshot aplikasi dengan data demo sintetis, dan font berlisensi SIL Open Font License (Plus Jakarta Sans, Instrument Serif, Caveat, JetBrains Mono).</sub>
