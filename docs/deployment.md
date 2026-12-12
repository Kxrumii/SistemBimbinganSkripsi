# Panduan Deployment & Operasional Kontainer — Sistem Bimbingan Skripsi (Kelompok A4)

> **Status:** Fondasi containerization (`client/Dockerfile`, `server/Dockerfile`, `compose.yaml`, dan `compose.dev.yaml`) tersedia pada `SBS-04`. Domain `sbs.kxrumii.my.id` dengan HTTPS dan Cloudflare Tunnel berjalan publik sejak 13 Desember 2026: Basic Auth Nginx host dilepas dan diganti header `X-Robots-Tag: noindex, nofollow` agar tidak diindeks mesin pencari (rantai proxy §5.1, rilis manual §7). Backup dan restore (`SBS-15`) memakai `infra/backup_restore.py` (§9).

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
| `migrate` (profile `tools`, sekali jalan) | `server/Dockerfile` target `builder` (CLI Prisma, `NODE_ENV=production`) | `internal` | Tidak dibuka | — |

Service `migrate` tidak ikut `docker compose up -d` biasa. Service ini hanya berjalan lewat `docker compose --profile tools run --rm migrate` untuk migration, seed, dan pemeriksaan status migration (§3 dan §7).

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
6. `client/vite.config.ts` membaca root `.env` hanya saat `vite serve` (untuk `API_PORT` pada proxy dev server). Saat build, file itu sengaja tidak dibaca, karena `NODE_ENV=development` di dalamnya akan membuat bundle memakai React development.

### Akun demo (`SBS-13`)

Halaman login tidak menampilkan daftar akun. Akun seed (Admin Prodi dan persona anggota kelompok, CLR-016) beserta password-nya tercantum di `database/README.md` dan `docs/demo-e2e.md`; anggota login dengan mengetik email. Untuk menutup akun seed bila aplikasi dipakai dengan akun nyata, nonaktifkan akun tersebut atau isi `SEED_DEMO_PASSWORD` dengan nilai privat sebelum seed.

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
3. Buat tabel dan isi akun demo lewat service `migrate`. **Wajib pada pertama kali** dan setiap kali `main` membawa migration baru. Tanpa langkah ini, login gagal dengan `500` karena tabel belum ada. Seed aman dijalankan berulang:
   ```bash
   docker compose --profile tools run --rm migrate
   docker compose --profile tools run --rm migrate npm run db:seed --workspace=server
   docker compose --profile tools run --rm migrate npm run db:migrate:status --workspace=server
   ```
   `migrate` memakai `NODE_ENV=production`, sehingga seed menolak berjalan bila `SEED_DEMO_PASSWORD` di `.env` kosong.
4. Lihat log dan restart service:
   ```bash
   docker compose logs --tail=100
   docker compose logs -f api
   docker compose restart api
   ```
5. Hentikan stack tanpa menghapus volume data:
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

`--prompt-secrets` menanyakan kredensial Basic Auth staging (`user:password`, kosongkan karena situs sudah publik) dan password akun demo tanpa menampilkannya di layar. Alternatifnya, isi environment `SMOKE_BASIC_AUTH`, `SMOKE_PASSWORD`, `SMOKE_BASE_URL` (default `https://sbs.kxrumii.my.id`), dan `SMOKE_ACCOUNTS`.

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

Image `api` production sengaja tidak membawa CLI Prisma (`devDependency`), sehingga migration tidak dijalankan dari container `api`. Tahap `prod-deps` di `server/Dockerfile` memakai `npm ci --omit=dev --omit=optional`: `prisma` juga peer opsional `@prisma/client`, sehingga tanpa `--omit=optional` CLI-nya tetap ikut terpasang. Untuk itu `compose.yaml` menyediakan service sekali-jalan **`migrate`**:

- Dibangun dari `server/Dockerfile` dengan `target: builder` (dependency lengkap, CLI Prisma `7.10.1`, dan source `server/`).
- Memakai Compose profile `tools`, sehingga tidak ikut berjalan pada `docker compose up -d` biasa.
- Hanya terhubung ke jaringan `internal` dan tidak mempublikasikan port ke host.
- `DATABASE_URL` dibentuk dari `.env` dengan host `db:5432`, sama seperti service `api`. `SEED_DEMO_PASSWORD` diteruskan dari environment, sehingga secret tidak muncul di argumen command line maupun log.
- Perintah bawaan: `npm run db:migrate:deploy --workspace=server`. Perintah lain (seed, status) diberikan saat `run`.

Semua perintah dijalankan di direktori repository server. `<project>` adalah nama project Compose yang dipakai server. Image `migrate` dibangun lewat Compose pada langkah 2 (`--profile tools build migrate`), tanpa `docker build` manual.

