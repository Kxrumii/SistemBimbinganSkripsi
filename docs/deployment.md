# Panduan Deployment & Operasional Kontainer — Sistem Bimbingan Skripsi (Kelompok A4)

> **Status:** Fondasi containerization (`client/Dockerfile`, `server/Dockerfile`, `compose.yaml`, dan `compose.dev.yaml`) tersedia pada `SBS-04`. Domain `sbs.kxrumii.my.id` dengan HTTPS dan Cloudflare Tunnel sudah berjalan sebagai staging yang dikunci Basic Auth (rantai proxy §5.1, rilis manual §7). Finalisasi deployment tetap di `SBS-14`, sedangkan backup dan restore pada `SBS-15`.

---

## 1. Perbandingan Dua Mode Operasional

Proyek memisahkan alur **Development Lokal (Mode A)** dan **Compose Full Stack (Mode B)** agar pengembangan di host tetap praktis tanpa mengurangi isolasi jaringan dan port pada stack utama.

### Mode A — Development Lokal (`compose.yaml` + `compose.dev.yaml`)

- **Database (`db`):** Dijalankan dalam container menggunakan project terpisah `sbs-dev` melalui `npm run dev:db:up` (`docker compose -p sbs-dev -f compose.yaml -f compose.dev.yaml up -d db`). Override `compose.dev.yaml` menambahkan port binding khusus `127.0.0.1:5432:5432` pada bridge `dev_local`.
- **Backend (`api`):** Berjalan langsung di host melalui `npm run dev:server` (atau `npm run dev`), mendengarkan pada **`API_HOST=127.0.0.1`** dan `API_PORT=3000`.
- **Frontend (`client`):** Berjalan di host melalui Vite (`http://127.0.0.1:5173`) dan mem-proxy `/api/*` ke `http://127.0.0.1:3000`.
- **Koneksi DB:** `DATABASE_URL` pada `.env` memakai host **`127.0.0.1:5432`**.

### Mode B — Compose Full Stack (`compose.yaml` saja)

> **Penting:** Jangan menyertakan `compose.dev.yaml` saat menjalankan stack penuh atau lingkungan server.

- **Seluruh Service (`web`, `api`, `db`):** Berjalan sebagai container terorkestrasi oleh `compose.yaml`.
- **Database (`db`):** `postgres:16-alpine` hanya berada pada jaringan `internal` (`internal: true`) **tanpa publikasi port ke host**.
- **Backend (`api`):** Node.js 22 non-root (`uid=1000(node)`), di-override eksplisit dengan **`API_HOST=0.0.0.0`** di dalam jaringan `internal`, tanpa port host. Terhubung ke PostgreSQL menggunakan hostname internal **`db:5432`**.
- **Frontend (`web`):** `nginxinc/nginx-unprivileged:1.30.6-alpine` (`uid=101(nginx)`), menyajikan hasil build SPA, menyediakan `/healthz`, dan mem-proxy `/api/` menuju `http://api:${API_PORT}` dengan batas body `client_max_body_size 12m;`. Hanya `web` yang di-bind ke loopback host (`${WEB_BIND_ADDRESS:-127.0.0.1}:${WEB_PORT:-8080}:8080`).

```mermaid
flowchart LR
    Host["Loopback Host / Reverse Proxy (127.0.0.1:WEB_PORT)"] --> WEB["web (Nginx 1.30.6 unprivileged :8080)"]
    WEB -->|"/api/* (client_max_body_size 12m, internal network)"| API["api (Express.js :3000, API_HOST=0.0.0.0, user node)"]
    API -->|"db:5432 (internal network)"| DB[("db (PostgreSQL 16)")]
    API -->|"Mount privat /app/storage/revisions"| UP[("Volume sbs_uploads")]
    DB -->|"Mount /var/lib/postgresql/data"| PG[("Volume sbs_pgdata")]
```

| Service | Image / Build | Jaringan | Port Host (Mode B) | Volume Persisten |
|---|---|---|---|---|
| `web` | `client/Dockerfile` (`nginxinc/nginx-unprivileged:1.30.6-alpine`) | `frontend`, `internal` | `${WEB_BIND_ADDRESS:-127.0.0.1}:${WEB_PORT:-8080}:8080` | — |
| `api` | `server/Dockerfile` (`node:22-slim`, user `node`) | `internal` | Tidak dibuka | `sbs_uploads` -> `/app/storage/revisions` |
| `db` | `postgres:16-alpine` | `internal` | Tidak dibuka | `sbs_pgdata` -> `/var/lib/postgresql/data` |

> **Catatan keamanan:** Detail operasional server privat (hostname internal, IP privat, username, atau credential) tidak dicantumkan di repository sesuai ADR-012.

---

## 2. Persiapan Environment (`.env`)

1. Salin template environment di root repository:
   ```bash
   cp .env.example .env
   ```