1. **Backup dan titik rollback.** Backup database dan volume upload dengan skrip §9, ke folder di luar repository:
   ```bash
   python3 infra/backup_restore.py backup --project <project> --dest <folder-di-luar-repo>
   docker tag <project>-api:latest <project>-api:rollback-<sha-lama>
   docker tag <project>-web:latest <project>-web:rollback-<sha-lama>
   ```
   Lanjutkan hanya bila backup berakhir dengan `Backup selesai`. Catat nama folder `sbs-backup-<timestamp>` yang dihasilkan.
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
   docker compose -p <project> --profile tools run --rm migrate npm run db:migrate:status --workspace=server </dev/null
   ```
6. **Jalankan versi baru:** `docker compose -p <project> up -d --no-build`, lalu tunggu `docker compose -p <project> ps` menunjukkan ketiga service `healthy`.
7. **Verifikasi dan bersihkan:** jalankan smoke test §6. Setelah lulus, hapus image `migrate` (tahap `builder`, berukuran besar) dengan `docker image rm <project>-migrate`; image ini dibangun ulang dari cache pada rilis berikutnya. Jangan memakai `prune` pada server bersama.

**Rollback:** tag ulang image `rollback-<sha-lama>` menjadi `latest`, lalu `docker compose -p <project> up -d --no-build`. Bila migration sudah mengubah data, pulihkan dari backup langkah 1 mengikuti §9.4.

> Gunakan `</dev/null` pada `docker compose exec`/`run` di dalam skrip heredoc yang dikirim lewat SSH. Tanpa itu, perintah Docker ikut membaca stdin dan sisa skrip tidak pernah dijalankan.

> **Verifikasi CI:** job `Docker Compose Integration` menjalankan service `migrate` dua kali, memastikan jumlah baris `_prisma_migrations` sama dengan jumlah folder di `server/prisma/migrations`, `prisma migrate status` melaporkan *up to date*, seed idempoten (jumlah data sama setelah dua kali seed), dan seed menolak berjalan tanpa `SEED_DEMO_PASSWORD`. Job yang sama memastikan image `api` tidak memuat CLI Prisma.

### 7.1 Memuat data demo di staging (`SBS-13`)

Seed bersifat idempoten dan tidak menimpa baris yang sudah ada, sehingga data demo yang segar hanya bisa dimuat ke database kosong. Tanggal di seed relatif terhadap hari seed dijalankan; muat paling lama seminggu sebelum rekaman demo (`docs/demo-e2e.md`).

> **Peringatan:** prosedur ini menghapus seluruh data dan berkas revisi di project tersebut. Jalankan hanya dengan persetujuan Project Owner, dan hanya setelah backup langkah 1 berakhir dengan `Backup selesai`.

1. **Backup dan titik rollback** seperti §7 langkah 1.
2. **Rilis kode** seperti §7 langkah 2, 3, dan 5 bila ada versi baru.
3. **Kosongkan data.** Hentikan project tanpa `-v`, lalu hapus kedua volume project ini secara eksplisit. Periksa nama volume dengan `docker volume ls` sebelum menghapus.
   ```bash
   docker compose -p <project> down
   docker volume rm <project>_sbs_pgdata <project>_sbs_uploads
   docker compose -p <project> up -d --no-build --wait
   ```
4. **Migration dan seed.** `SEED_DEMO_PASSWORD` dibaca dari `.env` server, sehingga tidak muncul di command line.
   ```bash
   docker compose -p <project> --profile tools run --rm migrate </dev/null
   docker compose -p <project> --profile tools run --rm migrate npm run db:seed --workspace=server </dev/null
   ```
5. **Data demo lewat API.** `infra/demo_data.py` mengunggah berkas revisi sintetis, menulis catatan revisi, dan menandai satu skripsi selesai. Langkah ini lewat API karena container `migrate` tidak memasang volume upload. Jalankan dari laptop; `--prompt-secrets` menanyakan Basic Auth staging dan password demo tanpa menampilkannya. Skrip aman dijalankan ulang: data yang sudah ada dilewati.
   ```bash
   python3 infra/demo_data.py --base-url https://<domain> --prompt-secrets
   ```
   Skrip memakai lima login per jalan. Batas login API adalah 20 per 15 menit per IP.
6. **Verifikasi:** smoke test §6, login akun anggota (`docs/demo-e2e.md`), dan setiap tahap tampil di menu Progres admin. Hapus image `migrate` seperti §7 langkah 7.

Bila gagal, pulihkan dari backup langkah 1 mengikuti §9.4. Job `Docker Compose Integration` di CI menjalankan seed dan `infra/demo_data.py` dua kali pada stack production untuk membuktikan langkah 4 dan 5 idempoten.


### 7.2 Mengelola akun admin (`SBS-13`, CLR-017)

Akun admin tidak bisa dibuat atau diubah lewat aplikasi. Pengelola server memakai perintah `admin:upsert` di service `migrate`, yang terhubung ke database project lewat jaringan `internal`. Password dibaca dari stdin dan tidak pernah dicetak.

- **Buat akun admin baru, atau reset password admin yang ada.** Reset password mencabut semua sesi akun itu. `--name` wajib untuk akun baru dan opsional untuk akun yang ada.
  ```bash
  read -rs ADMIN_PW && printf '%s\n' "$ADMIN_PW" | docker compose -p <project> --profile tools run --rm -T migrate \
    npm run admin:upsert --workspace=server -- --email <email> --name "<nama>"
  unset ADMIN_PW
  ```
- **Nonaktifkan atau aktifkan kembali akun admin**, tanpa password:
  ```bash
  docker compose -p <project> --profile tools run --rm -T migrate \
    npm run admin:upsert --workspace=server -- --email <email> --deactivate </dev/null
  ```
  Ganti `--deactivate` dengan `--activate` untuk mengaktifkan kembali.

Perintah menolak email yang sudah dipakai akun mahasiswa atau dosen, password kurang dari 8 karakter, dan penonaktifan admin aktif terakhir. Hapus image `migrate` setelahnya seperti §7 langkah 7.

---

## 8. Troubleshooting Singkat

- **Backend lokal gagal terhubung ke database:** Pastikan `npm run dev:db:up` sudah dijalankan dan `DATABASE_URL` pada `.env` menggunakan host `127.0.0.1:5432` dengan password hex URL-safe yang identik dengan `POSTGRES_PASSWORD`.
- **Error validasi environment saat startup `api`:** Periksa `docker compose logs api`. Pastikan `DATABASE_URL` menggunakan skema `postgres://`/`postgresql://`, `API_HOST` berupa IP/hostname valid tanpa skema URL, dan `CLIENT_ORIGIN` berupa URL `http(s)` tanpa wildcard `*`.
- **Semua pengguna mendapat `429 TOO_MANY_REQUESTS` saat login di server:** `TRUST_PROXY` kemungkinan masih `1`, sehingga semua pengunjung terbaca sebagai satu IP. Set `TRUST_PROXY=loopback,uniquelocal` di `.env` server, lalu jalankan ulang `api` (`docker compose up -d api`).
- **Port `5432` atau `8080` sudah dipakai di host:** Pastikan instance database atau service lain di host tidak memakai port tersebut; untuk `web`, ubah `WEB_PORT` di `.env` (misalnya `8081`).