2. Hasilkan password acak URL-safe (hex) untuk database:
   ```bash
   openssl rand -hex 32
   ```
3. Isi `.env`:
   - `POSTGRES_DB` & `POSTGRES_USER`: gunakan huruf kecil, angka, atau underscore (`[a-z0-9_]+`).
   - `POSTGRES_PASSWORD`: isi dengan hasil `openssl rand -hex 32`.
   - `DATABASE_URL`: untuk Mode A, gunakan password yang sama persis dengan format `postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@127.0.0.1:5432/<POSTGRES_DB>?schema=public`. (Pada Mode B, `compose.yaml` membentuk URL ke `@db:5432` secara otomatis.)
   - `API_HOST`: pertahankan `127.0.0.1` di `.env` untuk Mode A. (Pada Mode B, `compose.yaml` otomatis meng-override menjadi `0.0.0.0` di dalam jaringan internal container.)
   - `WEB_BIND_ADDRESS`: pertahankan `127.0.0.1`.
   - `CLIENT_ORIGIN`: `http://127.0.0.1:5173` untuk Mode A (sama dengan alamat Vite; backend mencocokkan `Origin` secara persis), atau `http://127.0.0.1:8080` (atau origin HTTPS domain target) untuk Mode B.
   - `JWT_SECRET`: isi dengan hasil `openssl rand -hex 32` yang berbeda dari password database. `compose.yaml` dan backend menolak berjalan tanpa nilai ini.
   - `TRUST_PROXY`: pertahankan `1` untuk Mode A dan Mode B lokal. Untuk server di belakang reverse proxy tambahan, lihat §5.1.
4. Pastikan `.env` tidak dilacak Git (`git status --short`) dan tetap masuk `.dockerignore`.
5. Repository menggunakan satu file `.env` di root saja (**jangan** membuat `server/.env`); `server/prisma7.config.ts` memuat root `.env` secara eksplisit dengan `override: false`, sehingga variabel environment proses/CI tetap diprioritaskan di atas `.env` lokal.

---

## 3. Command Operasional Harian

### Mode A — Database Development

```bash
npm run dev:db:up
npm run dev
# Hentikan database development tanpa menghapus volume:
npm run dev:db:down
```

### Mode B — Compose Full Stack

1. Validasi konfigurasi dan build image:
   ```bash
   docker compose config --quiet
   docker compose build
   ```
2. Jalankan seluruh service dan pantau hingga `healthy`:
   ```bash
   docker compose up -d
   docker compose ps
   ```
3. Lihat log dan restart service:
   ```bash
   docker compose logs --tail=100
   docker compose logs -f api
   docker compose restart api
   ```
4. Hentikan stack tanpa menghapus volume data:
   ```bash
   docker compose stop
   # atau:
   docker compose down
   ```

> **Larangan mutlak:** Jangan menjalankan `docker compose down -v` atau `docker volume prune` pada lingkungan yang menyimpan data karena `-v` menghapus named volume `sbs_pgdata` dan `sbs_uploads`.

---

## 4. Pemeriksaan Healthcheck & Endpoint

- **Nginx web container (`web`):** `curl -fsS http://127.0.0.1:8080/healthz` -> `ok`
- **Frontend SPA (`web`):** `curl -I http://127.0.0.1:8080/` -> `HTTP/1.1 200 OK`
- **API health via reverse proxy:** `curl -fsS http://127.0.0.1:8080/api/v1/health` -> JSON `success: true`, `data.status: "ok"`, `data.service: "sbs-api"` tanpa membocorkan credential atau konfigurasi internal.

---

## 5. Persistensi Volume & Integrasi Proxy Eksternal

- **`sbs_pgdata`:** Menyimpan data PostgreSQL 16 pada `/var/lib/postgresql/data` dan bertahan saat container di-restart atau di-recreate.
- **`sbs_uploads`:** Dipasang khusus pada container `api` di `/app/storage/revisions` (user `node`). Tidak terpasang ke `web` dan tidak disajikan sebagai static file publik. Batas `client_max_body_size 12m;` pada `location /api/` di Nginx memberi ruang multipart overhead untuk batas bisnis 10 MiB (`10.485.760` byte) yang akan divalidasi backend di `SBS-09`.
- **Integrasi `SBS-14` & `SBS-15`:** Reverse proxy utama dan/atau Cloudflare Tunnel pada server produksi cukup meneruskan trafik HTTPS `https://sbs.kxrumii.my.id` ke listener loopback `127.0.0.1:${WEB_PORT}`, dengan `CLIENT_ORIGIN=https://sbs.kxrumii.my.id`.

### 5.1 Rantai proxy production dan IP klien (`SBS-14`)

Di server, request melewati beberapa proxy sebelum sampai ke `api`:

```mermaid
flowchart LR
    B["Browser"] -->|HTTPS| CF["Cloudflare"]
    CF --> T["Cloudflare Tunnel (loopback)"]
    T --> H["Reverse proxy host (Nginx)"]
    H -->|"127.0.0.1:WEB_PORT"| WEB["web (Nginx container)"]
    WEB -->|"/api/*"| API["api (Express)"]
```

Setiap proxy menambahkan alamat pengirimnya ke `X-Forwarded-For`, sehingga header yang tiba di `api` berbentuk `<IP klien>, <Cloudflare Tunnel>, <gateway Docker>`. Express memakai setting `trust proxy` untuk memilih IP klien dari header ini, dan IP tersebut menjadi kunci rate limit login (20 percobaan per 15 menit).

| `TRUST_PROXY` | IP klien yang terbaca di server | Dampak |
|---|---|---|
| `1` (default) | gateway Docker, sama untuk semua pengunjung | Rate limit login berlaku global: satu orang yang salah password berkali-kali bisa memblokir login semua pengguna. |
| `loopback,uniquelocal` (direkomendasikan untuk server) | IP publik klien | Rate limit berlaku per klien. Alamat loopback dan privat dianggap proxy, sehingga nilai ini tetap benar bila jumlah proxy berubah. |
| `3` | IP publik klien | Setara untuk rantai di atas, tetapi harus diubah bila jumlah proxy berubah. Jumlah yang terlalu besar membuat header palsu dari klien ikut dipercaya. |

Ketentuan:

- `TRUST_PROXY` menerima jumlah hop (`0`–`10`) atau daftar preset `loopback`, `linklocal`, `uniquelocal`, IP, atau CIDR yang dipisah koma. Nilai `true` ditolak saat startup karena membuat `X-Forwarded-For` dari klien bisa dipalsukan.
- Reverse proxy host wajib meneruskan `X-Forwarded-For $proxy_add_x_forwarded_for` dan `X-Forwarded-Proto https`. Container `web` mempertahankan `X-Forwarded-Proto` dari proxy di depannya, dan memakai skema koneksinya sendiri bila header itu tidak ada.
- Listener reverse proxy host dan port `web` hanya di-bind ke loopback, sehingga satu-satunya jalur masuk adalah Cloudflare Tunnel dan klien tidak bisa melewati proxy yang dipercaya.

---

## 6. Smoke Test Domain (`SBS-14`)

Jalankan [`infra/smoke_test.py`](../infra/smoke_test.py) setiap kali server di-update. Skrip hanya memakai Python standard library, sehingga bisa dijalankan dari laptop maupun dari server:

```bash
python3 infra/smoke_test.py --prompt-secrets
```

`--prompt-secrets` menanyakan kredensial Basic Auth staging (`user:password`) dan password akun demo tanpa menampilkannya di layar. Alternatifnya, isi environment `SMOKE_BASIC_AUTH`, `SMOKE_PASSWORD`, `SMOKE_BASE_URL` (default `https://sbs.kxrumii.my.id`), dan `SMOKE_ACCOUNTS`.

| Pemeriksaan | Lulus bila |
|---|---|
| `tls` | Sertifikat valid untuk domain dan masih berlaku minimal 7 hari |
| `redirect-https` | `http://` dialihkan ke `https://` |
| `akses-staging` | Melaporkan apakah situs masih dikunci Basic Auth. `FAIL` bila kredensial `SMOKE_BASIC_AUTH` ditolak, dan pemeriksaan sesudahnya `SKIP` |
| `healthz`, `spa`, `spa-deep-link` | Nginx sehat, SPA dan route seperti `/app/dashboard` membalas HTML |
| `header-keamanan` | `Content-Security-Policy` (`script-src 'self'`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` ada |
| `api-health` | `/api/v1/health` membalas `success: true` tanpa detail internal |
| `api-tanpa-sesi`, `login-tanpa-origin` | `401 UNAUTHENTICATED` dan `403 CSRF_INVALID` |
| `login-<role>` | Login `200` dengan role benar, cookie `HttpOnly; SameSite=Lax` (+ `Secure` pada HTTPS), `/auth/me` `200`, logout `200`, cookie lama ditolak `401` |

Exit code `0` berarti tidak ada `FAIL`. `SKIP` muncul bila staging terkunci tanpa kredensial, atau `SMOKE_PASSWORD` tidak diisi. Setiap run memakai 4 percobaan login dari batas 20 per 15 menit per klien. Output tidak memuat password, cookie, atau token, sehingga aman dilampirkan sebagai evidence.

---

## 7. Rilis Manual dengan Service `migrate` (`SBS-21`)

Image `api` production sengaja tidak membawa CLI Prisma (`devDependency`), sehingga migration tidak dijalankan dari container `api`. Untuk itu `compose.yaml` menyediakan service sekali-jalan **`migrate`**:

- Dibangun dari `server/Dockerfile` dengan `target: builder` (dependency lengkap, CLI Prisma `7.10.1`, dan source `server/`).
- Memakai Compose profile `tools`, sehingga tidak ikut berjalan pada `docker compose up -d` biasa.
- Hanya terhubung ke jaringan `internal` dan tidak mempublikasikan port ke host.
- `DATABASE_URL` dibentuk dari `.env` dengan host `db:5432`, sama seperti service `api`. `SEED_DEMO_PASSWORD` diteruskan dari environment, sehingga secret tidak muncul di argumen command line maupun log.
- Perintah bawaan: `npm run db:migrate:deploy --workspace=server`. Perintah lain (seed, status) diberikan saat `run`.

Semua perintah dijalankan di direktori repository server. `<project>` adalah nama project Compose yang dipakai server. Image `migrate` dibangun otomatis oleh Compose, jadi tidak perlu `docker build` manual.

1. **Backup dan titik rollback:**
   ```bash
   docker compose -p <project> exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' </dev/null > backup-<tanggal>.dump
   docker tag <project>-api:latest <project>-api:rollback-<sha-lama>
   docker tag <project>-web:latest <project>-web:rollback-<sha-lama>
   ```
   Simpan dump di luar repository dengan permission `600`.
2. **Update kode dan build:**
   ```bash
   git fetch origin && git merge --ff-only origin/main
   docker compose -p <project> build
   docker compose -p <project> --profile tools build migrate
   ```
3. **Migration.** Aman dijalankan berulang: migration yang sudah diterapkan dilewati.
   ```bash
   docker compose -p <project> --profile tools run --rm migrate </dev/null
   ```
4. **Seed (opsional, idempoten).** `NODE_ENV=production` pada service `migrate` membuat seed menolak berjalan bila `SEED_DEMO_PASSWORD` kosong. Isi nilainya di `.env` server atau export di shell sebelum menjalankan:
   ```bash
   docker compose -p <project> --profile tools run --rm migrate npm run db:seed --workspace=server </dev/null
   ```
   Seed hanya membuat akun `@seed.example.test`.
5. **Periksa status migration.** Hasil yang diharapkan: *up to date*.
   ```bash
   docker compose -p <project> --profile tools run --rm migrate npm exec --workspace=server -- prisma migrate status --schema=prisma/schema.prisma </dev/null
   ```
6. **Jalankan versi baru:** `docker compose -p <project> up -d --no-build`, lalu tunggu `docker compose -p <project> ps` menunjukkan ketiga service `healthy`.
7. **Verifikasi:** jalankan smoke test §6. Jangan memakai `prune` pada server bersama.

**Rollback:** tag ulang image `rollback-<sha-lama>` menjadi `latest`, lalu `docker compose -p <project> up -d --no-build`. Bila migration sudah mengubah data, pulihkan database dari dump langkah 1 dengan `pg_restore --clean`.

> Gunakan `</dev/null` pada `docker compose exec`/`run` di dalam skrip heredoc yang dikirim lewat SSH. Tanpa itu, perintah Docker ikut membaca stdin dan sisa skrip tidak pernah dijalankan.

> **Verifikasi CI:** job `Docker Compose Integration` menjalankan service `migrate` dua kali, memastikan jumlah baris `_prisma_migrations` sama dengan jumlah folder di `server/prisma/migrations`, `prisma migrate status` melaporkan *up to date*, seed idempoten (jumlah data sama setelah dua kali seed), dan seed menolak berjalan tanpa `SEED_DEMO_PASSWORD`.


---

## 8. Troubleshooting Singkat

- **Backend lokal gagal terhubung ke database:** Pastikan `npm run dev:db:up` sudah dijalankan dan `DATABASE_URL` pada `.env` menggunakan host `127.0.0.1:5432` dengan password hex URL-safe yang identik dengan `POSTGRES_PASSWORD`.
- **Error validasi environment saat startup `api`:** Periksa `docker compose logs api`. Pastikan `DATABASE_URL` menggunakan skema `postgres://`/`postgresql://`, `API_HOST` berupa IP/hostname valid tanpa skema URL, dan `CLIENT_ORIGIN` berupa URL `http(s)` tanpa wildcard `*`.
- **Semua pengguna mendapat `429 TOO_MANY_REQUESTS` saat login di server:** `TRUST_PROXY` kemungkinan masih `1`, sehingga semua pengunjung terbaca sebagai satu IP. Set `TRUST_PROXY=loopback,uniquelocal` di `.env` server, lalu jalankan ulang `api` (`docker compose up -d api`).
- **Port `5432` atau `8080` sudah dipakai di host:** Pastikan instance database atau service lain di host tidak memakai port tersebut; untuk `web`, ubah `WEB_PORT` di `.env` (misalnya `8081`).