---

## 9. Backup dan Restore (`SBS-15`)

Skrip [`infra/backup_restore.py`](../infra/backup_restore.py) hanya memakai Python standard library dan `docker compose`. Skrip tidak memuat host, path, atau port yang di-hardcode. Password maupun `DATABASE_URL` tidak dibaca atau dicetak, karena kredensial dibaca container `db` dari environment-nya sendiri. Skrip juga tidak pernah memakai `down`, `-v`, atau `prune`.

> **Backup berisi data pribadi.** Dump memuat data akun (termasuk hash password), sesi login, dan seluruh catatan bimbingan. Arsip upload memuat berkas skripsi mahasiswa. Simpan hanya di server atau media milik tim, di luar repository, dan jangan dikirim lewat chat, issue, atau email. Simpan paling banyak tiga backup terakhir, lalu hapus yang lebih lama.

### 9.1 Backup

Stack harus berjalan (service `db` dan `api`). Jalankan dari root repository. Folder tujuan wajib di luar repository; skrip menolak folder di dalamnya.

```bash
python3 infra/backup_restore.py backup --project <project> --dest <folder-di-luar-repo>
```

Alternatif lewat variabel: `SBS_COMPOSE_PROJECT` dan `SBS_BACKUP_DIR`. Hasilnya satu folder `sbs-backup-<timestamp>` (folder `700`, berkas `600`, efektif di Linux/server):

| Berkas | Isi |
|---|---|
| `database.dump` | `pg_dump -Fc` dari service `db` |
| `uploads.tar` | arsip isi `/app/storage/revisions` dari service `api` |
| `rowcounts.txt` | jumlah baris tiap tabel saat backup (bahan verifikasi restore) |
| `SHA256SUMS` | checksum ketiga berkas di atas, bisa dicek dengan `sha256sum -c SHA256SUMS` |

**Konsistensi.** Database di-dump lebih dulu, baru volume upload diarsipkan. Aplikasi menulis berkas revisi sebelum baris `Revision` di-commit, sehingga setiap revisi di dump pasti punya berkasnya di arsip. Jumlah baris dihitung sebelum dump dan sesudah arsip. Bila berbeda, artinya ada penulisan selama backup: folder dihapus dan skrip gagal dengan pesan `data berubah selama backup`. Jalankan ulang saat tidak ada aktivitas, misalnya di luar jam bimbingan.

Bila backup gagal di tengah jalan, folder yang setengah jadi dihapus otomatis. Pola `*.dump`, `*.tar`, dan `sbs-backup-*/` ada di `.gitignore` sebagai pengaman tambahan.

### 9.2 Uji restore di project terpisah

Restore diuji pada project Compose baru dengan volume baru, tidak pernah ke project server maupun database development. Pakai port yang tidak dipakai project lain.

```bash
WEB_PORT=18081 CLIENT_ORIGIN=http://127.0.0.1:18081 \
  python3 infra/backup_restore.py restore --project <project-uji> --from <folder-backup>
```

Skrip memeriksa checksum, membangun image `api`, dan menyalakan `db` project uji. Bila target sudah berisi tabel atau berkas upload, restore ditolak. Database dipulihkan dengan `pg_restore --single-transaction`, sehingga restore yang gagal dibatalkan seluruhnya. Setelah itu berkas upload dipulihkan, dan jumlah baris tiap tabel dibandingkan dengan `rowcounts.txt`.

`--force-nonempty` mengizinkan restore ke target berisi (`pg_restore --clean --if-exists`). Flag ini **hanya untuk project uji**: berkas upload lama yang tidak ada di backup tidak dihapus dan tetap tertinggal di volume. Untuk pemulihan sungguhan, selalu pakai project baru (§9.4).

**Verifikasi hasil restore.** Status migration diperiksa lewat service `migrate` project uji (§7), yang terhubung ke `db` project uji:

```bash
docker compose -p <project-uji> --profile tools run --rm migrate npm run db:migrate:status --workspace=server   # harus "Database schema is up to date!"
WEB_PORT=18081 CLIENT_ORIGIN=http://127.0.0.1:18081 docker compose -p <project-uji> up -d --wait
python3 infra/smoke_test.py --base-url http://127.0.0.1:18081 --prompt-secrets   # login tiga role harus PASS
```

Unduh salah satu revisi lama sebagai dosen pembimbing, lalu pastikan isinya sama dengan sebelum backup.

**Membersihkan project uji.** `down` tanpa `-v` hanya menghapus container dan network project uji. Volume tidak bisa dihapus selama container yang sudah di-`stop` masih ada, jadi `stop` saja tidak cukup:

```bash
docker compose -p <project-uji> down
docker volume rm <project-uji>_sbs_pgdata <project-uji>_sbs_uploads
docker image rm <project-uji>-api <project-uji>-web <project-uji>-migrate
```

Periksa ulang nama project sebelum menjalankannya, dan jangan memakai `down -v` atau `prune`.

### 9.3 Pemeriksaan log operasional

- Log container: `docker compose -p <project> logs --tail=100`, atau `logs -f api` untuk mengikuti log API.
- Status service: `docker compose -p <project> ps`, ketiga service harus `healthy`.
- Eksekusi di server dilakukan Project Owner.

### 9.4 Pemulihan produksi

Dipakai bila data production rusak atau rilis harus dibatalkan setelah migration mengubah data. Project lama tidak ditimpa, sehingga selalu ada jalan kembali.

1. **Backup kondisi sekarang** (§9.1), walaupun datanya dianggap rusak, sebagai bahan analisis.
2. **Restore ke project baru**, misalnya `<project>-restore-<tanggal>`, di port lain (§9.2), dari folder backup yang dipilih.
3. **Verifikasi project baru:** status migration *up to date* (perintah §9.2), smoke test PASS di port tersebut, dan sampel data serta unduhan revisi sesuai.
4. **Hentikan project lama:** `docker compose -p <project> stop`. Jangan `down`: container dan volumenya disimpan untuk kembali.
5. **Jalankan project baru di port production:** `docker compose -p <project>-restore-<tanggal> down`, lalu `WEB_PORT=<port-production> CLIENT_ORIGIN=<origin-production> docker compose -p <project>-restore-<tanggal> up -d --wait`. Nginx host tetap mengarah ke port yang sama. Jalankan smoke test domain (§6).
6. **Simpan project dan volume lama** sampai aplikasi berjalan normal beberapa hari. Setelah itu hapus volumenya secara eksplisit seperti di §9.2.
7. **Bila gagal**, hentikan project baru, lalu `docker compose -p <project> start` untuk kembali ke project lama.

Setelah pemulihan, nama project production berubah. Catat nama project baru di catatan operasional server dan pakai di perintah berikutnya.
