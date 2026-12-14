# Panduan & Log Pengujian — Sistem Bimbingan Skripsi (Kelompok A4)

Dokumen ini mendefinisikan skenario verifikasi fondasi aplikasi dan containerization (`SBS-04`), fondasi database (`SBS-19`), autentikasi dan RBAC (`SBS-05`), audit keamanan (`SBS-13`), serta mencatat hasil eksekusi aktual. Daftar skenario wajib beserta statusnya ada di [`test-matrix.md`](test-matrix.md).

---

## 1. Perintah Verifikasi Aplikasi

Jalankan seluruh pemeriksaan dari root repository setelah `npm ci`:

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

### Cakupan Frontend (`client/`) & Backend (`server/`)
- `typecheck` & `lint`: Validasi TypeScript strict serta ESLint (`react-hooks`, `react-refresh`, dan aturan unused vars) tanpa error/warning.
- `build`: Menghasilkan `client/dist/` (Vite + Tailwind CSS v4) dan `server/dist/` (`tsc -p tsconfig.build.json`).
- `npm test` (`server/src/__tests__/*.test.ts`, 5 file unit tanpa database, 72 test): `health.test.ts`, `appError.test.ts`, `auth.unit.test.ts`, `query.unit.test.ts`, dan `submission.state.test.ts`. Rinciannya:
  - Validasi `loadEnv` (`NODE_ENV`, `API_HOST` default `127.0.0.1` dan override `0.0.0.0`, penolakan `API_HOST` tidak valid, `DATABASE_URL` wajib, `API_PORT`, serta penolakan `CLIENT_ORIGIN` wildcard `*`).
  - `GET /api/v1/health` mengembalikan `200`, struktur JSON standar API Contract, dan bebas credential/path.
  - Rute tidak dikenal mengembalikan `404` (`NOT_FOUND`) dan kesalahan body dari klien (JSON rusak, body melebihi 1 MB, `Content-Encoding` tidak didukung) mengembalikan `400 VALIDATION_ERROR` dengan `details` field `body` tanpa dicatat sebagai error server.
  - Kode error (`server/src/__tests__/appError.test.ts`): `ERROR_CODE_STATUS` di `utils/appError.ts` sama persis dengan tabel "Kode error" di [`api-contract.md`](design/api-contract.md) §1. `AppError` hanya menerima kode dari tabel itu dengan status yang cocok, sehingga kode di luar kontrak (mis. `SUBMISSION_NOT_FOUND`) atau pasangan yang salah (mis. `403` + `NOT_FOUND`) gagal di `typecheck`. Bila kontrak menambah kode, perbarui tabel dan `ERROR_CODE_STATUS` bersamaan.
  - Safeguard logging (`createErrorHandler`, `redactSensitiveMessage`): respons `500` generik; log production tidak mencetak `err.message` mentah maupun secret/URL database; log development meredaksi connection string, token, dan password.
  - Query daftar (`query.unit.test.ts`, `parseListQuery`): default dan batas `page`/`pageSize`, `q` dipangkas dan maksimal 100 karakter, parameter di luar allowlist dan `sort` tak dikenal ditolak `400`, serta validasi filter enum dan tanggal.
  - State machine pengajuan judul (`submission.state.test.ts`, CLR-005 dan CLR-012): status aktif, transisi yang diizinkan, keputusan langsung dari `SUBMITTED` ditolak, dan status terminal.
  - `auth.unit.test.ts` dijelaskan di bagian Autentikasi & RBAC di bawah.

### Pengujian Integritas Database (`SBS-19`)

Membutuhkan PostgreSQL yang berjalan (`npm run dev:db:up`) dan migration yang sudah diterapkan. Langkah lengkapnya ada di [`database/README.md`](../database/README.md#menjalankan-database-lokal).

```bash
npm run db:migrate:deploy --workspace=server
npm run db:seed --workspace=server
npm run test:db --workspace=server
```

`test:db` menjalankan `server/src/__tests__/database/*.test.ts` terhadap PostgreSQL nyata, bukan mock:

| File | Yang diuji |
|---|---|
| `schema-erd.test.ts` | 11 tabel, urutan kolom, dan nilai enum sama persis dengan ERD v1.1 (baseline v1.0 + `DCR-001`). Partial unique index, 6 CHECK constraint, dan 22 foreign key `ON DELETE RESTRICT` tersedia |
| `title-submission.test.ts` | Satu pengajuan aktif per mahasiswa (termasuk dua request bersamaan), pengajuan ulang setelah ditolak/ditarik, satu Thesis per pengajuan |
| `supervisor-assignment.test.ts` | Satu pembimbing aktif per Thesis (termasuk dua request bersamaan), pergantian pembimbing menyimpan riwayat |
| `revision-and-notes.test.ts` | Nomor versi revisi dan nama file unik, batas ukuran 1 sampai 10.485.760 byte, catatan koreksi tidak mengubah catatan lama, allowlist `eventType` dan `sourceEvent` |
| `integrity.test.ts` | Email, `identityNumber`, dan `tokenId` unik, riwayat tidak ikut terhapus (`RESTRICT`), seed idempoten dan hanya berisi data sintetis |
| `auth.test.ts` (`SBS-05`) | Login sukses/gagal (password salah, email tak terdaftar, akun `INACTIVE`), flag cookie development vs production, `/auth/me`, `/auth/csrf`, logout dengan/tanpa CSRF dan Origin sah, replay token setelah logout, sesi kedaluwarsa, akun dinonaktifkan saat sesi aktif, serta kode error sesuai kontrak (`UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `CSRF_INVALID`, `VALIDATION_ERROR` + `details`) |
| `rbac-scope.test.ts` (`SBS-05`) | Role check (`401`/`403`/`200`), ownership mahasiswa, akses dosen hanya untuk assignment aktif (mantan pembimbing ditolak), dan simulasi IDOR lintas mahasiswa/dosen yang dibalas `404` |
| `monitoring.test.ts` (`SBS-11`) | Scope daftar `GET /theses` per role, allowlist filter/pagination/sort, `GET /theses/:id` + `/stage-history`, `POST /complete` (CLR-001), penolakan query param di `/dashboard/summary`, kode `CSRF_INVALID`, penyembunyian `sourceSubmission.decisions` untuk DOSEN (UC-12), filter `supervisorId` hanya pembimbing aktif, batas daftar turunan + `counts` di detail, `activeStudents` tanpa skripsi selesai, serta `POST /complete` bersamaan (tepat satu sukses) |
| `title-submission.api.test.ts` (`SBS-07`) | Alur `/title-submissions` lewat HTTP: buat, ubah, kirim, tarik, ajukan ulang, mulai tinjau, tolak, dan setujui. Dua pembuatan bersamaan (satu `409 ACTIVE_SUBMISSION_EXISTS`), dua persetujuan bersamaan (satu Thesis), rollback saat pembuatan Thesis gagal, keputusan dari `SUBMITTED` ditolak (CLR-012), DCR-001 (`ACTIVE`/`COMPLETED` ditolak, `CANCELLED` boleh), RBAC-05/06, IDOR → `404`, CSRF, ID bukan UUID → `400`, serta kontrak daftar (`meta`, allowlist query, `from`/`to`) |
| `users.api.test.ts` (`SBS-06`) | `/users` lewat HTTP: buat, ubah, daftar, dan detail akun tanpa `passwordHash`, email ganda beda huruf besar/kecil (`409`), ganti password mencabut sesi lama, CLR-007 (role akun dengan data akademik dan role admin sendiri), CLR-013 (dosen pembimbing aktif dan mahasiswa dengan skripsi `ACTIVE` ditolak; skripsi selesai atau dihentikan tidak menghalangi; pengajuan mahasiswa nonaktif tidak dapat disetujui), penonaktifan mencabut sesi, RBAC, CSRF, serta allowlist query |
| `supervisor-assignment.api.test.ts` (`SBS-06`) | Penetapan dan penggantian pembimbing lewat HTTP: tahap maju ke `SUPERVISOR_ASSIGNED`, penggantian wajib `endReason`, assignment lama ditutup dan mantan pembimbing `404`, riwayat lengkap hanya untuk ADMIN, dua penetapan bersamaan (dosen sama dan dosen berbeda) menyisakan tepat satu assignment aktif, skripsi final ditolak, RBAC, CSRF, dan `assignedById` dari sesi |

### Autentikasi & RBAC (`SBS-05`)

`test:db` untuk auth memanggil `loadEnv()`, jadi `JWT_SECRET` (minimal 32 karakter) harus tersedia di `.env` atau environment proses. Unit test `auth.unit.test.ts` (tanpa database) mencakup `requireRole`, `originCheck`, `csrfProtect`, round-trip JWT, token CSRF per sesi, opsi cookie per environment, `thesisScope`, kode error kontrak, dan `details` pada `VALIDATION_ERROR`. `health.test.ts` menambah validasi `JWT_SECRET` dan `SESSION_TTL_MS`.

Uji manual UI: jalankan `npm run dev`, buka alamat yang **sama persis** dengan `CLIENT_ORIGIN`, login dengan akun seed (password di [`database/README.md`](../database/README.md#akun-demo)), refresh halaman (sesi pulih lewat `/auth/me`), lalu logout dan pastikan kembali ke halaman login. Di DevTools, cookie `sbs_session` harus berflag `HttpOnly` dan `SameSite=Lax`, dan tidak terbaca lewat `document.cookie`.

### Pemindaian Secret & Kebersihan Repository (`SBS-13`)

CI menjalankan keduanya di job `Security Scan`. Untuk menjalankan secara lokal dari root repository:

```bash
# Secret di seluruh riwayat Git (butuh Docker)
docker run --rm -v "$PWD:/repo:ro" ghcr.io/gitleaks/gitleaks:v8.30.1 \
  git /repo --config /repo/.gitleaks.toml --redact --no-banner

# File .env, email non-sintetis, dan identitas host. Denylist disimpan di luar repository.
python3 .github/scripts/scan_repository_hygiene.py --history --denylist-file <path-denylist-privat>
```

Jangan menjalankan `gitleaks dir` pada working tree lalu membagikan hasilnya: mode itu ikut membaca `.env` lokal (yang memang berisi secret dan diabaikan Git).

---

## 2. Skenario Pengujian Development Lokal (Mode A)

1. **Database Development (`compose.dev.yaml`):**
   - Validasi config gabungan dengan project terisolasi:
     `docker compose -p sbs04-dev-final -f compose.yaml -f compose.dev.yaml config --quiet`
   - Jalankan `up -d db`; verifikasi `db` berstatus `healthy`, port hanya terikat ke `127.0.0.1:5432->5432/tcp` (bukan `0.0.0.0`), dan PostgreSQL merespons koneksi dari host `127.0.0.1:5432`.
2. **API Bind Address Lokal & Vite Proxy:**
   - Jalankan `npm run dev` dengan `API_HOST=127.0.0.1`.
   - Verifikasi socket listener Express hanya pada `127.0.0.1:3000` (bukan `0.0.0.0:3000`).
   - Verifikasi frontend `http://127.0.0.1:5173/` (`200`) dan Vite proxy `http://127.0.0.1:5173/api/v1/health` (`200` JSON `status: "ok"`).
   - Hentikan DB uji dengan `stop db` tanpa menghapus volume.

---

## 3. Skenario Pengujian Full Stack Compose, Keamanan & Persistensi (Mode B)

Gunakan project terisolasi (`-p sbs04-final`) dan file env sementara di luar Git:

```bash
docker compose --env-file /tmp/sbs04-final.env -p sbs04-final config --quiet
docker compose --env-file /tmp/sbs04-final.env -p sbs04-final build
docker compose --env-file /tmp/sbs04-final.env -p sbs04-final up -d
docker compose --env-file /tmp/sbs04-final.env -p sbs04-final ps
```

Daftar pemeriksaan yang wajib lulus:
1. **Healthcheck:** `db`, `api`, dan `web` ketiganya berstatus `running (healthy)`.
2. **Endpoint & Proxy:** `/healthz` (`200 ok`), `/` (HTML starter), `/api/v1/health` (`200` JSON sesuai API Contract), `/api/v1/unknown` (`404 NOT_FOUND`).
3. **Port Exposure & Network Isolation:** `db` dan `api` memiliki `host_published=[]`; `web` hanya mempublikasikan `127.0.0.1:${WEB_PORT}->8080/tcp`; jaringan `internal` memiliki `Internal=true`; `api` memakai hostname `db:5432`.
4. **Nginx Upload Request Limit:** `docker compose ... exec -T web nginx -t` lulus, dan `nginx -T` menampilkan `client_max_body_size 12m;` pada scope `location /api/`. *(Limit bisnis 10 MiB tetap ditegakkan backend pada `SBS-09`; uji upload berkas sebenarnya bukan bagian `SBS-04`.)*
5. **Non-root Runtime:** `api` berjalan sebagai `uid=1000(node)` dan `web` berjalan sebagai `uid=101(nginx)`.
6. **Secrets & Image Hygiene:** `.env` tidak ada di image container (`/app/.env` absen), `docker compose logs` bebas credential, dan repo bebas penyebutan host privat serta bebas `localStorage`/`sessionStorage`.
7. **Volume Persistence & Privasi Upload:** Tabel penanda sintetis pada `sbs_pgdata` dan file penanda pada `/app/storage/revisions` (`sbs_uploads`) bertahan setelah `restart db api` maupun `up -d --force-recreate`, tidak dapat diunduh melalui URL `web`, lalu dibersihkan sebelum `docker compose down` (tanpa `-v`).

---

## 4. Pemisahan Pengujian Lokal, Automated CI Checks, dan Pengujian Paket

Agar cakupan verifikasi antar tahap tidak tumpang tindih dan hasil pemeriksaan tidak diklaim secara keliru, proyek membagi lapisan pengujian sebagai berikut:

1. **Pengujian lokal (Developer):** Dijalankan sebelum push (`npm run typecheck`, `npm run lint`, `npm run build`, `npm test`, serta smoke test lokal Mode A `compose.dev.yaml` atau Mode B `compose.yaml`).
2. **`Quality Gate` (CI):** Memasang dependency dengan `npm ci`, menjalankan self-test script CI (`.github/scripts/test_*.py`) dan self-test smoke test deployment (`infra/test_smoke_test.py`), menjalankan verifikasi runtime terisolasi root `.env` Prisma `7.10.1` (`.github/scripts/verify_prisma_root_env.py` di direktori sementara tanpa menambah dependency proyek), serta menjalankan `typecheck`, `lint`, `build`, dan unit tests (`npm test`) pada Node.js `22.x`.
3. **`Database Integration` (CI):** Memisahkan empat komponen yang berbeda:
   - *CI validator self-tests (`test_validate_db_contract.py`):* Menguji helper `.github/scripts/validate_db_contract.py` (anti-bypass schema/migration, isi SQL, `migration_lock.toml`, kontrak script, parser AST `server/prisma7.config.ts` dengan root `.env` & `override: false`, serta parser TAP); **bukan** pengganti test database aplikasi.
   - *PostgreSQL smoke test Mode A:* Menyalakan service `db` (`127.0.0.1:5432`) dan memverifikasi `pg_isready` serta `SELECT 1` dari host runner.
   - *Prisma validation, migration, dan seed (`SBS-19`):* Memvalidasi pin exact versi **Prisma ORM `7.10.1`** (`prisma` dan `@prisma/client`), `package-lock.json`, canonical config `server/prisma7.config.ts`, serta menjalankan `db:validate`, `db:migrate:deploy` (`--schema=prisma/schema.prisma`), dan `db:seed` (`tsx prisma/seed.ts`) setelah `server/prisma/schema.prisma` tersedia.
   - *Database integration & integrity tests (`SBS-19`):* Menjalankan `test:db` pada `server/src/__tests__/database/*.test.ts` (format TAP) terhadap PostgreSQL CI yang aktif dan memverifikasi minimal satu test benar-benar lulus. Validator memastikan keberadaan file test, deklarasi `test()`/`it()`, direct local executable tanpa `npx`/`npm exec` dengan exact executable & env allowlist pada `test:db`, canonical config `server/prisma7.config.ts` tanpa config alias maupun `package.json#prisma`, canonical schema path `--schema=prisma/schema.prisma`, serta ringkasan TAP, namun tidak membuktikan secara statis bahwa seluruh test mengkueri database nyata; reviewer `SBS-19` tetap wajib memastikan pengujian memakai koneksi PostgreSQL/Prisma sungguhan dan bukan mock-only suite. Pada baseline saat ini sebelum `SBS-19`, Step Summary `Database Integration` melaporkan `PostgreSQL infrastructure` dan `CI validator self-tests` sebagai **`PASS`**, sedangkan `SBS-19 schema/script/migration contract` serta `Prisma application integration` dilaporkan **`N/A`** dan belum dijalankan (kecuali bila artefak parsial `SBS-19` ditemukan tanpa schema lengkap, yang langsung menggagalkan job).
4. **`Docker Compose Integration` (CI):** Validasi `compose.yaml` dan `compose.dev.yaml`, build image, healthcheck `db`/`api`/`web`, smoke test `/`, `/healthz`, `/api/v1/health`, `pg_isready` & `SELECT 1`, serta verifikasi isolasi port, jaringan `Internal=true`, dan mount volume.
5. **Pengujian fitur bisnis dan deployment (`SBS-05`–`SBS-15`):** Pengujian autentikasi, alur bimbingan skripsi, upload revisi, serta validasi domain dan deployment online dikerjakan bertahap pada Issue masing-masing.

---

## 5. Log Hasil Pengujian

### Pembaruan dependency transitif dari `npm audit` (`SBS-18`, 14 Desember 2026, lokal)

`npm audit fix` tanpa `--force`, hanya mengubah `package-lock.json`. Tidak ada perubahan `package.json` dan tidak ada dependency baru.

| | Hasil |
|---|---|
| Sebelum | 5 temuan: 1 *critical* (`cross-spawn` 7.0.6, injeksi perintah khusus Windows, lewat ESLint dan CLI Prisma), 3 *high* (`effect`, `@prisma/config`, `prisma`), 1 *low* (`minimatch` 11.0.9, dev) |
| Perubahan lockfile | `cross-spawn` 7.0.6 → 7.1.2, `minimatch` 11.0.9 → 11.0.13. Penanda `@types/react-dom` berubah dari `dev` menjadi `devOptional` (normalisasi npm, tetap dibuang `--omit=dev --omit=optional`) |
| Sesudah | 3 temuan *high*, semuanya rantai yang sama: `prisma` → `@prisma/config` → `effect` (ReDoS pada `Schema.TemplateLiteral`) |
| Cek lokal | `npm ci`, `typecheck`, `lint`, `build` OK; `npm test` 242/242 |

Sisa 3 temuan diterima sebagai risiko, dengan alasan berikut:

- `prisma` dan turunannya hanya ada di image `migrate` (CLI untuk migration dan seed). Image `api` dibangun dengan `--omit=dev --omit=optional`, dan asersi CI membuktikan CLI Prisma tidak ada di dalamnya.
- `effect` hanya memproses berkas konfigurasi Prisma milik repo sendiri, bukan input pengguna.
- Satu-satunya perbaikan yang ditawarkan npm adalah turun ke `prisma@6.12.0`, perubahan *breaking* terhadap Prisma 7 yang dipakai schema, adapter, dan migration.

Rilis ke staging tidak diperlukan, karena paket yang berubah tidak masuk image `api` maupun `web`.

### Deploy manual `SBS-14`: `main` `dc3041b` ke server (13 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Rilis ini membawa perbaikan temuan gladi (PR #62), termasuk migration `DCR-002` (index unik `correctsNoteId`) dan `client/nginx.conf` baru (`Cache-Control: no-cache, no-transform` untuk HTML, header keamanan API dikirim sekali). Seed tidak dijalankan; data demo staging tetap.

| | `dc3041b` |
|---|---|
| Kondisi awal | `ca8c4b1`, repository bersih, `api`/`web`/`db` `healthy`. Pra-cek: 0 catatan yang dikoreksi lebih dari sekali, jadi index unik `DCR-002` aman diterapkan |
| 1. Backup dan titik rollback | Skrip `SBS-15`: 4× `OK`, `Backup selesai`; `sha256sum -c` valid, folder `700`. Tag image `rollback-ca8c4b1` untuk `api` dan `web` |
| 2. Update kode dan build | `merge --ff-only` ke `dc3041b`, build `api`, `web`, dan `migrate` OK |
| 3. Migration | `--profile tools run --rm migrate`: `20261213000000_dcr002_single_correction` diterapkan |
| 4. Seed | Tidak dijalankan |
| 5. Status migration | `db:migrate:status`: `Database schema is up to date!`; index `LecturerNote_correctsNoteId_key` ada |
| 6. Versi baru | `up -d --no-build --wait`: `api` dan `web` dibuat ulang, `db` tidak disentuh. Ketiga service `healthy`, tanpa container `migrate` tersisa. Image `api` tanpa CLI Prisma. Log tanpa secret |
| Beacon Cloudflare | HTML `/`, `/login`, `/app/dashboard` dengan User-Agent browser: 0 `cloudflareinsights`. Header HTML `Cache-Control: no-cache, no-transform`. Browser headless di `/login` dan `/app/xyz`: 0 request beacon; error console hanya `401` dari pengecekan sesi saat belum login (perilaku normal) |
| Header keamanan API | `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options` masing-masing terkirim sekali di `/api/v1/health` |
| 7. Smoke test domain tanpa kredensial | 11:42 UTC: 10 PASS, 0 FAIL, 3 SKIP (`akses-staging`: publik tanpa Basic Auth; login tiga role `SKIP` karena butuh password demo) |
| Smoke test domain dengan kredensial | 11:45 UTC oleh Project Owner (`--prompt-secrets`): 13 PASS, 0 FAIL, 0 SKIP. `tls` (TLSv1.3, Let's Encrypt, sisa 65 hari), `redirect-https` `301`, `akses-staging` publik tanpa Basic Auth (`200`), `healthz`, `spa`, `spa-deep-link`, `header-keamanan` lengkap, `api-health`, `api-tanpa-sesi` `401`, `login-tanpa-origin` `403 CSRF_INVALID`, serta login, `/me`, logout, dan replay `401` untuk admin, dosen, dan mahasiswa (cookie `httponly`, `samesite=lax`, `secure`) |
| Kebersihan | Image `migrate` dihapus dengan `docker image rm`, tanpa `prune`. Retensi §9: backup tertua dihapus, tersisa tiga folder backup skrip `SBS-15`. Tag rollback `616ddbf` dan `2c942ad` dihapus per tag; tersisa `rollback-2392a45` dan `rollback-ca8c4b1`. Disk 42% terpakai |

### Perbaikan temuan gladi (`SBS-13`, 13 Desember 2026, lokal)

Sembilan temuan dari gladi di domain (entri di bawah) diperbaiki dalam satu PR. Satu catatan dikoreksi paling banyak sekali, dicatat sebagai `DCR-002` (index unik baru, design v1.2).

| Temuan | Perbaikan | Bukti |
|---|---|---|
| 1. Koreksi ganda di Riwayat Catatan Dosen | Index unik `LecturerNote_correctsNoteId_key`, `409 NOTE_ALREADY_CORRECTED`, `latestCorrection` (ujung rantai, satu query rekursif). Riwayat menandai "Sudah dikoreksi" dengan cuplikan koreksi terbaru; tombol menjadi **Ralat Koreksi** dan membuka form untuk koreksi terbaru | `test:db`: koreksi kedua `409`, ralat atas koreksi `201`, `latestCorrection` lintas halaman, tiga request bersamaan → tepat satu `201`. Browser: koreksi → penanda → ralat → catatan asal dan koreksi B menunjuk ralat C; `POST` ganda dari browser `409` |
| 2. Teks basi di Pengajuan Judul | Teks bergantung tahap: pembimbing sudah ditetapkan → "ajukan jadwal bimbingan"; tahap Judul Disetujui → "admin prodi sedang menetapkan pembimbing" | Browser: Aulia (375 px), Aldi, dan mhs4 (tahap Judul Disetujui) |
| 3. Beacon Cloudflare diblokir CSP | Nginx container mengirim `Cache-Control: no-cache, no-transform` hanya untuk HTML. Menurut FAQ Cloudflare Web Analytics, beacon tidak disisipkan pada respons `no-transform` | Stack Compose lokal: `/` dan `/app/dashboard` membawa header itu, aset `/assets/*.js` dan `/api/*` tidak. Verifikasi beacon di domain setelah rilis |
| 4. Titik ganda setelah gelar | Kalimat tidak menambah titik bila nama sudah berakhiran titik | Browser: "…S.Kom., M.Kom. Ralat muncul…" |
| 5. Placeholder terpotong di 1280 px | `SearchInput` `md:w-80`; placeholder Jadwal dosen dan Kelola Pengguna dipersingkat | Browser: lebar teks placeholder 186/238 px dan 185/238 px |
| 6. Tampilan 375 px | Kolom label kartu `6rem` dan badge boleh membungkus; select aktivitas selebar baris; badge catatan pindah ke baris sendiri, nama penulis utuh, chip dua baris; kartu bimbingan menampilkan "Ditandai selesai oleh"; tab yang terpotong punya tombol geser | Browser: 0 badge melewati tepi kartu (Progres, Skripsi & Pembimbing), "Semua aktivitas" 104/257 px, tombol geser menggeser tab, tanpa scroll horizontal |
| 7. Teks format berkas dobel | Teks di area pilih berkas dihapus; deskripsi panel tetap menyebutnya | Browser: muncul tepat sekali |
| 8. Istilah dan huruf kapital | StatCard Title Case ("Total Skripsi", "Sesi Bimbingan", "Versi Revisi", "Catatan Dosen"); status `ACTIVE` memakai label resmi "Aktif" | Browser |
| 9. Header keamanan dobel di API | `proxy_hide_header` untuk CSP, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options` dari helmet | Stack Compose lokal: tiap header tepat satu di `/api/v1/health` dan HTML; asersi baru di CI |

Verifikasi:

| Pemeriksaan | Hasil |
|---|---|
| `npm test` (server) | 242/242 |
| `npm run test:db` (database sementara, migration baru diterapkan) | 310/310 |
| Typecheck, lint, build client | Bersih |
| Unit test `infra` dan `.github/scripts` | Lulus |
| Uji browser (Playwright, 1280 dan 375 px, database pratinjau sementara + `demo_data.py`) | 39/39 pemeriksaan: temuan 1–8, axe 0 pelanggaran di Catatan Dosen, tanpa `pageerror`/error console/5xx. Kegagalan pada putaran awal berasal dari skrip uji (toast ditahan kursor, catatan asal pindah halaman, sisa data putaran sebelumnya, penantian teks statis) dan diperbaiki di skrip; putaran akhir memakai data segar |
| Stack Compose production lokal (project uji terpisah) | Header sesuai temuan 3 dan 9; smoke test 11 PASS, 2 SKIP (HTTP lokal). Container, volume, dan image uji dihapus |

Database dev tidak disentuh; database `sbs_testdb_13` dan `sbs_demo_preview` dihapus setelah uji.

### Rilis `ca8c4b1`, akses publik, dan gladi demo end-to-end di domain (`SBS-13`, `SBS-14`, 12–13 Desember 2026)

Prosedur: [`deployment.md` §7 dan §7.1](deployment.md#71-memuat-data-demo-di-staging-sbs-13) untuk rilis dan data demo (OPS-11), lalu naskah [`demo-e2e.md`](demo-e2e.md) dijalankan langsung di `https://sbs.kxrumii.my.id` (SUITE-05).

| | Hasil |
|---|---|
| Rilis `main` `ca8c4b1` | Backup skrip `SBS-15` (`Backup selesai`, checksum valid, folder `700`). Tag `rollback-2392a45`. `merge --ff-only`, `build`, `--profile tools build migrate` |
| Data demo (OPS-11) | Volume database dan upload project dikosongkan eksplisit (`down` tanpa `-v`, `docker volume rm` dua volume). Migration: 2 migration diterapkan, status *up to date*. Seed: 21 akun (1 admin, 5 dosen, 15 mahasiswa), 11 skripsi, semua akun non-admin ber-NIM/NIP sesuai CLR-015. `infra/demo_data.py` dari laptop: 3 revisi, 1 catatan, 1 skripsi selesai. Smoke test dengan kredensial: 13 PASS. Image `api` tanpa CLI Prisma; password seed tidak muncul di log |
| Akses publik | Basic Auth Nginx host dilepas oleh Project Owner (backup konfigurasi disimpan di server, berkas kredensial dibiarkan untuk mengunci ulang bila perlu); ditambah `X-Robots-Tag: noindex, nofollow`. `curl -sI`: `200`, tanpa `WWW-Authenticate`. Smoke test tanpa kredensial: `akses-staging` "publik tanpa Basic Auth (200)", 10 PASS, login `SKIP` |
| Gladi (SUITE-05) | Enam agent browser memperagakan admin (Aldi), Fahri, Alden, Azkiya, Azmi, dan Aulia (375 px). Masing-masing login sekali dengan mengetik di form login, menjalankan langkah 1–15 berurutan, dan hasil satu akun dipakai akun berikutnya. Semua langkah PASS. Langkah 6 dan 9 sempat salah karena skrip agent (memilih dosen urutan pertama; tautan toast "Tulis catatan sesi" tidak diklik) dan dikoreksi lewat fitur **Ganti** pembimbing dan **Buat Koreksi** catatan, sehingga kedua alur itu ikut teruji. 78 rekaman log: tanpa `pageerror`, tanpa 5xx, tanpa `429`; 4xx hanya `auth/me` `401` sebelum login/sesudah keluar dan kartu Aulia `404` bagi Azmi (langkah 11) |
| CSRF-03 | 22 endpoint tulis (judul, review, penetapan pembimbing, pengguna, jadwal, catatan, revisi, selesai/hentikan skripsi, logout) × dua varian (cookie sesi sah tanpa token; `Origin` asing): semuanya `403 CSRF_INVALID`, sesi tetap aktif |
| RBAC-09 | Setiap response JSON selama gladi dipindai: 0 kunci `passwordHash`, `tokenId`, `storedFileName`, maupun path. 16 GET eksplisit (pengguna, skripsi, kartu, riwayat tahap/pembimbing, revisi, catatan, jadwal) bersih. Unduhan revisi: `Content-Disposition` tanpa path server; mahasiswa lain ditolak |
| SEC-06 | Payload `<img src=x onerror>` dan `<script>` di catatan dosen, ringkasan dan nama berkas revisi, serta topik dan lokasi jadwal: tampil sebagai teks di semua halaman pembaca, `window.__xss` tetap `undefined`, tanpa elemen `img[src=x]` maupun dialog, juga setelah reload. Unduhan berkas bernama payload: `attachment`, `application/pdf`, `nosniff` |
| Pemeriksaan menyeluruh | Semua menu keenam akun di 1280 px dan 375 px beserta dialog utamanya, tanpa mengubah data: tanpa scroll horizontal, enum/UUID mentah, `undefined`/`null`/`NaN`, maupun gambar rusak. Temuan tampilan dan teks dicatat sebagai tindak lanjut (lihat di bawah) |
| Setelah gladi | Data demo dimuat ulang (§7.1) dengan backup baru; `demo_data.py` membuat ulang 5 data; smoke test 13 PASS dengan `akses-staging` publik. Retensi §9: tersisa tiga backup. Image `migrate` dihapus, tanpa `prune` |

Temuan tindak lanjut (tidak menghalangi demo; semuanya sudah diperbaiki, lihat entri "Perbaikan temuan gladi" di atas):
- **Sedang:**
  - Riwayat Catatan Dosen tidak menandai catatan yang sudah dikoreksi, sehingga koreksi ganda masih mungkin.
  - Teks status di Pengajuan Judul mahasiswa tidak diperbarui setelah pembimbing ditetapkan.
  - Beacon Cloudflare Web Analytics yang disisipkan di edge diblokir CSP, sehingga error console muncul di setiap halaman.
- **Rendah:**
  - Titik ganda setelah gelar dosen di subjudul Catatan Dosen.
  - Placeholder pencarian terpotong di 1280 px.
  - Badge tahap menempel di tepi kartu, dan beberapa teks terpotong di 375 px.
  - Teks format berkas muncul dua kali di dialog unggah.
  - Istilah "Skripsi Aktif" dan "Berjalan" belum seragam.
  - Header `X-Content-Type-Options` terkirim dua kali.
- **Naskah demo:** langkah 6, 9, dan 14 diperjelas di `demo-e2e.md`.

### Verifikasi `SBS-13`: kesiapan demo (12 Desember 2026, lokal)

- **Perubahan:**
  - **Nomor identitas (CLR-015):** NIM mahasiswa wajib 10 digit berjenjang `0–3` (Pedoman Akademik bagian D), NIP dosen wajib 18 digit dengan tanggal lahir, TMT, dan jenis kelamin yang sah (Perka BKN 22/2007), admin tanpa nomor. Diperiksa saat akun dibuat dan saat role atau nomor diubah; spasi dibuang. Login dan `/auth/me` memuat `identityNumber`.
  - **Client:** form Tambah/Ubah Pengguna dengan label NIM/NIP per role dan validasi yang sama dengan server; panel **Profil Saya** *read-only* dari sidebar, topbar mobile, dan drawer; halaman "Halaman tidak ditemukan"; kartu bimbingan memuat "NIP." di bawah nama pembimbing; halaman login menampilkan petunjuk lupa password (CLR-011) tanpa daftar akun demo.
  - **Data demo (CLR-016):** seed ditulis ulang dengan tanggal relatif terhadap waktu seed (WIB), 21 akun termasuk enam persona anggota kelompok, dan skenario di setiap tahap. `infra/demo_data.py` mengisi revisi, catatan revisi, dan satu skripsi selesai lewat API. CI menjalankannya dua kali pada stack production.
  - **Dokumen:** `change-register.md` (CLR-015, CLR-016), `api-contract.md`, `use-case.md` UC-02, `traceability.md`, naskah [`demo-e2e.md`](demo-e2e.md), `deployment.md` §7.1, `database/README.md`, `test-matrix.md` (AUTH-11, F11-08–F11-13, OPS-10, OPS-11).
- **Temuan dan perbaikan selama uji:**
  - Setelah **Keluar**, login akun lain langsung dibuka di halaman terakhir akun sebelumnya (alamat asal tersimpan di state router). Kini alamat asal hanya dipakai bila sesi berakhir tanpa logout.
  - `infra/demo_data.py` gagal pada run kedua karena skripsi `mhs8` sudah `COMPLETED`. Kini skripsi aktif maupun selesai dikenali, dan langkah yang sudah ada dilewati.
  - Daftar akun demo di halaman login sesak di 375 px. Awalnya diganti tombol per role, lalu dihapus seluruhnya (lihat lanjutan di bawah).
- **Lingkungan:** Linux. Database development dan server tidak disentuh untuk uji data demo: seed diuji di database PostgreSQL sementara (`sbs_seedcheck`, `sbs_demo_ui`) dan stack Compose production di project khusus uji (`sbs-democheck`, port `18090`). Semua dihapus setelah uji.

| Pemeriksaan | Hasil |
|---|---|
| Typecheck, lint, build (client dan server) | Lulus |
| Unit test (`npm test`) | 237/237, termasuk validator CLR-015, salinan aturan client identik dengan server, dan isi seed |
| `npm run test:db` | 297/297 |
| Seed di database kosong, dijalankan dua kali | Jumlah baris sama; `integrity.test.ts` 12/12 |
| Stack Compose production: migrate, seed dua kali, `demo_data.py` dua kali | Run 1 `DIBUAT` 5, run 2 `LEWATI` 5; 3 revisi; tahap `TITLE_APPROVED` 1, `SUPERVISOR_ASSIGNED` 2, `GUIDANCE_IN_PROGRESS` 3, `REVISION_IN_PROGRESS` 2, `COMPLETED` 1, `CANCELLED` 1; PDF valid (1 halaman) |
| Smoke test pada stack tersebut | 11 PASS, 0 FAIL, 2 SKIP (HTTP lokal) |
| Unit test `infra` dan `.github/scripts` | 32/32 dan 51/51 |
| Browser Playwright, 1280 px dan 375 px | 40/40 |
| Batas akses: Azmi membuka kartu dan revisi skripsi Aulia | `404` "Skripsi tidak ditemukan" / "Data skripsi tidak ditemukan" |

Pemeriksaan browser mencakup: login lewat tombol akun persona; form Tambah Pengguna menolak NIM 8 digit dan NIP dengan bulan TMT `13` di bawah field sebelum request dikirim, lalu menerima nomor yang benar; field nomor tersembunyi untuk Admin; panel profil dari sidebar, topbar mobile, dan drawer, ditutup dengan Esc dan tombol, serta tombol Keluar; dashboard akun persona; sesi terkonfirmasi Azmi yang sudah lewat dapat ditandai selesai oleh Alden; riwayat revisi Aulia; kartu bimbingan memuat NIM dan NIP; URL tidak dikenal menampilkan halaman tidak ditemukan; dan setelah Keluar, akun berikutnya masuk ke dashboard sendiri.

#### Lanjutan: siklus hidup akun, akun admin, dan gladi enam akun (12 Desember 2026, lokal)

- **Perubahan:**
  - **CLR-017:** `POST /users` hanya menerima role Mahasiswa dan Dosen. Perubahan role yang melibatkan Admin serta `PATCH`/`DELETE`/aktivasi admin lain ditolak `409`. Endpoint baru `POST /users/:id/activate` mengaktifkan kembali akun nonaktif. Akun admin dikelola lewat perintah `admin:upsert` di service `migrate` (`deployment.md` §7.2). Tidak ada hapus permanen maupun hapus otomatis; alasannya (praktik sistem identitas, UU 27/2022 Pasal 43, JRA kampus) tercatat di CLR-017 dan ADR-022.
  - **Client:** form Kelola Pengguna hanya menawarkan Mahasiswa dan Dosen, baris admin lain menampilkan "Dikelola sistem", akun nonaktif mendapat tombol **Aktifkan** dengan konfirmasi. Daftar akun demo dan flag `VITE_SHOW_DEMO_ACCOUNTS` dihapus dari halaman login dan `client/Dockerfile`. Branding memakai nama lengkap "Sistem Bimbingan Skripsi" tanpa singkatan maupun kode kelas (sidebar dan drawer dua baris, login satu baris).
  - **Jadwal Bimbingan dosen:** filter "Semua mahasiswa" atau satu mahasiswa bimbingan di kanan judul halaman. Berlaku untuk tab "Perlu tanggapan" dan "Semua jadwal", tersimpan di URL `?thesis=`. Memakai endpoint `/theses/:id/schedules` yang sudah ada, tanpa perubahan API.
  - **Seed:** persona Aldi menjadi mahasiswa bimbingan Fahri (Bimbingan Berjalan, tanpa permintaan jadwal `PENDING`); `mhs7` pindah ke Alden dan `mhs8` ke Fahri. Demo end-to-end cukup dengan enam akun tanpa berganti akun. Seed kini 21 akun dan 11 skripsi.
  - **Hygiene scan:** TLD `.test` (dicadangkan RFC 6761) kini diakui sebagai domain email sintetis secara utuh, bukan hanya `example.test`. Pemicunya: unit test `admin:upsert` sempat memakai `a@x.test`, dan scan `--history` tetap akan menandai commit itu walaupun sudah diperbaiki. Batas akhiran domain tetap diuji (`notexample.com` ditolak).
  - **CI:** job `Docker Compose Integration` menjalankan `admin:upsert` di image `migrate` production (buat, nonaktifkan, tolak menonaktifkan admin terakhir) dan memastikan password tidak muncul di log.
- **Temuan dan perbaikan dari audit tampilan:**
  - Skripsi selesai menampilkan dua badge "Selesai" (tahap dan status). Kini `ThesisStageBadges` hanya menambah badge status bila berbeda dari tahap.
  - Dashboard mahasiswa menyebut permintaan jadwal yang masih menunggu sebagai "Bimbingan berikutnya". Kini hanya jadwal terkonfirmasi yang disebut demikian; permintaan menunggu tampil sebagai "Menunggu konfirmasi pembimbing" dengan tautan ke Jadwal.
- **Lingkungan:** Linux, database PostgreSQL sementara (`sbs_demo_preview` untuk pratinjau dan gladi, `sbs_testdb_13` untuk `test:db`), dihapus setelah uji. Database development dan server tidak disentuh.

| Pemeriksaan | Hasil |
|---|---|
| Typecheck, lint, build (client dan server) | Lulus |
| Unit test (`npm test`) | 242/242, termasuk parser argumen dan password `admin:upsert` serta komposisi seed enam akun demo |
| `npm run test:db` di database kosong setelah seed | 309/309, termasuk CLR-017 di `users.api.test.ts` dan `admin-account.test.ts` (7 kasus) |
| Unit test `infra` dan `.github/scripts` | Lulus |
| `admin:upsert` di database pratinjau | Tanpa stdin ditolak; buat, reset password, nonaktifkan; menonaktifkan admin terakhir ditolak; email dosen/mahasiswa ditolak; password tidak tercetak |
| Audit halaman Playwright: tujuh akun persona × 1280 px dan 375 px × semua menu | 0 scroll horizontal, 0 error console, 0 respons HTTP ≥ 400, 0 pelanggaran axe, 0 UUID atau enum mentah |
| Gladi [`demo-e2e.md`](demo-e2e.md) dengan tepat enam konteks browser, tanpa berganti akun | 34/34 pemeriksaan lulus untuk 15 langkah, tanpa error halaman maupun respons 5xx |
| Filter mahasiswa di Jadwal Bimbingan dosen dan branding nama lengkap, 1280 px dan 375 px | 15/15: tersaring di kedua tab (Perlu tanggapan Alden 4 → 2 untuk Azmi), bertahan setelah reload, ID asing diabaikan tanpa request, tanpa scroll horizontal di 375 px, mahasiswa tanpa filter |
| Konsistensi data seed (database pratinjau) | Tahap 11 skripsi sesuai pemicu CLR-002; 0 catatan sebelum sesinya, 0 jadwal selesai di masa depan, 0 riwayat tahap mundur, 0 keputusan sebelum pengajuan dikirim |

Gladi mencakup: keenam akun login dengan mengetik email; dashboard dan branding; baris admin lain "Dikelola sistem"; pilihan role Mahasiswa/Dosen; NIM 8 digit ditolak; akun dibuat lalu ditemukan lewat pencarian; nonaktifkan lalu aktifkan kembali; role admin sendiri terkunci; profil Azkiya menampilkan NIM; judul dikirim, ditinjau, disetujui, dan pembimbing ditetapkan; jadwal diajukan dan dikonfirmasi (panel Perlu tindakan Fahri hanya berisi permintaan Azkiya); Alden menandai sesi selesai dan menulis catatan; Azmi membaca catatan tanpa bisa menulis; batas akses kartu dan `/app/pengguna`; Aulia mengunggah versi 2 di 375 px; Fahri mencari Aulia lalu mengunduh versi 2; filter Revisi Berjalan dan kartu bimbingan dengan NIM dan NIP; keenam akun keluar.

### Deploy manual `SBS-14`: `main` `2392a45` ke server (12 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21), dipakai pertama kali di server (OPS-09). Rilis ini membawa service `migrate` `SBS-21` (#59) dan image `api` tanpa CLI Prisma (`npm ci --omit=dev --omit=optional`). Tanpa migration baru dan tanpa perubahan seed, client, maupun `nginx.conf`.

| | `2392a45` |
|---|---|
| Verifikasi sebelum merge (lokal) | Lihat "Verifikasi `SBS-21`". CI PR #59 dan CI `main` hijau (4 job) |
| Kondisi awal | `2c942ad`, repository bersih, `api`/`web`/`db` `healthy`, tanpa container `migrate` tersisa, disk 39% terpakai |
| 1. Backup dan titik rollback (OPS-05) | `python3 infra/backup_restore.py backup --project <project> --dest <folder-di-luar-repo>`: 4× `OK`, `Backup selesai`; `sha256sum -c` valid, folder `700` dan berkas `600`, password tidak muncul di output. `rowcounts.txt`: 10 `User`, 4 `Thesis`, 1 `Revision`, 2 `_prisma_migrations`. Tag image `rollback-2c942ad` untuk `api` dan `web`; tag `rollback-bc4a0a4` dihapus per tag tanpa `prune` |
| 2. Update kode dan build | `merge --ff-only` ke `2392a45`, `config --quiet`, `build`, lalu `--profile tools build migrate`. Image `api` 779 MB → 461 MB |
| 3. Migration | `--profile tools run --rm migrate`: `No pending migrations to apply.` |
| 4. Seed | Tidak dijalankan (seed tidak berubah) |
| 5. Status migration | `db:migrate:status`: `Database schema is up to date!` |
| 6. Versi baru | `up -d --no-build --wait`: `api` dibuat ulang; `db` tidak disentuh (uptime 9 hari); `web` tetap karena image-nya tidak berubah. Ketiga service `healthy`. Tanpa container `migrate-run` tersisa |
| Image `api` tanpa CLI Prisma | Asersi yang sama dengan CI (`test ! -e node_modules/.bin/prisma`, `node_modules/prisma`, `server/node_modules/prisma`): lulus |
| Probe lewat listener loopback `web` | `/healthz` `200`, `/api/v1/health` `success: true`. Login `admin`, `dosen1`, `mhs1` `200`. `GET /users` tanpa sesi `401`, oleh `dosen1` `403`, oleh admin `200` (10 akun, tanpa `passwordHash`). Revisi `mhs1` `200` (1 revisi); `dosen1` mengunduh `uji-staging-sbs09.pdf` `200` (169 byte, sama dengan rilis `2c942ad`); tanpa sesi `401`. Logout tiga akun `200` |
| Log `api` | Tanpa password database, password seed, `JWT_SECRET`, `DATABASE_URL`, cookie sesi, maupun error |
| 7. Smoke test domain tanpa kredensial | 08:35 UTC: `tls` (TLSv1.3, berlaku sampai 17 Feb 2027), `redirect-https`, dan `akses-staging` (terkunci Basic Auth) PASS; 10 pemeriksaan lain `SKIP` karena butuh Basic Auth |
| Smoke test domain dengan kredensial | 10:49 UTC oleh Project Owner (`--prompt-secrets`): 13 PASS, 0 FAIL, 0 SKIP. `tls` (TLSv1.3, Let's Encrypt, sisa 66 hari), `redirect-https` `301`, `akses-staging` (tanpa kredensial `401`, kredensial diterima), `healthz`, `spa`, `spa-deep-link`, `header-keamanan` lengkap, `api-health`, `api-tanpa-sesi` `401`, `login-tanpa-origin` `403 CSRF_INVALID`, serta login, `/me`, logout, dan replay `401` untuk admin, dosen, dan mahasiswa (cookie `httponly`, `samesite=lax`, `secure`). OPS-09 lulus |
| Kebersihan | Image `migrate` dihapus dengan `docker image rm`, tanpa `prune`. Retensi §9: dump tertua dihapus; tersisa tiga backup (dua folder skrip `SBS-15` dan satu dump), semuanya `700`/`600`. Disk 40% terpakai |

### Verifikasi `SBS-21`: service `migrate` untuk migration dan seed production (10 Desember 2026, lokal)

- **Perubahan (PR #59):**
  - Service sekali-jalan `migrate` di `compose.yaml`: profile `tools`, target `builder` di `server/Dockerfile`, hanya jaringan `internal`, tanpa port. `DATABASE_URL` memakai interpolasi `.env` seperti `api`, dan `SEED_DEMO_PASSWORD` diteruskan dari environment.
  - CI job `Docker Compose Integration` mendapat step `Verify migrate service`.
  - `deployment.md` §7 ditulis ulang untuk service `migrate`.
- **Perbaikan saat review PR #59:**
  - **Image `api` ternyata memuat CLI Prisma.** Ini sudah terjadi sejak `SBS-19`. `prisma` juga peer opsional `@prisma/client`, sehingga lockfile menandainya `devOptional` dan `npm ci --omit=dev` tetap memasangnya, bersama 129 paket lain seperti Prisma Studio, `mysql2`, dan `pglite`. Tahap `prod-deps` kini memakai `--omit=dev --omit=optional`: image `api` turun dari 772 MB ke 458 MB. Paket produksi opsional yang ikut terbuang hanya `pg-cloudflare` (khusus Cloudflare Workers). CI kini memastikan image `api` tanpa CLI Prisma dan image `migrate` memilikinya.
  - Script `db:migrate:status` di `server/package.json`, dipakai §3, §7, §9.2, dan CI.
  - §9.2 masih memakai image `migrate` cara lama (`docker run` dengan `DATABASE_URL` manual) yang tidak lagi dibuat. Diganti ke `docker compose -p <project-uji> --profile tools run --rm migrate npm run db:migrate:status --workspace=server`.
  - §1 dan §3 Mode B (juga README §5) belum punya langkah migration, padahal stack Compose baru membalas `500` saat login. Kini ditambah.
  - §7 kembali menghapus image `migrate` setelah rilis, tanpa `prune`.
  - Tujuh tautan ke §7 di dokumen ini putus karena judulnya berubah. Sudah diperbaiki.
  - `docs/ci.md`, `test-matrix.md` (OPS-06–OPS-09), `traceability.md`, dan README ikut diperbarui.
- **Lingkungan:** Linux, Docker Compose. Project khusus uji `sbs-mg-src` (port `18080`) dan `sbs-mg-restore` (port `18081`), seed sintetis. Database development dan server tidak disentuh.
  - Container di laptop penguji tidak bisa memakai resolver DNS Docker saat uji ini, sehingga image dibangun dengan `docker build --add-host binaries.prisma.sh:<ip>`, dengan nama image yang sama seperti yang dipakai Compose.
  - Pada gladi §7, `docker compose build` dan `--profile tools build migrate` berjalan dari cache dengan perintah persis seperti dokumen.
  - CI dan server tidak terdampak masalah DNS ini.

**Stack baru (Mode B) dan idempotensi:**

```text
services tanpa profile: api db web
services dengan tools: api db migrate web
container setelah up -d: api db web
login admin@seed.example.test: 500 INTERNAL_ERROR        (sebelum migration)
-- migrate run 1
2 migrations found in prisma/migrations
All migrations have been successfully applied.
-- migrate run 2
No pending migrations to apply.
folder migration: 2, _prisma_migrations selesai: 2
-- seed tanpa SEED_DEMO_PASSWORD (.env kosong)
exit 1
Seed gagal: SEED_DEMO_PASSWORD is required when seeding with NODE_ENV=production
-- seed 1 dan seed 2: exit 0, jumlah baris semua tabel sama (idempoten)
-- npm run db:migrate:status --workspace=server
Database schema is up to date!
login admin, dosen1, mhs1: 200 (ADMIN, DOSEN, MAHASISWA)
```

**Isolasi dan image:**

| Pemeriksaan | Hasil |
|---|---|
| Container `migrate` saat `run` (`docker inspect`) | Network hanya `sbs-mg-src_internal` (`Internal=true`), `PortBindings` kosong |
| Asersi CI: image `api` tanpa `node_modules/.bin/prisma`, `node_modules/prisma`, `server/node_modules/prisma` | Lulus setelah perbaikan; sebelum perbaikan gagal (CLI ada) |
| Asersi CI: image `migrate` memuat CLI Prisma | Lulus |
| Uji negatif asersi (kondisi dibalik) | Kedua perintah gagal, jadi step CI memang mendeteksi pelanggaran |
| Image `api` setelah perbaikan | 458 MB; smoke test 11 PASS; login tiga role, kelola pengguna (`403` untuk dosen, tanpa `passwordHash`), pembimbing, catatan, kartu bimbingan, riwayat tahap, jadwal, dashboard `200`; unggah revisi `201`, unduh identik, tulis catatan `201`; log `api` tanpa error |

**Gladi `deployment.md` §7 lengkap di `sbs-mg-src`:**

```text
-- 1. backup + tag rollback        Backup selesai: <folder>/sbs-backup-20261210T155220Z, tag rollback-uji
-- 2. build                        docker compose build: exit 0; --profile tools build migrate: exit 0
-- 3. migration                    No pending migrations to apply.
-- 5. status                       Database schema is up to date!
-- 6. up -d --no-build --wait      api, db, web healthy
-- 7. smoke test                   11 PASS, 0 FAIL, 2 SKIP; docker image rm sbs-mg-src-migrate
secret di log: postgres=0 seed=0 jwt=0
```

**Jalur §9.2 baru:** backup di atas di-restore ke `sbs-mg-restore` (checksum dan jumlah baris cocok). `--profile tools run --rm migrate npm run db:migrate:status` pada project uji: `Database schema is up to date!`. Smoke test `11 PASS, 0 FAIL, 2 SKIP`, revisi dari backup tersedia, dan unggah serta unduh baru berhasil.

- **Pembersihan:** `--profile tools down` tanpa `-v` untuk kedua project, `docker volume rm` dan `docker image rm` untuk semua `sbs-mg-*`, dan folder backup uji dihapus. Tidak tersisa container, volume, image, maupun network uji.
- **Uji awal oleh pengembang (10 Desember 2026, project `sbs-migrate-test`):** `config --quiet` dengan dan tanpa profile, migration dua kali, status *up to date*, `_prisma_migrations` = 2, `User` = 10 setelah seed berulang, dan seed tanpa `SEED_DEMO_PASSWORD` ditolak. Peringatan `prisma:warn ... libssl/openssl` muncul karena `node:22-slim` tanpa OpenSSL; Prisma tetap berjalan normal dan hal ini di luar scope.
- **Belum dilakukan:** rilis server dengan §7 baru (OPS-09), dijalankan setelah PR #59 di-merge.

### Deploy manual `SBS-14`: `main` `2c942ad` ke server (10 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Rilis ini membawa upload dan riwayat revisi `SBS-09` (#50), catatan dosen `SBS-10` (#53), kelola pengguna dan penetapan pembimbing `SBS-06` (#54), perbaikan UI/UX `SBS-23` (#56), dan skrip backup/restore `SBS-15` (#57). Tanpa perubahan `server/prisma`, seed, `package*.json`, compose, maupun `nginx.conf`. `client/Dockerfile` hanya menambah build argument `VITE_SHOW_DEMO_ACCOUNTS` (default `true`, daftar akun demo tampil di staging; password tidak ditampilkan).

| | `2c942ad` |
|---|---|
| Verifikasi sebelum merge (lokal) | Lihat "Verifikasi `SBS-15`", "Verifikasi `SBS-23`", "Verifikasi `SBS-06`", "Verifikasi `SBS-10`", dan "Verifikasi `SBS-09`". CI tiap PR dan CI `main` hijau (4 job) |
| Kondisi awal | `616ddbf`, repository bersih, `api`/`web`/`db` `healthy` |
| Urutan | `merge --ff-only` lebih dulu, karena skrip backup baru tersedia di `2c942ad`. Container yang berjalan belum berubah saat backup diambil |
| Titik rollback (OPS-05) | `python3 infra/backup_restore.py backup --project <project> --dest <folder-di-luar-repo>`: 4× `OK`, `sha256sum -c` tiga `OK`, folder `700` dan berkas `600`, password tidak muncul di output. `rowcounts.txt`: 10 `User`, 4 `Thesis`, 0 `Revision`. Tag image `rollback-616ddbf` |
| Server | `config --quiet`, `build api web`, image `migrate` dari tahap `builder`, `prisma migrate status`: `2 migrations found`, `Database schema is up to date!`. Migration dan seed tidak dijalankan. `up -d --no-build --wait`: `api` dan `web` dibuat ulang, `db` tidak disentuh. Image `migrate` dihapus tanpa `prune` |
| Probe lewat listener loopback `web` | `/healthz` `200`, `/api/v1/health` `success: true`. Login `admin`, `dosen1`, `mhs1` `200` dengan role sesuai. `GET /users` tanpa sesi `401`, oleh `dosen1` `403`, oleh admin `200` (10 akun, tanpa `passwordHash`). `mhs1`: `supervisor-assignments` `200` (1 entri), `notes` `200` (6 catatan), `guidance-card` `200` dengan field `correctsNoteId`, `revisions` `200` (0 revisi). Bundle JS memuat "Catatan Sesi", "Kelola Pengguna", "Unggah Revisi", dan "Langkah berikutnya" |
| Volume upload `sbs_uploads` | `mhs1` mengunggah satu PDF sintetis (`uji-staging-sbs09.pdf`, `201`, versi 1). `dosen1` mengunduhnya (`200`, `application/pdf`, isi identik); tanpa sesi `401`. Berkas ada di volume sebagai milik `node` dan SHA-256-nya tetap sama setelah `api` di-restart. Revisi uji ini sengaja dibiarkan sebagai data staging |
| Log `api` (300 baris) | Tanpa password database, password seed, `JWT_SECRET`, `DATABASE_URL`, cookie sesi, maupun error |
| Smoke test domain tanpa kredensial | 01:41 UTC: `tls` (TLSv1.3, berlaku sampai 17 Feb 2027), `redirect-https`, dan `akses-staging` (terkunci Basic Auth) PASS; 10 pemeriksaan lain `SKIP` karena butuh Basic Auth |
| Smoke test domain dengan kredensial | 02:04 UTC (Project Owner, `--prompt-secrets`): 13 PASS, 0 FAIL, 0 SKIP. Cookie sesi `HttpOnly`, `SameSite=Lax`, `Secure`; header keamanan lengkap (SEC-03) |
| Browser | Project Owner mengunduh revisi uji sebagai pengguna staging: berhasil. PDF terbuka kosong, sesuai isinya (PDF sintetis tanpa halaman) |
| Kebersihan | Tag `rollback-390486b` dihapus per tag tanpa `prune`; tersisa `rollback-616ddbf` dan `rollback-bc4a0a4`. Lima dump `pg_dump` lama dihapus sesuai retensi §9; tersisa backup skrip rilis ini dan dua dump terbaru. Disk 35% terpakai |

### Verifikasi `SBS-15`: backup dan restore database serta volume upload (10 Desember 2026, lokal)

- **Perubahan:** `infra/backup_restore.py` (perintah `backup` dan `restore`), `infra/test_backup_restore.py`, `.gitignore` (`*.tar`, `sbs-backup-*/`), dan `deployment.md` §7 langkah 1 serta §9. Tidak ada perubahan aplikasi, schema, atau migration.
- **Perbaikan saat review PR #57:**
  - Jumlah baris kini dihitung sebelum dump dan sesudah arsip upload. Bila berbeda, backup dibatalkan dengan pesan `data berubah selama backup`. Sebelumnya jumlah baris diambil setelah dump, sehingga penulisan di antaranya membuat restore gagal palsu.
  - `pg_restore` memakai `--single-transaction`, sehingga restore yang gagal dibatalkan seluruhnya, termasuk pada `--force-nonempty`.
  - Pola arsip backup masuk `.gitignore`.
  - `deployment.md`: §7 langkah 1 memakai skrip ini (sebelumnya `pg_dump` manual tanpa volume upload). §9 kini memuat peringatan data pribadi, penjelasan konsistensi, batas `--force-nonempty`, verifikasi `prisma migrate status`, langkah pembersihan yang benar, dan prosedur pemulihan production (§9.4).
  - Langkah pembersihan lama (`stop` lalu `docker volume rm`) gagal dengan `volume is in use`. Diganti `down` tanpa `-v`, lalu `docker volume rm`.
- **Lingkungan:** Linux, Docker Compose. Dua project khusus uji: `sbs-bk-src` (port `18080`) dan `sbs-bk-restore` (port `18081`), dibangun dari commit ini. Migration dan seed dijalankan dengan image `migrate` seperti §7. Project server dan database development tidak disentuh.
- **Data:** seed sintetis, ditambah 2 berkas PDF sintetis yang diunggah `mhs1` lewat API (`POST /theses/:id/revisions`) dan 1 berkas penanda `penanda-sbs15.txt` yang ditulis langsung ke volume upload.

**Persistensi volume (`restart` dan `up -d --force-recreate`).** Sidik data diambil sebelum dan sesudah, berupa jumlah baris tiap tabel dan SHA-256 tiap berkas di `/app/storage/revisions`:

```text
== sbs-bk-src: baris
AuthSession=2 GuidanceSchedule=9 GuidanceScheduleEvent=26 LecturerNote=6 Revision=2 SubmissionDecision=5 SupervisorAssignment=4 Thesis=4 ThesisStageHistory=10 TitleSubmission=8 User=10 _prisma_migrations=2
== sbs-bk-src: berkas upload
60da46138c6c715c  ./penanda-sbs15.txt
17fb5d267f8fdb7d  ./rev_1796865769715_fdc381fb-5d78-4d9e-bd9e-17bcbda43251.pdf
18eb2421c1a9a377  ./rev_1796865769735_b965fba9-0c8b-4ed6-bd6b-f459a959011e.pdf
restart: identik
force-recreate: identik
```

Unduhan lewat API sebagai `dosen1` setelah recreate sama dengan berkas asli (`17fb5d26…` dan `18eb2421…`).

`docker compose -p sbs-bk-src down` (tanpa `-v`) lalu `up -d --wait`, pada project uji yang disiapkan ulang dengan data yang sama: `down` menghapus 5 objek (3 container dan 2 network), kedua volume tetap ada, dan sidik data sesudah `up` identik (`down + up: identik`).

**Backup:**

```text
python3 infra/backup_restore.py backup --project sbs-bk-src --dest <folder-di-luar-repo>
OK   dump database -> database.dump
OK   arsip volume upload -> uploads.tar
OK   jumlah baris tabel -> rowcounts.txt
OK   checksum -> SHA256SUMS
Backup selesai: <folder-di-luar-repo>/sbs-backup-20261210T012328Z
```

- Permission folder `700`, keempat berkas `600`. `sha256sum -c SHA256SUMS` menghasilkan tiga `OK`.
- `tar -tvf uploads.tar` berisi 2 PDF revisi dan `penanda-sbs15.txt`.
- Password database tidak muncul di output backup maupun restore (`grep` terhadap nilai password: 0 baris).

**Restore ke project baru (volume baru):**

```text
python3 infra/backup_restore.py restore --project sbs-bk-restore --from <folder-backup>
OK   checksum database.dump
OK   checksum uploads.tar
OK   checksum rowcounts.txt
OK   database dipulihkan
OK   berkas upload dipulihkan
OK   AuthSession: sumber=4 hasil restore=4
...
OK   Revision: sumber=2 hasil restore=2
...
OK   _prisma_migrations: sumber=2 hasil restore=2
Restore selesai ke project 'sbs-bk-restore'; checksum dan jumlah baris cocok.
```

Seluruh 12 tabel `OK`. Hasil pemeriksaan project hasil restore:

| Pemeriksaan | Hasil |
|---|---|
| SHA-256 ketiga berkas upload | Identik dengan sumber, pemilik `node` (uid `1000`) |
| `npx prisma migrate status` (image `migrate`, network `sbs-bk-restore_internal`) | `2 migrations found`, `Database schema is up to date!` |
| `docker compose -p sbs-bk-restore ps` | `db`, `api`, `web` `healthy` |
| `smoke_test.py --base-url http://127.0.0.1:18081` | `11 PASS, 0 FAIL, 2 SKIP` (login tiga role PASS; `SKIP` = `tls` dan `redirect-https` karena HTTP lokal) |
| Unduh revisi v1 dan v2 sebagai `dosen1` | Identik dengan unduhan dari project sumber |
| `logs --tail=8 api` | `[sbs-api] Listening on 0.0.0.0:3000 (production)`, tanpa error |

**Kasus negatif:**

| Kasus | Hasil |
|---|---|
| Restore kedua ke `sbs-bk-restore` yang sudah berisi | Exit `1`: `target project 'sbs-bk-restore' sudah berisi data (12 tabel, 4 entri upload); restore dibatalkan` |
| Satu byte `database.dump` diubah | Exit `1`: `checksum tidak cocok: database.dump`, tidak ada volume project uji yang dibuat |
| `--dest` di dalam repository | Exit `2`: `folder backup tidak boleh berada di dalam folder repository`, folder tidak dibuat |
| Jumlah baris berubah selama backup | Ditolak, folder dihapus (unit test `test_backup_fails_when_rowcounts_change_during_backup`) |
| `--force-nonempty` ke target berisi | Exit `0`, jumlah baris cocok. Berkas `berkas-lama.txt` yang tidak ada di backup tetap tertinggal di volume, sesuai peringatan §9.2 |

**Gate:**
- `python3 -m unittest discover -s infra -p 'test_*.py'`: 27 test OK, termasuk 17 test `test_backup_restore.py` (3 baru).
- Pembersihan: `down` tanpa `-v` untuk kedua project, `docker volume rm` keempat volume `sbs-bk-*`, `docker image rm` image uji, dan folder backup uji dihapus. Tidak tersisa container, volume, atau image `sbs-bk-*`.
- **Belum dilakukan:** backup di server. Dijalankan dengan skrip ini sebagai langkah 1 rilis berikutnya (`deployment.md` §7, `SBS-14`).

**Uji awal oleh pengembang (9 Desember 2026, Windows, Docker Desktop).** Backup project `sbs-local` lalu restore ke `sbs-restore-test`: checksum dan jumlah 12 tabel cocok, restore kedua ke target berisi ditolak, smoke test hasil restore `11 PASS, 0 FAIL, 2 SKIP` sebelum dan sesudah `up -d --force-recreate`, dan `_prisma_migrations` berisi 2 migration selesai. Volume upload saat itu kosong (`Revision` = 0), sehingga restore berkas baru terbukti pada uji Linux di atas. Unit test di Windows: 14 test OK (`skipped=1`, test permission yang hanya berjalan di POSIX).

### Verifikasi `SBS-23`: perbaikan UI/UX menyeluruh desktop dan mobile (10 Desember 2026, lokal)

- **Perubahan:** frontend (`client/`), ditambah satu field baru `correctsNoteId` per catatan pada respons `GET /theses/:id/guidance-card` (CLR-010, api-contract §4). Tidak ada perubahan schema, migration, RBAC, atau aturan bisnis. Rinciannya ada di [`frontend-components.md`](frontend-components.md), dan alur demonya di [`demo-e2e.md`](demo-e2e.md).
  - Yang dipertahankan sebagai ciri khas: warna hijau dan sidebar pill yang melebar saat hover. Geometri sidebar dibuat tetap, sehingga ikon tidak lagi melompat dan label tidak terpotong selama animasi. Sidebar juga melebar saat fokus keyboard, punya tombol kunci untuk perangkat tanpa hover, dan menampilkan badge jumlah hal yang perlu ditindaklanjuti.
  - Mobile: bar atas sticky (menu, judul halaman, avatar) + drawer hijau; kanvas putih hanya dipakai di desktop.
  - Form dan detail dibuka dari tombol ke `Sheet` (panel kanan di desktop, bottom sheet di mobile). Aksi destruktif atau final memakai `ConfirmDialog`, sukses memakai toast dengan tautan langkah berikutnya, dan `window.confirm` tidak dipakai lagi.
  - Dashboard tiap role punya panel "Langkah berikutnya"/"Perlu tindakan", dan halaman saling terhubung lewat deep link (`?open=`, `?thesis=`, `?assign=`, `?tab=`).
  - `DataTable` menjadi daftar kartu berlabel di bawah 768 px. UUID dan enum mentah tidak lagi tampil. Log progres mahasiswa diringkas dan bisa difilter.
  - `SBS-07`: tabel Riwayat Pengajuan di `/app/judul` tidak lagi memecah judul per beberapa huruf di 375 px (temuan Verifikasi `SBS-06`).
  - **Lihat Catatan** pada sesi yang sudah selesai di halaman Jadwal (mahasiswa dan dosen) kini membuka dialog berisi catatan sesi itu beserta koreksinya, tanpa berpindah ke halaman Catatan Dosen. Masukan Project Owner saat mencoba di dev server.
  - Form **Buat Koreksi** kini otomatis menautkan sesi dan berkas revisi dari catatan yang dikoreksi (dosen masih dapat mengubahnya). Sebelumnya tautan itu kosong, sehingga koreksi atas catatan sesi tidak muncul di baris sesi tersebut pada kartu bimbingan, dan yang tercetak hanya catatan lama yang sudah diralat. Koreksi yang sudah tersimpan tanpa tautan tidak berubah.
  - Kartu bimbingan menempatkan koreksi di sesi catatan aslinya walaupun koreksi tidak menautkan jadwal (termasuk koreksi berantai), memberi label "Koreksi", dan mencoret catatan yang sudah diralat ("diralat"). Respons `GET /theses/:id/guidance-card` kini membawa `correctsNoteId` per catatan (tambahan field, tercatat di CLR-010 dan api-contract §4). Data seed `mhs1` (koreksi tanpa tautan jadwal) kini juga tampil benar di kartu.
  - Timeline tahap menampilkan pemicu setiap tahap (CLR-002), misalnya "Sejak sesi bimbingan pertama selesai" dan "Sejak berkas revisi pertama diunggah; bimbingan tetap berlanjut".
- **Temuan dan perbaikan di luar tampilan:**
  - `client/vite.config.ts` memanggil `loadEnv` pada `.env` root, sehingga `NODE_ENV=development` di file itu ikut ke build lokal dan bundle memakai React development (1.098 kB). Kini `.env` root hanya dibaca saat `vite serve`; build lokal menjadi 676,5 kB (gzip 209,1 kB), dibanding `main` 619,7 kB (gzip 189,6 kB). Image Docker dan CI tidak terdampak karena `.env` tidak ada di sana. Peringatan chunk di atas 500 kB sudah ada sejak `main`; code splitting per route belum dikerjakan.
  - `FormField`: hint dan tanda bintang wajib sebelumnya ikut menjadi nama aksesibel field (mis. "Password * Minimal 8 karakter"). Hint kini dihubungkan lewat `aria-describedby`, bersama pesan error.
  - Rekaman video perjalanan menunjukkan toast "Peninjauan dimulai" menutupi tombol Setujui/Tolak di footer panel selama beberapa detik. Selama `Sheet`/`Dialog` terbuka, toast kini berpindah ke atas layar (mobile) atau ke kiri panel (desktop).
  - `VITE_SHOW_DEMO_ACCOUNTS` (build argument `client/Dockerfile`) mengatur daftar akun demo di halaman login; lihat [`deployment.md`](deployment.md).
- **Temuan code review atas seluruh perubahan PR (sudah diperbaiki):**
  - Pengajuan judul: bila draf tersimpan (baru atau diubah) tetapi pengiriman gagal, halaman tidak memuat ulang, sehingga mahasiswa melihat data lama atau mendapat `409` saat mencoba lagi. Kini halaman dimuat ulang saat panel ditutup.
  - Kartu bimbingan: catatan yang dikoreksi oleh koreksi di sesi lain tidak bertanda "diralat". Tanda kini dihitung dari seluruh kartu; dialog Catatan Sesi juga menandai "Sudah dikoreksi".
  - Tab Jadwal dan tampilan Skripsi & Pembimbing berpindah sendiri saat jumlah badge disegarkan. Tab bawaan kini dipilih sekali.
  - Pengajuan Judul dan Monitoring Progres (admin): kartu statistik mengubah filter lewat URL tanpa kembali ke halaman 1, sehingga daftar bisa kosong tanpa pagination. Kini kembali ke halaman 1.
  - "Perlu tanggapan" dan badge dosen: sesi terkonfirmasi yang terlewat bisa tergeser oleh 50 jadwal mendatang karena server mengurutkan terbaru lebih dulu. Kini hanya sesi yang waktunya sudah lewat yang diambil (`to=<sekarang>`, maks. 100).
  - Halaman dosen dengan `?thesis=` yang tidak ada di daftar bimbingan diam-diam menampilkan mahasiswa lain dan bisa membuka form catatan untuknya. Kini tampil pemberitahuan dan form tidak dibuka.
  - Dialog Catatan Sesi menawarkan "Tulis Catatan Sesi" untuk skripsi yang sudah selesai atau dihentikan; kini hanya untuk skripsi aktif.
  - Toast: toast baru memulai ulang timer toast lain; kini tidak.
  - Form catatan: sesi atau berkas tertaut di luar 100 opsi terbaru terbaca "Tidak menautkan" padahal tetap dikirim; kini tetap ditampilkan sebagai opsi.
  - Tidak diubah: penentu pengusul usulan ganti waktu masih memuat detail setiap jadwal berstatus usulan saat badge disegarkan. Jumlahnya kecil (hanya jadwal yang sedang diusulkan) dan tidak memengaruhi kebenaran data.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `226/226` dan `npm run test:db --workspace=server` lulus `289/289`, termasuk `database/integrity.test.ts`.
  - Self-test Python (`.github/scripts/`, `infra/`) lulus. Hygiene scan dengan denylist host (berkas terlacak dan seluruh riwayat) dan `gitleaks git` (170 commit): bersih. Tanpa BOM, CRLF, atau atribusi AI pada 100 berkas yang berubah.
- **Audit tampilan (Playwright + Brave headless, dev server + PostgreSQL lokal dengan seed sintetis):**

  | Pemeriksaan | Cakupan | Hasil |
  |---|---|---|
  | Scroll horizontal, UUID/enum mentah, teks di bawah 12 px, target sentuh di bawah 40 px (375 px) | 3 role × 1280/768/375 px, login, kartu bimbingan | 0 temuan |
  | axe-core (serious/critical) | Halaman yang sama | 0 pelanggaran |
  | Interaksi | `Sheet` (panel kanan/bottom sheet, focus trap, Esc, scroll lock, fokus kembali, peringatan form terisi, footer terlihat), `ConfirmDialog` dengan alasan wajib, `Tabs` dengan panah, deep link `?open=upload`, sidebar dengan Tab dan `aria-current` | 31/31 lulus |
  | Animasi sidebar (sampel tiap frame) | Buka dan tutup | Posisi ikon tetap (selisih 0 px), lebar tanpa overshoot, buka 233 ms / tutup 217 ms, 0 frame label terpotong, langsung tanpa animasi saat `prefers-reduced-motion` |
  | Cetak kartu bimbingan | `page.pdf` A4 | 8 sesi dalam 2 halaman, tanpa elemen navigasi |
  | Judul di Riwayat Pengajuan (`SBS-07`) | `mhs1`, 375 dan 1280 px | Judul utuh dalam 2 baris (lebar 275 px dan 346 px), tanpa scroll horizontal |

  Tinggi halaman yang paling panjang sebelumnya (1280/375 px): Progres mahasiswa 4.289/7.080 px menjadi 1.642/2.550 px; Jadwal mahasiswa 2.511/3.519 px menjadi 2.026/2.560 px.
- **Uji perjalanan tiga role** (naskah [`demo-e2e.md`](demo-e2e.md), `mhs3` → `admin` → `dosen2`, dimulai dari dashboard, badge, atau toast tanpa mengetik URL): 11/11 langkah lulus di 1280 px dan 375 px, tanpa error konsol. Waktu sesi uji digeser ke masa lalu langsung di database dev sebelum langkah 7, karena sesi baru bisa ditandai selesai setelah waktunya lewat.

  | Langkah | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | Klik (1280 px) | 2 | 4 | 2 | 2 | 3 | 3 | 5 | 3 | 7 | 2 | 0 |
  | Klik (375 px) | 2 | 4 | 2 | 2 | 3 | 3 | 5 | 3 | 9 | 2 | 0 |

- **Dialog Catatan Sesi** (`mhs1` dan `dosen1`, 1280 dan 375 px): 32/32 lulus. Dialog hanya menampilkan catatan sesi yang diklik (2 catatan: catatan sesi dan koreksinya), muat di layar, tertutup dengan Esc dan mengembalikan fokus ke tombol, menampilkan keadaan kosong untuk sesi tanpa catatan, dan untuk dosen menyediakan tautan tulis catatan dengan sesi tertaut. Tanpa error konsol.
- **Kartu bimbingan dan timeline** (`mhs1`, 1280 dan 375 px, termasuk mode cetak): 19/19 lulus. Label "Koreksi" dan catatan "(diralat)" yang dicoret tampil di layar dan di PDF A4 (2 halaman), pemicu tahap tampil, tanpa scroll horizontal dan tanpa teks di bawah 12 px. `database/monitoring.test.ts` mencakup koreksi tanpa tautan jadwal, koreksi berantai, koreksi yang menautkan jadwal lain, dan koreksi atas catatan tanpa jadwal.
- **Perbaikan temuan review** (`mhs3`, `dosen1`): 13/13 lulus. Pengiriman judul yang digagalkan lewat `page.route` lalu panel ditutup menampilkan draf yang tersimpan; `?thesis=` di luar daftar menampilkan pemberitahuan tanpa membuka form; sesi terkonfirmasi yang waktunya digeser ke masa lalu masuk "Perlu tanggapan" dan badge; tab pilihan pengguna tidak berpindah.
- **Uji ulang penuh setelah semua perubahan:** audit tampilan 75 kombinasi halaman × viewport 0 temuan, axe 0 pelanggaran, interaksi 31/31, animasi sidebar sama (ikon 0 px, buka 233 ms, tutup 217 ms, 0 frame label terpotong), `SBS-07` judul 2 baris, regresi `SBS-06` 50/50 dan `SBS-10` 41/41, uji perjalanan 11/11 di 1280 dan 375 px. Database dev dipulihkan dari snapshot setelah setiap suite yang menulis.
- **Tautan koreksi** (`dosen1`, 1280 px): 8/8 lulus. Form koreksi atas catatan sesi terisi sesi yang sama dengan keterangan "Mengikuti catatan yang dikoreksi", koreksi tersimpan dengan tautan sesi, tampil di baris sesi pada kartu bimbingan, dan tampil tepat sekali di dialog Catatan Sesi. Penandaan koreksi di kartu: lihat butir Kartu bimbingan di atas.
- **Regresi alur tulis lewat UI baru:** suite `SBS-06` (kelola pengguna dan penetapan pembimbing, termasuk CLR-013, email ganda, alasan penggantian, riwayat, dan bottom sheet 375 px) lulus 50/50. Suite `SBS-10` (catatan bertaut revisi dan sesi, koreksi, batas 5.000 karakter, filter tanggal terbalik, skripsi dihentikan baca-saja, mahasiswa dan admin baca-saja, pagination) lulus 41/41 di 1280 px dan 375 px.
- **Data uji:** dihapus setelah setiap suite (akun uji, assignment, catatan, revisi, dan berkasnya). Database dev dipulihkan dari snapshot setelah uji perjalanan. `pg_restore` membuat ulang index dengan urutan berbeda dari migration, sehingga satu test `title-submission.test.ts` melaporkan constraint lain (`Thesis_one_open_per_student`, bukan `Thesis_sourceSubmissionId_key`) karena insert-nya melanggar keduanya. Index pada empat tabel dibangun ulang dengan urutan migration, lalu `test:db` lulus `289/289`. Ini hanya memengaruhi database dev setelah restore, bukan kode atau migration. Screenshot dan video dilampirkan di PR, tidak disimpan di repository.

### Verifikasi `SBS-06`: kelola pengguna dan penetapan pembimbing (9 Desember 2026, lokal)

- **Perubahan (PR #54):**
  - Modul `server/src/modules/users/`: `GET`/`POST /users`, `GET`/`PATCH`/`DELETE /users/:id`. Email disimpan huruf kecil dan unik tanpa memandang huruf besar/kecil, password di-hash bcrypt, dan respons tidak memuat `passwordHash`. Ganti password dan penonaktifan mencabut semua sesi akun tersebut.
  - CLR-007: role tidak dapat diubah bila akun sudah punya data akademik, dan admin tidak dapat mengubah role atau menonaktifkan akunnya sendiri (`409`).
  - CLR-013: penonaktifan ditolak bila dosen masih menjadi pembimbing aktif pada skripsi `ACTIVE` atau mahasiswa masih punya skripsi `ACTIVE`. Teks CLR-013 di `change-register.md` diperjelas: skripsi selesai atau dihentikan tidak menutup assignment, jadi assignment pada skripsi itu tidak menghalangi penonaktifan.
  - Ditemukan saat review: mahasiswa yang dinonaktifkan ketika pengajuannya masih `UNDER_REVIEW` tetap bisa mendapat skripsi `ACTIVE` bila pengajuan itu kemudian disetujui. Persetujuan untuk mahasiswa `INACTIVE` kini ditolak `409` setelah baris mahasiswa dikunci; penolakan tetap boleh. Test baru di `users.api.test.ts` gagal pada kode sebelum perbaikan (persetujuan `200`).
  - Modul `server/src/modules/supervisors/`: `PATCH /theses/:id/supervisor-assignment` dan `GET /theses/:id/supervisor-assignments`. Baris Thesis dikunci `FOR UPDATE` dan baris dosen `FOR SHARE`. Penggantian wajib `endReason`, assignment lama ditutup, dan penetapan pertama memajukan tahap ke `SUPERVISOR_ASSIGNED`. Skripsi `COMPLETED`/`CANCELLED` ditolak (DCR-001). ADMIN melihat seluruh riwayat; dosen dan mahasiswa dalam scope hanya melihat assignment aktif.
  - F3-04: bila dua admin bersamaan menetapkan dosen yang **berbeda** untuk skripsi tanpa pembimbing, request yang kalah dibalas `400 VALIDATION_ERROR` pada field `endReason`, karena saat diproses skripsi itu sudah punya pembimbing sehingga request berubah menjadi penggantian tanpa alasan. Untuk dosen yang sama, request yang kalah dibalas `409`. Keduanya menyisakan tepat satu assignment aktif.
  - Halaman `/app/pengguna` dan `/app/skripsi` (ADMIN), daftar `/app/bimbingan` (DOSEN), dan kartu "Dosen Pembimbing" di `/app/judul` (MAHASISWA). Client memakai `useApiData`, `monitoringApi.fetchTheses`, `stageLabel`/`formatDateTime` bersama, dan `encodeURIComponent` untuk ID di URL. `useFetched` dan `RolePlaceholder` dihapus. `Dialog` memindahkan fokus ke dialog saat dibuka dan mengembalikannya ke tombol pemicu saat ditutup. Tombol "Nonaktifkan" tidak tampil pada akun admin sendiri, dan pilihan role akun sendiri dikunci.
  - Branch digabung dengan `main` (SBS-08, SBS-09, SBS-10). Konflik hanya di `server/src/routes/features.ts`; keempat router fitur terpasang.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `226/226`, juga tanpa `DATABASE_URL`.
  - `npm run test:db --workspace=server` lulus `289/289`, termasuk `database/users.api.test.ts` `24/24` dan `database/supervisor-assignment.api.test.ts` `16/16`. Lima kali dijalankan berturut-turut, test penetapan bersamaan tetap stabil.
  - Self-test Python (`.github/scripts/`, `infra/`) lulus. Hygiene scan dengan denylist host dan `gitleaks git`: bersih.
  - Tidak ada perubahan schema atau migration.
- **UI (Playwright + Brave headless, 46 pemeriksaan lulus):** dev server + PostgreSQL lokal dengan seed sintetis (`admin`, `dosen1`–`dosen3`, `mhs4`, `mhs6`).

  | Alur | Yang diperiksa |
  |---|---|
  | Daftar dan cari pengguna | Semua akun seed tampil tanpa `passwordHash`; cari `NIM-SEED-004` menyisakan satu baris |
  | Tambah akun dosen dengan email huruf besar | Tersimpan, email tampil huruf kecil |
  | Email yang sama dengan huruf berbeda | Ditolak, pesan tampil di dialog |
  | Ubah nama | Tersimpan dan daftar diperbarui |
  | Nonaktifkan `dosen1` (pembimbing aktif `mhs1`) | Ditolak dengan pesan CLR-013 di dialog, akun tetap aktif |
  | Nonaktifkan akun baru | Status menjadi Nonaktif, tombol Nonaktifkan hilang |
  | Akun admin sendiri | Tanpa tombol Nonaktifkan; pilihan role terkunci saat diubah |
  | Tetapkan pembimbing `mhs4` | Form tidak terkirim tanpa dosen; dosen nonaktif tidak ditawarkan; setelah `dosen3` ditetapkan, tahap menjadi "Pembimbing Ditetapkan" |
  | Ganti ke `dosen2` | Dosen aktif tidak ditawarkan lagi; alasan kosong atau hanya spasi ditolak; setelah diganti, riwayat berisi assignment lama beserta alasannya dan assignment aktif |
  | Skripsi `mhs6` dihentikan | Tombol penetapan nonaktif |
  | `dosen2` dan `dosen3` di `/app/bimbingan` | `mhs4` muncul untuk `dosen2`, tidak untuk mantan pembimbing `dosen3` |
  | `mhs4` di `/app/judul` | Kartu "Dosen Pembimbing" menampilkan nama dan email `dosen2`, tanpa mantan pembimbing |
  | `Dialog` | Fokus masuk ke dialog saat dibuka; Escape menutup dan fokus kembali ke tombol pemicu |
  | Tampilan 375 px dan 1280 px | Halaman tanpa scroll horizontal; tabel admin bergulir di dalam kartunya; dialog muat di layar 375 px |

  Assignment, histori tahap, akun uji, dan sesinya dihapus dari database dev setelahnya, tahap `mhs4` dikembalikan ke `TITLE_APPROVED`, lalu `database/integrity.test.ts` dijalankan ulang (lulus). Screenshot dilampirkan di PR #54, tidak disimpan di repository.
- **Di luar scope `SBS-06` (dicatat, tidak diubah):** di lebar 375 px, kolom "Judul" pada tabel Riwayat Pengajuan di `/app/judul` (`SBS-07`) terlalu sempit sehingga judul terpecah per beberapa huruf.

### Verifikasi `SBS-10`: catatan dosen append-only (9 Desember 2026, lokal)

- **Perubahan (PR #53):**
  - Modul `server/src/modules/lecturer-notes/`: `GET` dan `POST /theses/:id/notes` saja, tanpa route ubah atau hapus (ADR-010). Penulis diambil dari sesi; field lain di body diabaikan.
  - Tautan `revisionId`, `scheduleId`, atau `correctsNoteId` yang tidak ada atau milik skripsi lain dibalas `400 VALIDATION_ERROR` dengan pesan yang sama dan `details` per field, sehingga keberadaan data skripsi lain tidak bocor.
  - Baris Thesis dikunci `FOR SHARE` selama catatan ditulis. Thesis `COMPLETED`/`CANCELLED` ditolak lewat `assertThesisWritable`. Respons `POST` berbentuk sama dengan item daftar.
  - Rentang `from`/`to` dipindah ke helper bersama `dateRangeFilter` (`server/src/utils/query.ts`) dan dipakai daftar pengajuan, revisi, dan catatan. `to` berupa tanggal saja mencakup satu hari penuh; rentang terbalik dibalas `400` dengan `details` pada field `to`.
  - Halaman `/app/catatan` untuk mahasiswa, dosen, dan admin memakai riwayat ber-`Pagination` (5 per halaman agar halaman tidak memanjang) dengan filter tanggal, `Loading/Error/EmptyState`, dan `DateRangeFilter` yang juga dipakai halaman revisi. Dosen membuat koreksi dari tombol "Buat Koreksi"; pada skripsi selesai atau dihentikan, form diganti pesan baca-saja. Admin membaca lewat pencarian skripsi, tanpa form.
  - `mocks/demoData.ts` dan `DemoDataNotice` dihapus karena tidak ada lagi halaman yang memakainya. BOM di tujuh file dibuang.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `226/226`, juga tanpa `DATABASE_URL`, termasuk `lecturer-notes.route.test.ts` `6/6`.
  - `npm run test:db --workspace=server` lulus `249/249`, termasuk `database/lecturer-notes.api.test.ts` `7/7` dan `database/lecturer-notes.service.test.ts` `9/9`. Pada kode sebelum perbaikan, tiga test API gagal (bentuk respons `POST`, tautan lintas skripsi `404`, dan `to` hari ini).
  - Self-test Python (`.github/scripts/`, `infra/`) lulus. Hygiene scan dengan denylist host dan `gitleaks git`: bersih.
  - Tidak ada perubahan schema atau migration.
- **UI (Playwright + Brave headless, 35 pemeriksaan lulus):** dev server + PostgreSQL lokal dengan seed sintetis (`mhs1`, `mhs6`, `dosen1`, `dosen2`, `admin`).

  | Alur | Yang diperiksa |
  |---|---|
  | Dosen menulis catatan bertaut revisi dan sesi | Tersimpan, tautan versi dan sesi tampil di riwayat |
  | Buat koreksi dari catatan lama | Koreksi tampil dengan cuplikan catatan yang dikoreksi; catatan asli tetap ada |
  | Isi lebih dari 5.000 karakter | Tombol Simpan nonaktif |
  | Filter tanggal terbalik | Ditolak di UI tanpa request |
  | Lebih dari 5 catatan | `Pagination` muncul; halaman 2 dapat dibuka mahasiswa |
  | `dosen2` dengan skripsi `mhs6` dihentikan | Pesan baca-saja, tanpa tombol Simpan |
  | Mahasiswa dan admin | Hanya membaca, tanpa form maupun tombol koreksi; admin mencari skripsi lewat nama mahasiswa |
  | Tampilan 375 px dan 1280 px | Tanpa scroll horizontal; di 375 px form berada di bawah riwayat dan digulir otomatis saat koreksi dipilih |
  | Catatan berisi `<img src=x onerror=alert(1)>` dan `<script>` | Tampil sebagai teks di riwayat dan cuplikan koreksi, tanpa elemen `img` dan tanpa dialog (SEC-06) |

  Catatan, revisi, dan histori tahap hasil uji dihapus dari database dev setelahnya, lalu `database/integrity.test.ts` dijalankan ulang (lulus). Screenshot dilampirkan di PR #53, tidak disimpan di repository.

### Verifikasi `SBS-09`: upload dan riwayat berkas revisi (8 Desember 2026, lokal)

- **Perubahan (PR #50):**
  - Modul `server/src/modules/revisions/`: upload `multipart/form-data` maksimal 10.485.760 byte, nomor versi dihitung setelah baris Thesis dikunci (`FOR UPDATE`), berkas ditulis setelah semua pemeriksaan lolos, lalu dihapus lagi bila transaksi gagal.
  - Validasi berkas sesuai ADR-011: ekstensi, MIME, dan struktur. PDF wajib diawali `%PDF-` dan memiliki `%%EOF`. DOCX dibaca sebagai ZIP Office Open XML dan wajib memuat `[Content_Types].xml` dengan dokumen Word utama. ZIP biasa, `.docm` yang diganti nama, dan berkas makro ditolak `415`. Hasil inflate dibatasi agar aman dari zip bomb.
  - Scope memakai helper `thesisScope` di ketiga endpoint. Skripsi di luar scope dibalas `404` sebelum isi berkas diperiksa. Pembimbing aktif wajib ada (`409 SUPERVISOR_REQUIRED`), dan Thesis `COMPLETED`/`CANCELLED` ditolak lewat `assertThesisWritable`.
  - Upload pertama memajukan tahap ke `REVISION_IN_PROGRESS`. Histori `FIRST_REVISION_UPLOADED` hanya dicatat bila tahap benar-benar maju (CLR-002).
  - Nama berkas non-ASCII dibaca sebagai UTF-8 (termasuk `filename*`), dan unduhan mengirim `filename*=UTF-8''` beserta `Content-Length`.
  - ID bukan UUID dibalas `400 VALIDATION_ERROR` dengan `details`. `to` berupa tanggal saja mencakup satu hari penuh, sama seperti daftar pengajuan judul.
  - Halaman revisi mahasiswa dan dosen memakai komponen bersama (`PageHeader`, `DataTable`, `Loading/Error/EmptyState`, `Pagination`) dan `lib/revisionApi.ts`. Kotak pencarian yang hanya menyaring halaman aktif diganti filter tanggal `from`/`to` (WIB).
  - BOM di tiga file dan perubahan kosmetik di empat file `SBS-08` dikembalikan.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `220/220`, juga tanpa `DATABASE_URL`. Bagian revisi: `revisions.test.ts` `16/16`, `revision.routes.test.ts` `5/5`, `revision.auth.integration.test.ts` `5/5`.
  - `npm run test:db --workspace=server` lulus `233/233`, termasuk `database/revisions.api.test.ts` `21/21`. Enam test baru gagal pada kode sebelum perbaikan (ID bukan UUID, berkas kosong, ZIP/DOCM/PDF terpotong, urutan `404`, nama UTF-8, dan `to` hari ini).
  - Self-test Python (`.github/scripts/`, `infra/`) lulus. Hygiene scan dengan denylist host dan `gitleaks git`: bersih.
  - Tidak ada perubahan schema atau migration.
- **Persistensi (F5-08):** 22 versi milik `mhs1` diunduh lewat API dan dihitung SHA-256-nya. Container PostgreSQL dev direstart, lalu proses API direstart. Jumlah record, nomor versi, status unduhan (`200`), dan hash isi berkas identik sebelum dan sesudah.
- **UI (Playwright + Brave headless, 36 pemeriksaan lulus):** dev server + PostgreSQL lokal dengan seed sintetis (`mhs1`, `mhs4`, `mhs6`, `dosen1`).

  | Alur | Yang diperiksa |
  |---|---|
  | Pilih `.txt` atau berkas > 10 MB | Pesan langsung di browser, tombol unggah nonaktif |
  | PDF terpotong, ZIP bernama `.docx` | Pesan `415` dari server tampil; tombol tetap aktif untuk mencoba lagi |
  | Upload PDF dan DOCX bernama `Revisi Bab 2 – Tinjauan Pustaka ✓.docx` | Versi 1 dan 2 tersimpan, nama utuh di riwayat dan di berkas unduhan, ringkasan tampil, penanda "Terbaru" dan nomor versi berikutnya ikut maju |
  | Filter tanggal | Rentang masa depan kosong, rentang terbalik ditolak, rentang hari ini (WIB) memuat unggahan hari ini |
  | 22 versi | `Pagination` dua halaman; halaman 2 berisi Versi 2 dan 1 tanpa penanda "Terbaru" |
  | Dosen pembimbing | Melihat riwayat dan mengunduh; tanpa input berkas maupun tombol unggah |
  | `mhs4` tanpa pembimbing, `mhs6` dihentikan | Pesan alasan, tanpa input berkas |
  | Tampilan 375 px dan 1280 px | Tanpa scroll horizontal halaman. Di 375 px tabel riwayat bergulir di dalam kartunya, dan kolom berkas tetap selebar minimal 220 px sehingga nama berkas terbaca |
  | Nama berkas `<img src=x onerror=alert(1)>.pdf` dan ringkasan `<script>` | Tampil sebagai teks, tanpa elemen `img` dan tanpa dialog (SEC-06) |

  Revisi uji dan berkasnya dihapus dari database dev dan `server/storage/revisions/` setelahnya. Screenshot dilampirkan di PR #50, tidak disimpan di repository.

### Deploy manual `SBS-14`: `main` `616ddbf` ke server (7 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Rilis ini membawa jadwal bimbingan `SBS-08` (#51): modul `guidance` (state machine ADR-008, cek bentrok CLR-004 dan CLR-014, jadwal terlewat CLR-008) dan halaman jadwal mahasiswa serta dosen yang tersambung ke API. Tanpa perubahan `server/prisma`, seed, `package*.json`, Dockerfile, compose, maupun `nginx.conf`.

| | `616ddbf` (#51) |
|---|---|
| Verifikasi sebelum merge (lokal) | Lihat "Verifikasi `SBS-08`" di bawah: `typecheck`, `lint`, `build` bersih; `npm test` 194/194; `test:db` 212/212; self-test Python dan hygiene scan bersih; uji browser 26 PASS, 0 FAIL. CI PR #51 dan CI `main` hijau (4 job) |
| Kondisi awal | `bc4a0a4`, repository bersih, `api`/`web`/`db` `healthy` |
| Titik rollback | Backup `pg_dump -Fc` (`600`, di luar repository), tag `rollback-bc4a0a4` |
| Server | `merge --ff-only`, `build api web`, `up -d --no-build --wait`. `db` tidak dibuat ulang. Migration dan seed tidak dijalankan karena tidak ada migration baru |
| Probe read-only | `/healthz` `200`, `/api/v1/health` `200`, `GET /api/v1/schedules` tanpa sesi `401`, bundle JS memuat teks halaman jadwal ("Kirim Pengajuan", "Usulkan Waktu Lain"), `_prisma_migrations` 2/2 selesai, data tetap 10 `User`, 4 `Thesis`, dan 9 `GuidanceSchedule` dari seed |
| Log `api` | Tanpa `password`, `DATABASE_URL`, `JWT_SECRET`, maupun cookie sesi |
| Smoke test domain | 16:35 UTC dengan kredensial (Project Owner): 13 PASS, 0 FAIL, 0 SKIP |

### Verifikasi `SBS-08`: jadwal bimbingan (7 Desember 2026, lokal)

- **Perubahan (PR #51):**
  - Modul `server/src/modules/guidance/` mengikuti ADR-008 (`database/erd.md`): `updateMany` dijaga status asal, cek bentrok slot 60 menit dengan kunci per dosen (CLR-004), aturan jadwal terlewat (CLR-008), `assertThesisWritable` (DCR-001), dan jadwal `COMPLETED` pertama memajukan tahap ke `GUIDANCE_IN_PROGRESS` (CLR-002).
  - Scope diperiksa paling awal memakai helper `thesisScope`: jadwal atau skripsi di luar scope dibalas `404` sebelum aturan role atau status. ADMIN dapat membaca daftar dan detail jadwal sesuai `rbac-matrix.md`.
  - Penerima usulan reschedule ditentukan dari pengusul, sehingga usulan dari dosen yang sudah diganti tetap dapat dijawab mahasiswa.
  - Jadwal `CONFIRMED` yang sedang menunggu jawaban usulan reschedule tetap memesan slot lamanya (CLR-014). Sebelumnya slot itu bisa dikonfirmasi untuk mahasiswa lain, lalu usulan ditolak dan dua jadwal `CONFIRMED` menempati slot yang sama.
  - Body divalidasi zod + `parseInput`, jadi `VALIDATION_ERROR` membawa `details` dengan nama field kontrak (`proposedTime`, `action`, `reason`).
  - Halaman jadwal mahasiswa dan dosen tersambung ke API: banner data contoh dihapus, pencarian dan filter status di server, `Pagination`, panel aksi inline menggantikan `window.prompt`, dan waktu usulan reschedule ditampilkan. Tombol aksi mengikuti tabel transisi ADR-008 per role.
  - Sembilan file di luar fitur yang tersimpan ulang dengan BOM dan karakter rusak (mis. "Â·" di kartu bimbingan) dikembalikan ke versi `main`.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `194/194`, juga tanpa `DATABASE_URL`.
  - `npm run test:db --workspace=server` lulus `212/212`, termasuk `guidance.http.test.ts` `35/35` dan `guidance.repository.test.ts` `16/16`. Test CLR-014 di kedua file gagal bila perbaikannya dilepas.
  - Self-test Python (`.github/scripts/`, `infra/`) lulus. Hygiene scan dengan denylist host: bersih.
  - Tidak ada perubahan schema atau migration.
- **Cakupan test HTTP jadwal** (`guidance.http.test.ts`, PostgreSQL): autentikasi, Origin dan CSRF, ID bukan UUID, `details` pada body tidak valid, `meta` pagination, batas `q` dan allowlist query, IDOR baca dan tulis (`404`), ADMIN baca saja, field kepemilikan di body diabaikan, seluruh transisi utama, dua konfirmasi bersamaan pada slot yang sama, konfirmasi dan penolakan bersamaan pada jadwal yang sama, usulan reschedule bentrok, slot jadwal terkonfirmasi yang sedang diusulkan ulang (CLR-014), skripsi `CANCELLED`/`COMPLETED`, serta pergantian pembimbing.
- **UI (Playwright + Brave headless, 26 pemeriksaan lulus):** dev server + PostgreSQL lokal dengan seed sintetis (`mhs1`, `dosen1`).

  | Alur | Yang diperiksa |
  |---|---|
  | Tampilan 375 px dan 1280 px, mahasiswa dan dosen | Tanpa banner data contoh, tanpa scroll horizontal |
  | Mahasiswa mengajukan, dosen mengusulkan waktu lain | Dosen tidak melihat tombol Batalkan pada `PENDING` maupun `RESCHEDULE_PROPOSED`; waktu usulan dan pengusul tampil di kedua sisi |
  | Mahasiswa menerima usulan | Status menjadi Terkonfirmasi |
  | Pengajuan pada slot yang bentrok | Ditolak dengan pesan "Jadwal dosen bertabrakan dengan jadwal bimbingan lain" |
  | Pembatalan oleh mahasiswa | Tombol kirim nonaktif sampai alasan diisi, lalu status Dibatalkan |
  | Dosen menandai selesai | Status Selesai |
  | Halaman progres dan kartu bimbingan | Tanpa karakter rusak; kartu menampilkan "Aktif · Bimbingan Berjalan" |

  Jadwal uji ("Uji PR51 …") dihapus dari database dev setelahnya, karena jadwal selesai milik `mhs1` mengubah hitungan sesi yang diperiksa `integrity.test.ts`. Screenshot dilampirkan di PR #51, tidak disimpan di repository.

### Deploy manual `SBS-14`: `main` `bc4a0a4` ke server (6 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Rilis ini membawa perapihan tampilan `SBS-12` (#48): layout responsif dengan menu hamburger di bawah `lg`, aksesibilitas drawer, label "Data contoh" di halaman jadwal, revisi, dan catatan, serta sinkronisasi dokumen. Perubahan server hanya dua komentar di `server/src/routes/`, tanpa perubahan `server/prisma`, seed, `package*.json`, Dockerfile, compose, maupun `nginx.conf`.

| | `bc4a0a4` (#48) |
|---|---|
| Verifikasi sebelum merge (lokal) | `typecheck`, `lint`, `build` bersih; `npm test` 72/72; self-test Python `OK`; uji browser Chromium headless tiga role 60 PASS, 0 FAIL (mobile 375px, keyboard dan scroll lock drawer, label data contoh, tombol nonaktif, mode print kartu bimbingan); pembandingan piksel desktop 1280px dengan `main` hanya berbeda di warna inisial avatar dan banner data contoh. CI PR #48 hijau (4 job) |
| Kondisi awal | `390486b`, repository bersih, `api`/`web`/`db` `healthy` |
| Titik rollback | Backup `pg_dump -Fc` (`600`, di luar repository), tag `rollback-390486b` |
| Server | `merge --ff-only`, `build`, `up -d --no-build`. Migration dan seed tidak dijalankan karena tidak ada migration baru |
| Probe read-only | `/healthz` `200`, `/api/v1/health` `200`, bundle JS memuat `mobile-nav-drawer` dan "Data contoh", `_prisma_migrations` 2/2 selesai, data tetap 10 `User` dan 4 `Thesis`, `db` tanpa port published |
| Log `api` | Tanpa `password`, `DATABASE_URL`, `JWT_SECRET`, connection string, maupun cookie sesi |
| Smoke test domain | 15:54 UTC tanpa kredensial: 3 PASS, 0 FAIL, 10 SKIP. 15:58 UTC dengan kredensial (Project Owner): 13 PASS, 0 FAIL, 0 SKIP |
| Pemeriksaan browser (Project Owner) | Tampilan di domain sesuai: menu hamburger dan banner data contoh tampil |

- **Kebersihan server:** setelah `bc4a0a4` terverifikasi, tag image rollback `b3b6024` dan `cdb7a8e` dihapus dengan `docker image rm` per tag, tanpa `prune`. Tersisa `rollback-390486b`.

### Perbaikan `SBS-07`: teks panjang tanpa spasi di halaman judul (6 Desember 2026, lokal)

- **Temuan:** uji manual Project Owner di staging memakai catatan penolakan 493 karakter tanpa spasi. Browser tidak dapat memotong teks seperti itu, sehingga kolom "Catatan Admin" melebar ke kanan dan tombol "Selengkapnya" tidak muncul di tabel (teks tetap satu baris), sementara di kartu tombolnya muncul. Reproduksi lokal dengan judul 255, abstrak 600, dan catatan 500 karakter tanpa spasi menunjukkan masalah yang sama di tempat lain:

  | Tempat | Sebelum perbaikan |
  |---|---|
  | Tabel riwayat mahasiswa | Tabel melebar 6.494 px di kontainer 789 px, catatan tidak terpotong |
  | Kartu status mahasiswa (desktop dan 390 px) | Judul dan abstrak keluar dari kartu |
  | Tabel admin | Tabel melebar 2.240 px di kontainer 1.224 px |
  | Detail admin | Judul, abstrak, dan catatan keputusan keluar dari dialog |

  Pengujian sebelumnya hanya memakai kalimat berspasi.
- **Perubahan (frontend saja):** utility Tailwind `wrap-anywhere` (`overflow-wrap: anywhere`) pada teks yang ditulis pengguna, yaitu judul, abstrak, dan catatan keputusan di halaman mahasiswa dan admin, termasuk dialog keputusan admin. Utility ini tidak dipasang global supaya kolom tanggal dan badge status tidak ikut terpotong di tengah kata. Catatan keputusan di detail admin juga mempertahankan baris baru (`whitespace-pre-line`).
- **Gate aplikasi:** `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
- **UI (Playwright + Brave headless):** 79 pemeriksaan lulus 2 kali berturut-turut tanpa error JS. Skenario teks tanpa spasi (8 pemeriksaan) gagal 6 pada kode sebelum perbaikan dan lulus seluruhnya setelahnya. Pemeriksaan mencakup tidak ada elemen teks yang lebih lebar dari kotaknya, tabel desktop tidak melebar, halaman tanpa scroll horizontal, dan sel catatan tanpa spasi tetap terpotong dua baris dengan tombol "Selengkapnya".
- **Di luar perubahan ini:** nama dan email pengguna dikelola admin (`SBS-06`) dan tidak diuji dengan teks tanpa spasi.

### Perbaikan `SBS-07`: catatan panjang di halaman judul mahasiswa (6 Desember 2026, lokal)

- **Temuan:** catatan keputusan dibatasi 500 karakter (validasi zod dan `maxLength` textarea admin). Kolom "Catatan Admin" di tabel riwayat sempit, sehingga catatan 500 karakter membuat satu baris riwayat sangat tinggi. Di seluler, kartu status juga memanjang sekitar 25 baris.
- **Perubahan (frontend saja):** komponen `ClampedNote` memotong catatan, dua baris di tabel riwayat dan empat baris di kartu status, dengan tombol "Selengkapnya"/"Sembunyikan" (`aria-expanded`). Tombol hanya muncul bila teks benar-benar terpotong, diukur dengan `ResizeObserver`. Kolom catatan diberi lebar minimum 14rem.
- **Gate aplikasi:** `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
- **UI (Playwright + Brave headless):** 71 pemeriksaan lulus 2 kali berturut-turut tanpa error JS. Pemeriksaan baru di desktop 1440 px dan seluler 390 px:
  - catatan tepat 500 karakter diterima API, 501 karakter ditolak `400 VALIDATION_ERROR`;
  - kartu status setinggi empat baris (80 px pada line-height 20 px) dan sel tabel setinggi dua baris (40 px), masing-masing dengan tombol "Selengkapnya";
  - "Selengkapnya" membuka teks penuh dan "Sembunyikan" memotong kembali, di kartu maupun di tabel;
  - halaman tanpa scroll horizontal;
  - catatan pendek ("Ruang lingkup terlalu luas.") tampil tanpa tombol, di kartu maupun di tabel.

### Perbaikan `SBS-07`: catatan keputusan admin di halaman mahasiswa (6 Desember 2026, lokal)

- **Temuan:** saat uji manual di staging, catatan penolakan admin tidak terlihat oleh mahasiswa. API sudah mengirim `decisions` beserta `note`, tetapi halaman judul mahasiswa tidak menampilkannya. UC-12 mewajibkan mahasiswa melihat keputusan dan catatan admin. Pemeriksaan UI sebelumnya hanya memeriksa catatan di detail admin.
- **Perubahan (frontend saja, tanpa perubahan API, schema, atau migration):**
  - Kartu status menampilkan kotak "Catatan dari admin" berisi catatan keputusan `APPROVED`/`REJECTED` terakhir yang memiliki catatan.
  - Tabel "Riwayat Pengajuan" mendapat kolom "Catatan Admin", sehingga catatan pengajuan lama tetap terlihat setelah mahasiswa mengajukan ulang.
- **Gate aplikasi:** `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
- **UI (Playwright + Brave headless):** skenario yang sama dengan verifikasi di bawah ditambah 4 pemeriksaan, total 47, lulus 2 kali berturut-turut tanpa error JS:
  - mahasiswa yang ditolak melihat catatan admin di kartu status;
  - kolom "Catatan Admin" di riwayat berisi catatan tersebut;
  - setelah mengajukan ulang, kotak catatan hilang dari kartu, sedangkan catatan lama tetap ada di riwayat;
  - pengajuan yang disetujui tanpa catatan tidak menampilkan kotak catatan.

### Verifikasi `SBS-07`: pengajuan dan persetujuan judul (6 Desember 2026, lokal)

- **Perubahan:**
  - Modul `server/src/modules/submission/` mengikuti pola modul monitoring: zod + `parseInput`, `parseListQuery`, `sendList`, `requireRole`, dan `createSubmissionRouter(config)`.
  - CLR-012: keputusan judul hanya dari `UNDER_REVIEW`. Dokumen rancangan terdampak ikut diselaraskan (change register, `database/erd.md`, `api-contract.md`, UC-03).
  - Halaman judul membaca `data` dan `meta` di tingkat atas, kartu ringkasan admin memakai `GET /dashboard/summary`, dan pesan `details` validasi ditampilkan.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build --workspace=client` lulus.
  - `npm test --workspace=server` lulus `72/72` (4 test state machine).
  - `npm run test:db --workspace=server` lulus `161/161`, termasuk `title-submission.api.test.ts` `29/29`. Test service dan test route bertiruan (mock) dari commit awal PR diganti test HTTP ini.
  - Tidak ada perubahan schema atau migration.
- **Uji mutasi** pada `title-submission.api.test.ts` (masing-masing dipulihkan setelahnya):

  | Mutasi | Test gagal |
  |---|---|
  | Scope mahasiswa (`studentId`) dihapus | 4 |
  | Pemetaan `ACTIVE_SUBMISSION_EXISTS` dihapus | 6 |
  | CLR-012 dilonggarkan: transisi dan guard `updateMany` menerima `SUBMITTED` | 1 |
  | Guard `updateMany` approve dihapus dan unique `sourceSubmissionId` tidak dipetakan | 1 |
  | Cek skripsi `ACTIVE`/`COMPLETED` (DCR-001) dihapus | 2 |

  Mutasi satu lapis saja (hanya tabel transisi, hanya guard `updateMany`, atau hanya kunci baris `User`) tidak menggagalkan test, karena lapis lain tetap menegakkan aturan yang sama: guard status, unique `sourceSubmissionId`, dan index `TitleSubmission_one_active_per_student`.
- **Probe endpoint aktual (dev server + seed):**

  | Skenario | Hasil |
  |---|---|
  | `GET /title-submissions?pageSize=2` (admin) | `200`, `data` array, `meta: {page:1, pageSize:2, totalItems:8, totalPages:4}` |
  | `GET /title-submissions` (`mhs2`) | `200`, hanya pengajuan milik `mhs2` (`UNDER_REVIEW`) |
  | `GET /title-submissions/abc` | `400 VALIDATION_ERROR`, `details: [{field:"id"}]` |
  | `GET /title-submissions?foo=1` | `400 VALIDATION_ERROR`, `details: [{field:"foo"}]` |
  | `GET /title-submissions` (`dosen1`) | `403 FORBIDDEN` |

- **UI (Playwright + Brave headless, 43 pemeriksaan, lulus 3 kali berturut-turut):** dev server + PostgreSQL lokal, akun uji sementara (1 admin, 1 dosen, 3 mahasiswa) yang dihapus setelahnya. Screenshot dilampirkan di PR #40, tidak disimpan di repository.

  | Alur | Yang diperiksa |
  |---|---|
  | Mahasiswa: draf → ubah → kirim | Tombol nonaktif bila judul < 10 karakter, draf tersimpan, judul hasil ubah ikut terkirim, form terkunci selama pengajuan aktif |
  | Admin: tinjau → tolak/setujui | Kartu ringkasan sama dengan `/dashboard/summary`, Setujui/Tolak hanya muncul pada `UNDER_REVIEW`, tolak tanpa catatan (atau hanya spasi) dicegah, setujui tanpa catatan berhasil, detail memuat label keputusan dan aktor |
  | Admin: pencarian dan filter | Cari nama mahasiswa, filter status `Ditolak`, rentang tanggal satu hari (inklusif) |
  | Mahasiswa setelah keputusan | Disetujui: form disembunyikan, monitoring progres menandai "Judul Disetujui". Ditolak: dapat mengajukan ulang, riwayat memuat keduanya |
  | Keamanan dan peran | Judul `<img onerror>` tampil sebagai teks tanpa dieksekusi, dosen diarahkan ke dashboard dan tidak melihat menu Pengajuan Judul |
  | Kondisi basi | Pengajuan aktif dibuat dari tab lain, lalu Kirim Usulan: pesan `409` tetap tampil setelah halaman dimuat ulang |
  | Seluler 390 px | Tanpa scroll horizontal |

  Tidak ada error JS dan tidak ada respons API gagal selain `401 GET /auth/me` sebelum login dan `409` yang memang diuji.
- **Temuan UI yang diperbaiki** dari pengujian ini:
  - Pesan error aksi mahasiswa (mis. `409 ACTIVE_SUBMISSION_EXISTS`) langsung terhapus oleh pemuatan ulang riwayat. Error pemuatan kini dipisah dari error aksi.
  - Kartu draf menulis "Diajukan —". Kini "Dibuat" diikuti tanggal pembuatan selama belum dikirim, dan peringatan draf tidak lagi menyatakan mahasiswa tidak dapat mengajukan.
  - Detail admin menampilkan enum mentah (`APPROVED`) tanpa aktor. Kini memuat `GET /title-submissions/:id` dan menampilkan label keputusan beserta nama admin, mis. "Disetujui oleh Admin Prodi".
  - Label kartu ringkasan admin menjadi "Ringkasan seluruh pengajuan" karena angkanya dari `/dashboard/summary`.
- **Di luar scope `SBS-07` (dicatat, tidak diubah):** kartu "Pembimbing" mahasiswa masih statis "Belum ditetapkan" (`SBS-06`), dan pada lebar 390 px sidebar shell memakan ruang sehingga input cari riwayat terpotong (layout bersama).

### Deploy manual `SBS-14`: `main` `cdb7a8e` dan `390486b` ke server (6 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Dua rilis berurutan membawa perbaikan tampilan catatan dan teks panjang di halaman judul (#45 dan #46). Keduanya hanya mengubah `client/src/pages/judul/` dan dokumen, tanpa perubahan API, `server/prisma`, seed, `package*.json`, Dockerfile, maupun compose. Setiap rilis cukup membangun ulang image `web`.

| | `cdb7a8e` (#45) | `390486b` (#46) |
|---|---|---|
| Isi | Catatan admin dipotong 4 baris di kartu dan 2 baris di tabel, dengan tombol "Selengkapnya" | `wrap-anywhere` pada judul, abstrak, dan catatan agar teks tanpa spasi tidak melebarkan tabel |
| Kondisi awal | `b3b6024`, repository bersih, `api`/`web`/`db` `healthy` | `cdb7a8e`, repository bersih, `api`/`web`/`db` `healthy` |
| Titik rollback | Backup `pg_dump -Fc` (`600`, di luar repository), tag `rollback-b3b6024` | Backup `pg_dump -Fc` (`600`, di luar repository), tag `rollback-cdb7a8e` |
| Server | `merge --ff-only`, `config --quiet`, `build web`, `up -d --no-build --wait`. Hanya `web` dibuat ulang, tanpa migration dan seed | Sama |
| Probe read-only | `/healthz` `ok`, `/api/v1/health` `success: true`, bundle JS memuat "Selengkapnya" dan "Sembunyikan", CSS memuat `line-clamp-2` dan `line-clamp-4` | `/healthz` `ok`, `/api/v1/health` `success: true`, CSS memuat `overflow-wrap:anywhere` |
| Log `api` (300 baris) | Tanpa `password`, `DATABASE_URL`, `JWT_SECRET`, maupun cookie sesi | Sama |
| Smoke test domain (Project Owner) | 11:55 UTC: 13 PASS, 0 FAIL, 0 SKIP | 12:36 UTC: 13 PASS, 0 FAIL, 0 SKIP |
| Pemeriksaan browser (Project Owner) | Menemukan catatan 493 karakter tanpa spasi melebarkan tabel riwayat, diperbaiki di #46 | Tabel dan kartu mahasiswa serta tabel dan detail admin tampil rapi dengan catatan yang sama |

- **Kebersihan server:** setelah `390486b` terverifikasi, tag image rollback lama (`72dbde0`, `9e99d11`, `5d4250f`) dihapus dengan `docker image rm` per tag, tanpa `prune`. Tersisa `rollback-b3b6024` dan `rollback-cdb7a8e`.

### Deploy manual `SBS-14`: `main` `b3b6024` ke server (6 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Rilis ini membawa perbaikan `SBS-07` (#43): catatan keputusan admin tampil di halaman judul mahasiswa (UC-12). Temuannya berasal dari uji manual Project Owner di staging setelah rilis `5d4250f`.

- **Kondisi awal:** server menjalankan `5d4250f`, repository bersih, dan `api`, `web`, `db` `healthy`.
- **Cakupan perubahan:** kode yang berubah hanya `client/src/pages/judul/MahasiswaJudulView.tsx`, sisanya dokumen. Tidak ada perubahan API, `server/prisma`, seed, `package*.json`, Dockerfile, maupun compose. Rilis cukup membangun ulang image `web`.
- **Titik rollback:** backup `pg_dump -Fc` (permission `600`, di luar repository) dan tag image `rollback-5d4250f` untuk `api` dan `web`.
- **Server:**
  - `git merge --ff-only origin/main` ke `b3b6024`, lalu `config --quiet` dan `build web` berhasil.
  - `up -d --no-build --wait`: hanya `web` yang dibuat ulang. `api` dan `db` tetap berjalan dan `healthy`. Migration dan seed tidak dijalankan.
- **Probe read-only lewat listener loopback `web`** (header `Origin` domain, password akun seed dibaca dari `.env` tanpa dicetak):

  | Skenario | Hasil |
  |---|---|
  | `/healthz`, `/api/v1/health` | `200 ok`, `success: true` |
  | Bundle JS halaman `/app/judul` | Memuat teks "Catatan dari admin" dan "Catatan Admin" |
  | Login `mhs3`, `GET /title-submissions`, logout | `200`. Dua pengajuan `REJECTED`, masing-masing dengan keputusan bercatatan dan tanpa data aktor. Logout `200` |

- **Log `api`:** 300 baris terakhir tidak memuat kata `password`, `DATABASE_URL`, `JWT_SECRET`, maupun cookie sesi.
- **Pemeriksaan browser oleh Project Owner:** catatan penolakan tampil di halaman judul `mhs3`.
- **Smoke test domain dengan kredensial (`infra/smoke_test.py --prompt-secrets`, dari laptop Project Owner, 10:34 UTC):** 13 PASS, 0 FAIL, 0 SKIP.
  - `tls`: TLSv1.3, Let's Encrypt, berlaku sampai 17 Februari 2027.
  - `akses-staging`: masih terkunci Basic Auth, kredensial diterima.
  - Login ADMIN, DOSEN, dan MAHASISWA: `200` dengan cookie `HttpOnly`, `SameSite=Lax`, `Secure`, `/auth/me` sesuai role, logout `200`, cookie lama ditolak `401`.

### Deploy manual `SBS-14`: `main` `5d4250f` ke server (6 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Rilis ini membawa `SBS-07` (pengajuan dan persetujuan judul, #40) dan pembaruan dokumen.

- **Kondisi awal:** server menjalankan `9e99d11`, repository bersih, dan `api`, `web`, `db` `healthy`.
- **Cakupan perubahan:** tidak ada perubahan `server/prisma`, seed, `package*.json`, Dockerfile, maupun compose. Rilis cukup membangun ulang image `api` dan `web`.
- **Titik rollback:** backup `pg_dump -Fc` (permission `600`, di luar repository) dan tag image `rollback-9e99d11` untuk `api` dan `web`.
- **Server:**
  - `git merge --ff-only origin/main` ke `5d4250f`, lalu `config --quiet` dan `build` berhasil.
  - `prisma migrate status` dari image tahap `builder`: *Database schema is up to date*. Migration dan seed tidak dijalankan.
  - `up -d --no-build --wait`: `api`, `web`, dan `db` `healthy`. Image `migrate` dihapus tanpa `prune`.
- **Probe read-only lewat listener loopback `web`** (header `Origin` domain, password akun seed dibaca dari `.env` tanpa dicetak):

  | Skenario | Hasil |
  |---|---|
  | `/healthz`, `/api/v1/health` | `200 ok`, `success: true` |
  | Login `admin`, `dosen1`, `mhs2` | `200`, role sesuai |
  | `GET /title-submissions?pageSize=2` (admin) | `200`, `data` array, `meta: {page:1, pageSize:2, totalItems:8, totalPages:4}` |
  | `GET /title-submissions/abc`, `?foo=1` (admin) | `400 VALIDATION_ERROR`, `details` `id` dan `foo` |
  | `GET /title-submissions` (`dosen1`) | `403 FORBIDDEN` |
  | `GET /title-submissions` (`mhs2`) | `200`, hanya pengajuan milik `mhs2` (`UNDER_REVIEW`) |
  | `GET /dashboard/summary` (admin) | `titleSubmissions` ada |

- **Log `api`:** 300 baris terakhir tidak memuat password akun seed, password database, `JWT_SECRET`, `DATABASE_URL`, maupun cookie sesi.
- **Smoke test domain dengan kredensial (`infra/smoke_test.py --prompt-secrets`, dari laptop Project Owner):** 13 PASS, 0 FAIL, 0 SKIP.
  - `tls`: TLSv1.3, Let's Encrypt, berlaku sampai 17 Februari 2027.
  - `akses-staging`: masih terkunci Basic Auth, kredensial diterima.
  - `healthz`, `spa`, `spa-deep-link`, `header-keamanan`, `api-health`, `api-tanpa-sesi` (`401`), dan `login-tanpa-origin` (`403 CSRF_INVALID`) PASS.
  - Login ADMIN, DOSEN, dan MAHASISWA: `200` dengan cookie `HttpOnly`, `SameSite=Lax`, `Secure`, `/auth/me` sesuai role, logout `200`, cookie lama ditolak `401`.

### Deploy manual `SBS-14`: `main` `9e99d11` ke server (6 Desember 2026)

Prosedur: [`deployment.md` §7](deployment.md#7-rilis-manual-dengan-service-migrate-sbs-21). Dipakai sementara sampai service `migrate` `SBS-21` tersedia.

- **Kondisi awal:** server menjalankan `72dbde0` (`SBS-12`), dan database production masih kosong (belum ada tabel maupun `_prisma_migrations`). Backup `pg_dump -Fc` dan tag image rollback dibuat sebelum perubahan.
- **Gladi lokal:** image tahap `builder` dijalankan terhadap PostgreSQL 16 sementara di network internal tanpa internet.
  - `migrate deploy` menerapkan 2 migration.
  - Seed dengan `NODE_ENV=production` dijalankan dua kali tanpa duplikasi (10 user, skripsi 3 `ACTIVE` + 1 `CANCELLED`).
  - `migrate status` melaporkan *up to date*.
- **Server:**
  - Kedua migration (`20261130000000_init_baseline_v1_0`, `20261206000000_dcr001_thesis_cancellation`) ter-apply, dan `migrate status` melaporkan *up to date*.
  - Seed sintetis: 1 ADMIN, 3 DOSEN, 6 MAHASISWA; skripsi 3 `ACTIVE` + 1 `CANCELLED`; `mhs1` 8 sesi `COMPLETED`.
  - `api`, `web`, dan `db` `healthy` dengan image baru. `/healthz` `ok` dan `/api/v1/health` `success: true`.
  - Login `admin`, `dosen1`, dan `mhs1` lewat listener loopback `web` dengan `Origin` domain: `200`, role sesuai.
  - Service `db` tidak mem-publish port ke host.
- **Smoke test domain tanpa kredensial (`infra/smoke_test.py`):** 3 PASS, 0 FAIL, 10 SKIP.
  - `tls`: TLSv1.3, Let's Encrypt, berlaku sampai 17 Februari 2027.
  - `redirect-https`: `301`.
  - `akses-staging`: masih terkunci Basic Auth, sehingga sisa pemeriksaan SKIP.
- **Smoke test domain dengan kredensial Basic Auth dan password demo (`--prompt-secrets`):** 13 PASS, 0 FAIL, 0 SKIP.
  - `healthz`, `spa`, `spa-deep-link`, `header-keamanan` (CSP `script-src 'self'`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), dan `api-health` PASS.
  - `api-tanpa-sesi` `401 UNAUTHENTICATED` dan `login-tanpa-origin` `403 CSRF_INVALID`.
  - Login ADMIN, DOSEN, dan MAHASISWA lewat domain: `200` dengan cookie `HttpOnly`, `SameSite=Lax`, dan `Secure`; `/auth/me` `200` dengan role benar; logout `200`; cookie lama ditolak `401`.
- **Perbaikan `infra/smoke_test.py`:** pada percobaan pertama, kredensial Basic Auth yang dimasukkan ditolak Nginx. Akibatnya `akses-staging` tetap PASS, sementara 10 pemeriksaan lain gagal dengan `401` yang membingungkan.
  - Sekarang skrip memverifikasi kredensial sekali: bila ditolak, `akses-staging` FAIL dengan pesan "kredensial Basic Auth ditolak" dan pemeriksaan sisanya SKIP.
  - Self-test baru `test_locked_staging_with_wrong_credentials_fails_clearly` gagal pada kode lama dan lulus pada kode baru (`10/10`).
  - Dicoba ke domain dengan kredensial salah: 2 PASS, 1 FAIL (`akses-staging`), 10 SKIP.
- **Catatan proses:** `docker compose exec` di dalam skrip heredoc SSH ikut membaca stdin, sehingga sisa skrip berhenti setelah backup. Server tidak berubah, dan langkah berikutnya diulang dengan `</dev/null`. Peringatan ini sudah dicatat di prosedur.

### Verifikasi `SBS-22` PR 2: indikator tanpa aktivitas, penghitung sesi, dan kartu bimbingan (6 Desember 2026, lokal)

- **Perubahan:**
  - CLR-009: filter `GET /theses?inactive=true`, field `lastActivityAt`/`isInactive`/`completedGuidanceSchedules` di daftar, detail, dan dashboard mahasiswa, serta `inactiveTheses` (ADMIN) dan `inactiveStudents` (DOSEN).
  - CLR-010: `GET /theses/:id/guidance-card` dan halaman cetak `/app/progres/:thesisId/kartu` (sidebar dan tombol disembunyikan saat print).
  - Seed: `mhs1` 8 sesi selesai, `mhs5` tanpa aktivitas sejak 20 September 2026, `mhs6` skripsi dihentikan dengan judul pengganti `DRAFT`. `createdAt` skripsi seed kini memakai tanggal persetujuan judul.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `68/68` (3 test parser `inactive` baru).
  - `npm run test:db --workspace=server` lulus `132/132`, termasuk `monitoring.test.ts` `69/69` dan skenario seed baru di `integrity.test.ts`.
  - Tidak ada perubahan schema atau migration.
- **Uji mutasi** (masing-masing dipulihkan setelahnya):

  | Mutasi | Test gagal |
  |---|---|
  | `INACTIVITY_DAYS` 30 → 29 | 3 |
  | `INACTIVITY_DAYS` 30 → 31 | 2 |
  | Syarat `status: 'ACTIVE'` dihapus dari filter tanpa aktivitas | 1 |
  | Event jadwal tidak dihitung sebagai aktivitas | 2 |
  | Kartu tanpa filter `COMPLETED` | 1 |

  Mutasi pertama awalnya lolos, karena fixture batas memakai konstanta yang sama dengan server. Fixture kemudian diganti ke angka tetap 29,5 dan 30,5 hari.
- **Probe endpoint aktual (dev server + seed):**

  | Skenario | Hasil |
  |---|---|
  | `GET /theses?inactive=true` (admin) | `200`, hanya Eko Saputra (`mhs5`) |
  | `GET /theses?inactive=false` | `400 VALIDATION_ERROR`, `details: [{field:"inactive"}]` |
  | `GET /dashboard/summary` admin / dosen3 | `inactiveTheses: 1` / `inactiveStudents: 1` |
  | `GET /theses/<mhs1>/guidance-card` (mhs1) | `200`, 8 sesi urut waktu, pembimbing aktif, catatan tertaut |
  | Kartu `mhs1` dibuka `mhs4` | `404 NOT_FOUND` |
  | Kartu dengan query `?x=1` | `400 VALIDATION_ERROR` |

- **UI (Chromium headless, 20 pemeriksaan lulus):**
  - **Admin:** kartu "Tanpa Aktivitas" di dashboard; kolom "Sesi" (`8/8 sesi`), penanda tanpa aktivitas, tautan kartu, dan filter aktivitas di monitoring.
  - **Dosen:** penghitung sesi dan tautan kartu di panel aksi, banner tanpa aktivitas (dosen3 untuk `mhs5`).
  - **Mahasiswa:** `8/8` dan tautan kartu (`mhs1`), banner tanpa aktivitas (`mhs5`), skripsi dihentikan beserta alasan (`mhs6`). Kartu milik mahasiswa lain menampilkan "Skripsi tidak ditemukan".
  - **Cetak:** dengan `emulateMedia({ media: 'print' })` sidebar dan tombol tersembunyi, dan kolom "Paraf" tersedia. Kartu juga diekspor ke PDF A4 untuk diperiksa.
- **Catatan lingkungan:** sempat ada dua `tsx watch` berjalan bersamaan (sisa sesi sebelumnya). Server di port 3000 masih menjalankan versi mutan dari uji mutasi, sehingga satu pemeriksaan UI sempat gagal. Setelah semua proses dev dihentikan dan dijalankan ulang, probe dan UI sesuai kode. Isolasi query Prisma terhadap database dev juga mengonfirmasi hasilnya.

### Verifikasi `SBS-22` PR 1: `DCR-001` penghentian skripsi (6 Desember 2026, lokal)

- **Perubahan:**
  - nilai `ThesisStatus.CANCELLED`;
  - `sourceEvent` `THESIS_CANCELLED`;
  - partial unique index `Thesis_one_open_per_student` (migration `20261206000000_dcr001_thesis_cancellation`);
  - kode error `THESIS_CANCELLED` dan `THESIS_ALREADY_EXISTS`, serta helper `assertThesisWritable`;
  - `POST /theses/:id/cancel` (ADMIN);
  - UI: panel penghentian di monitoring admin dan banner "Dihentikan" untuk mahasiswa dan dosen.
- **Gate aplikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
  - `npm test --workspace=server` lulus `65/65`. Tabel kode error kontrak cocok dengan `ERROR_CODE_STATUS`.
  - `npm run test:db --workspace=server` lulus `121/121`, termasuk `monitoring.test.ts` `59/59` dan `schema-erd.test.ts` (enum dan index baru).
  - Self-test Python `.github/scripts` `51/51` dan `infra` `9/9` lulus. `validate_db_contract.py check-schema-and-contract` terhadap `main` lulus (2 migration valid, migration lama tidak berubah).
  - `prisma migrate diff` antara database dev dan schema kosong (tanpa drift).
- **Uji mutasi:**
  - Menghapus syarat `status: 'ACTIVE'` pada `updateMany` penghentian membuat 3 test gagal (penghentian ulang, penghentian Thesis `COMPLETED`, dan request bersamaan).
  - Menghapus index `Thesis_one_open_per_student` membuat test skripsi kedua gagal.
  - Kode dan index dipulihkan setelahnya.
- **Probe endpoint aktual (dev server + seed, Thesis mhs5):**

  | Skenario | Hasil |
  |---|---|
  | `POST /theses/:id/cancel` tanpa `X-CSRF-Token` | `403 CSRF_INVALID` |
  | `POST /theses/:id/cancel` oleh dosen1 | `403 FORBIDDEN` |
  | Alasan `"pendek"` / body kosong | `400 VALIDATION_ERROR`, `details: [{field:"reason", message:"Alasan penghentian minimal 10 karakter"}]` / `"... wajib diisi"` |
  | Penghentian oleh admin | `200`, `status: CANCELLED`, `currentStage` tetap `SUPERVISOR_ASSIGNED` |
  | Penghentian ulang | `409 THESIS_CANCELLED` |
  | `GET /theses?status=CANCELLED` dan `GET /dashboard/summary` (admin) | `totalItems: 1`; `thesisStatuses: {ACTIVE:2, COMPLETED:0, CANCELLED:1}` |
  | `GET /theses/:id/stage-history` | Entri terakhir `THESIS_CANCELLED` dengan alasan dan aktor "Admin Prodi" |

  Setelah probe, Thesis mhs5 di database dev dikembalikan ke `ACTIVE` dan entri riwayat probe dihapus.
- **UI (Chromium headless, 12 pemeriksaan lulus):**
  - **Admin:** kartu "Dihentikan", tombol "Hentikan" hanya pada baris aktif, dan label "Baca-saja" pada baris lain. Tombol submit nonaktif saat alasan kurang dari 10 karakter, dan panel tertutup saat "Batal".
  - **Mahasiswa dan dosen pembimbing:** banner berisi alasan, tanggal, dan aktor. Aktivitas "Skripsi dihentikan" tampil, dan panel aksi dosen menyatakan tidak ada aksi.
  - **Mahasiswa dengan skripsi aktif:** tanpa banner.
  - Tidak ada respons API gagal selain `401 GET /auth/me` sebelum login.

### `SBS-14`: smoke test domain (5 Desember 2026)

- **Domain `https://sbs.kxrumii.my.id` (tanpa kredensial):** `tls` PASS (TLSv1.3, Let's Encrypt, berlaku sampai 17 Februari 2027), `redirect-https` PASS (`http://` → `301` ke `https://`), `akses-staging`: masih terkunci Basic Auth. Pemeriksaan lain `SKIP` karena dijalankan tanpa kredensial staging.
- **Stack lokal mirip production** (image `web` dari `client/Dockerfile` + API development + PostgreSQL dev, `http://127.0.0.1:8080`): 11 PASS, 0 FAIL, 2 SKIP (`tls`, `redirect-https` karena bukan HTTPS). Login, `/auth/me`, logout, dan replay cookie lulus untuk `ADMIN`, `DOSEN`, `MAHASISWA`. Kontrol negatif dengan password salah: 3 FAIL (`401 INVALID_CREDENTIALS`), exit code `1`, password tidak tercetak di output.
- **Self-test:** `python3 -m unittest discover -s infra -p 'test_*.py'`: 9 test lulus (alur lengkap, staging terkunci dengan/tanpa kredensial, CSP hilang, cookie tanpa `HttpOnly`, password salah, konfigurasi tidak valid, `--prompt-secrets`, parsing cookie).

### Audit `SBS-13`: XSS, CSP, dan rate limit login (5 Desember 2026, lokal)

- **Lint anti-XSS (`client/eslint.config.js`):** file uji sementara berisi `innerHTML`, `insertAdjacentHTML`, `document.write`, URL `javascript:`, dan `dangerouslySetInnerHTML` menghasilkan 5 error lint. Kode `client/src` saat ini lolos tanpa perubahan (tidak ada sink HTML).
- **Content-Security-Policy:** image `web` di-build dari `client/Dockerfile`, dijalankan di depan API development dan PostgreSQL dev. Chromium headless (Playwright) login sebagai `admin`, `dosen1`, `mhs1` (login `200`) dan membuka semua halaman menu tiap role (17 kunjungan): 0 pelanggaran CSP, 0 error JavaScript, font Inter dan Plus Jakarta Sans termuat. Kontrol negatif: `<script>` inline dan `<img onerror>` yang disuntikkan lewat DOM tidak dieksekusi, browser mencatat 2 pelanggaran CSP. Container, image, dan proses uji dihapus setelahnya.
- **Rate limit login (`auth.unit.test.ts`):** dengan rantai proxy production dan `TRUST_PROXY=loopback,uniquelocal`, 20 percobaan dari satu klien diteruskan, percobaan ke-21 → `429 TOO_MANY_REQUESTS`, klien lain tetap diteruskan. Mutation check: dengan `trustProxy: 1` (perilaku sebelum `SBS-14`) test gagal karena klien lain ikut terblokir.
- **Login tiga role (`database/auth.test.ts`):** `ADMIN`, `DOSEN`, `MAHASISWA` → `200`, role benar di response login dan `/auth/me`.
- **Suite:** `npm test`: `tests 37`, `pass 37`. `npm run test:db`: `tests 62`, `pass 62`. `typecheck` dan `lint` lulus.
- **Temuan rendah (belum diubah):** `client/src/index.css` memuat Google Fonts dari `fonts.googleapis.com`, sehingga setiap pengunjung mengirim request (termasuk IP) ke Google. CSP mengizinkan kedua domain tersebut. Alternatifnya self-host font, yang membutuhkan dependency atau aset baru dan keputusan Project Owner.

### Audit `SBS-13`: pemindaian secret dan kebersihan repository (5 Desember 2026, lokal)

- **gitleaks `v8.30.1`** (ruleset bawaan + `.gitleaks.toml`) pada riwayat Git `main` `0214b48`: 60 commit dipindai, tidak ada temuan.
- **Kontrol positif gitleaks** (direktori sementara berisi secret palsu acak): GitHub token dan `JWT_SECRET` terdeteksi oleh ruleset bawaan. Password acak di URL PostgreSQL **tidak** terdeteksi ruleset bawaan, sehingga ditambahkan aturan `postgres-url-password` (ambang entropi 3,5). Setelahnya password hex 32 dan 64 karakter terdeteksi, sedangkan placeholder (`${PG_PASSWORD}`, `<password>`, `CHANGE_ME…`) dan fixture test (`p`, `test_pass`, `SuperSecret99`) tidak.
- **`scan_repository_hygiene.py --history`** dengan denylist privat (9 pola): bersih pada file terlacak dan seluruh riwayat. Kontrol positif terhadap catatan deploy privat menghasilkan temuan pada 8 pola tanpa mencetak isi pola atau baris yang cocok.
- **Simulasi job CI** pada clone bersih dengan riwayat penuh: gitleaks dan skrip lulus.
- **Unit test skrip CI:** `python3 -m unittest discover -s .github/scripts -p 'test_*.py'`: 51 test lulus (40 validator database + 11 skrip kebersihan).
- **Catatan:** port `18080` di `ci.yml` dan `docs/ci.md` adalah port uji CI sejak `SBS-20` dan tidak mengidentifikasi host, jadi tidak dimasukkan ke denylist. Placeholder `email@kampus.ac.id` di halaman login di-allowlist secara eksplisit.

### Persiapan `SBS-14`: rantai proxy dan IP klien (5 Desember 2026, lokal)

- **Temuan di staging (pemeriksaan read-only):** log akses container `web` menunjukkan `X-Forwarded-For` masuk berbentuk `<IP klien>, 127.0.0.1` dari gateway Docker. Setelah ditambah container `web`, header yang tiba di `api` berbentuk `<IP klien>, 127.0.0.1, <gateway Docker>`. Dengan `trust proxy 1` yang di-hardcode, `req.ip` selalu bernilai gateway Docker, sehingga rate limit login berlaku global.
- **Perbaikan:** `trust proxy` dibaca dari `TRUST_PROXY` (default `1`). Container `web` meneruskan `X-Forwarded-Proto` dari proxy di depannya.
- **Aplikasi:** `npm run typecheck` dan `npm run lint` lulus. `npm test`: `tests 36`, `pass 36`, `fail 0`, termasuk simulasi rantai production memakai IP dokumentasi (RFC 5737): `1` → gateway, `loopback,uniquelocal` dan `3` → IP klien, dan prefix `X-Forwarded-For` palsu dari klien diabaikan.
- **Nginx (`nginxinc/nginx-unprivileged:1.30.6-alpine`, template `client/nginx.conf`):** `nginx -t` lulus. Uji fungsional dengan upstream echo sementara: tanpa header depan → `X-Forwarded-Proto: http`; dengan `X-Forwarded-For: 203.0.113.7, 127.0.0.1` dan `X-Forwarded-Proto: https` → upstream menerima `203.0.113.7, 127.0.0.1, <gateway>` dan `https`. Container dan network sementara dihapus setelah pengujian.

### Verifikasi `SBS-05` (5 Desember 2026, lokal)

- **Aplikasi:** `npm run typecheck`, `npm run lint`, dan `npm run build` lulus. `npm test`: `tests 30`, `pass 30`, `fail 0`.
- **Database (PostgreSQL 16 dev, `127.0.0.1:5432`):** `db:migrate:deploy` (tidak ada migration tertunda), `db:seed`, lalu `test:db`: `tests 61`, `pass 61`, `fail 0`.
- **Validator CI:** `test_validate_db_contract.py` 40/40 lulus. `verify-runtime-versions` = `7.10.1`. `check-schema-and-contract` (base `main` `72dbde0`): kontrak terpenuhi. `npm ci` dengan npm 10 (Node 22, sama dengan CI) tidak mengubah `package-lock.json`.
- **Docker Compose (project sementara, `compose.yaml`, `NODE_ENV=production`):** tanpa `JWT_SECRET`, `docker compose config` gagal dengan pesan `JWT_SECRET is required`. Dengan `JWT_SECRET`, `db`, `api`, dan `web` berstatus `healthy`. Lewat Nginx: `GET /api/v1/health` → `200`; `GET /api/v1/auth/me` dan `/auth/csrf` tanpa sesi → `401 UNAUTHENTICATED`; `POST /auth/login` tanpa Origin → `403 CSRF_INVALID`; body tidak valid → `400 VALIDATION_ERROR` dengan `details` per field. Project sementara dihapus setelah pengujian.
- **Alur login development (Vite proxy → API → PostgreSQL):** login `admin`, `dosen1`, dan `mhs1` berhasil dengan role yang benar. `Set-Cookie: sbs_session=…; Max-Age=28800; Path=/; HttpOnly; SameSite=Lax` (tanpa `Secure` di development). `/auth/me` dan `/auth/csrf` (64 karakter hex) → `200`. Logout dengan CSRF → `200`, lalu `/auth/me` → `401`. Login dengan Origin `http://127.0.0.1:5173` ditolak `403` saat `CLIENT_ORIGIN=http://localhost:5173` (pencocokan Origin persis). Karena Vite bind ke `127.0.0.1` dan README menunjuk alamat itu, default `CLIENT_ORIGIN` di `.env.example` dan `loadEnv` diselaraskan menjadi `http://127.0.0.1:5173`.

### Verifikasi `SBS-19` (30 November 2026, lokal)

- **Database (PostgreSQL 16 dev, `127.0.0.1:5432`):**
  - `npm run db:validate --workspace=server`: schema valid.
  - `npm run db:migrate:deploy --workspace=server`: migration `20261130000000_init_baseline_v1_0` diterapkan. 11 tabel, 6 CHECK constraint, dan 2 partial unique index terpasang.
  - `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma`: kosong (tidak ada drift antara database dan schema).
  - `npm run db:seed --workspace=server` dua kali: jumlah data tetap (9 user, 6 pengajuan, 3 Thesis, 3 assignment, 2 catatan).
  - `npm run test:db --workspace=server` dua kali: `tests 31`, `pass 31`, `fail 0`. Data test terhapus setelah selesai.
- **Validator CI:** `test_validate_db_contract.py` 40/40 lulus. `check-schema-and-contract` (base `main` `55302e1`): kontrak terpenuhi, `run_prisma=true`. `verify-runtime-versions`: `prisma`, `@prisma/client`, dan `@prisma/adapter-pg` = `7.10.1`. `verify-tap`: `tests=31, pass=31, fail=0`. `verify_prisma_root_env.py`: 5 skenario sesuai harapan.
- **Aplikasi:** `npm ci` membuat Prisma Client lewat `postinstall` tanpa mengubah `package-lock.json`. `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` (10/10) lulus.
- **Docker Compose (project sementara, `compose.yaml`):** `up -d --build --wait` membuat `db`, `api`, dan `web` berstatus `healthy`. `GET /api/v1/health` membalas `200`. Image `api` memuat Prisma Client terkompilasi di `server/dist/generated/prisma`. Project sementara dihapus setelah pengujian.

### Final Verification Gate `SBS-04` (26 November 2026)

- **Aplikasi (`npm ci --offline`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm test`):**
  - `npm ci --offline`: Lulus (`285` packages tersinkron dengan root `package-lock.json`).
  - `npm run typecheck`: Lulus untuk `sbs-client` dan `sbs-server`.
  - `npm run lint`: Lulus tanpa error maupun warning pada `client` dan `server`.
  - `npm run build`: `client/dist/` (Vite `545ms`) dan `server/dist/` (`tsc -p tsconfig.build.json`) berhasil.
  - `npm test`: `10/10` tests pada `3` suite lulus (`loadEnv validation` 4/4, `Express API foundation` 3/3, `Error logging safeguards` 3/3).
- **Development Workflow (`-p sbs04-dev-final`, `compose.yaml` + `compose.dev.yaml`):**
  - `docker compose ... up -d db`: PostgreSQL 16 berstatus `healthy`, port hanya terikat ke `127.0.0.1:5432->5432/tcp`, wire protocol pada `127.0.0.1:5432` merespons normal.
  - `npm run dev` (`API_HOST=127.0.0.1`): Express mendengarkan pada `127.0.0.1:3000` (bukan `0.0.0.0`), `http://127.0.0.1:5173/` (`200` HTML), `http://127.0.0.1:5173/api/v1/health` (`200` JSON `status: "ok"`), dihentikan bersih via `stop db`.
- **Full Stack Compose (`-p sbs04-final`, `compose.yaml` saja):**
  - `docker compose ... config --quiet` & `build` & `up -d`: Ketiga service (`db`, `api`, `web`) mencapai status `running (healthy)`.
  - Endpoint via `web`: `GET /healthz` (`200 ok`), `GET /` (`200` HTML), `GET /api/v1/health` (`200` JSON `status: "ok"`).
  - Isolasi & Runtime: `api` dan `db` `host_published=[]`, jaringan `internal` memiliki `Internal=true`, `api` memakai host DB `db:5432`, `api` berjalan sebagai `uid=1000(node)`, `web` berjalan sebagai `uid=101(nginx)` (`nginx version: nginx/1.30.6`), `nginx -t` lulus, `nginx -T` memuat `client_max_body_size 12m;` pada `location /api/`.
  - Keamanan & Persistensi: `.env` absen di image, log bebas credential, `git diff --check` bersih, `rg` bebas penyebutan host privat dan `localStorage`/`sessionStorage`; penanda sementara DB & `/app/storage/revisions` tidak bocor via `web`, bertahan setelah `restart db api` dan `up -d --force-recreate`, lalu dibersihkan sebelum `down` (tanpa `-v`).

### Verifikasi `SBS-11` Monitoring Progres (4 Desember 2026, lokal)

- **Gate aplikasi:** `npm run typecheck`, `npm run lint`, `npm run build` lulus; `npm test` (unit allowlist query) `41/41` lulus; `npm run test:db --workspace=server` `96/96` lulus (55 baseline + 41 `monitoring.test.ts` baru terhadap PostgreSQL nyata).
- **Smoke endpoint aktual (dev server + seed, melalui Vite proxy `http://localhost:5173/api/v1`):**

  | Skenario | Hasil |
  |---|---|
  | `POST /auth/login` admin, dosen1, mhs1 | `200`, `csrfToken` terbit |
  | `GET /theses` tanpa sesi | `401 UNAUTHENTICATED` |
  | `GET /theses?pageSize=2` (admin) | `200`, `meta: {page:1, pageSize:2, totalItems:3, totalPages:2}` |
  | `GET /theses?foo=1` | `400 VALIDATION_ERROR` (allowlist) |
  | `GET /theses?stage=SELESAI` | `400 VALIDATION_ERROR` (enum) |
  | `GET /theses?sort=title` | `400 VALIDATION_ERROR` (endpoint tanpa allowlist sort) |
  | `GET /theses?supervisorId=<dosen1>` (admin) | `200`, tepat 1 skripsi dosen1 |
  | `GET /theses` dosen1 | `200`, hanya mahasiswa bimbingan aktif (1 data) |
  | `GET /theses` mhs1 | `200`, hanya skripsi miliknya (1 data) |
  | `GET /theses/<skripsi-mhs4>` (sesi mhs1) | `404 NOT_FOUND` (lintas scope tidak membocorkan) |
  | `GET /dashboard/summary` admin | `200`, agregat pengajuan + tahapan + jadwal mendatang |
  | `GET /dashboard/summary` dosen1 | `200`, `activeStudents: 1` |
  | `GET /dashboard/summary` mhs1 | `200`, `thesis` milik sendiri + jadwal mendatang |
  | `GET /theses/<mhs1>/stage-history` (dosen1) | `200`, 4 entri (`TITLE_SUBMITTED` digabung dari `submittedAt`) |
  | `POST /theses/<mhs1>/complete` (dosen1, bukan tahap REVISION) | `409 INVALID_STATE_TRANSITION` |
  | `POST .../complete` (sesi mhs1) | `403 FORBIDDEN` (role) |
  | `POST .../complete` tanpa Origin | `403 CSRF_INVALID` |
  | `POST .../complete` Origin tanpa CSRF | `403 CSRF_INVALID` |
- **Console browser (login admin/dosen/mahasiswa + dashboard & monitoring progres):** 0 error JS; permintaan `401` hanya pada `GET /auth/me` saat restore sesi sebelum login (diharapkan).
- **Screenshot bukti UI terhubung ke API/PostgreSQL** (dilampirkan di deskripsi PR #35, tidak disimpan di repository):
  - `admin-dashboard.jpeg`, `admin-progres.jpeg` — daftar + filter/pagination dari `GET /theses` & `/dashboard/summary`.
  - `dosen-dashboard.jpeg`, `dosen-progres-timeline.jpeg` — ringkasan dosen + lini masa dari `GET /theses/:id/stage-history`.
  - `mahasiswa-dashboard.jpeg`, `mahasiswa-progres-timeline.jpeg` — skripsi milik sendiri + log peristiwa dari data nyata.

### Verifikasi `SBS-11` lanjutan: merge `main` + perbaikan PM (5 Desember 2026, lokal)

- **Gate aplikasi:** `npm run typecheck`, `npm run lint`, `npm run build` lulus; `npm test` (unit) `59/59` lulus; `npm run test:db --workspace=server` `107/107` lulus (termasuk `monitoring.test.ts` `45/45`). Catatan: script `test:db` memakai sintaks POSIX `NODE_ENV=test …` sehingga dijalankan manual via `node --import tsx --test` pada PowerShell lokal; CI Linux menjalankannya apa adanya.
- **Merge `origin/main` ke `issue/11-progress-monitoring`:** 10 file konflik diselesaikan (8 diambil dari `main` sebagai supersets, `features.ts` & `response.ts` disatukan manual), tanpa marker sisa; kode error frontend mengikuti `main` (`UNAUTHENTICATED`, `CSRF_INVALID`).
- **Smoke endpoint aktual (dev server + seed, melalui Vite proxy `http://localhost:5173/api/v1`):**

  | Skenario | Hasil |
  |---|---|
  | `POST /auth/login` admin, dosen1, mhs1 | `200`, `csrfToken` terbit |
  | `GET /theses?stage=bukan-enum&pageSize=999` | `400 VALIDATION_ERROR`, `details` per field (`pageSize` → "Harus bilangan bulat antara 1 dan 100", `stage` → "Nilai tidak valid") |
  | `GET /theses?foo=1` | `400 VALIDATION_ERROR`, `details: [{field:"foo", message:"Tidak dikenal oleh endpoint ini"}]` |
  | `GET /dashboard/summary` (tanpa param) | `200`, agregat pengajuan + tahapan + jadwal mendatang |
  | `GET /dashboard/summary?foo=1` / `?page=1` / `?q=a` / `?pageSize=10` | `400 VALIDATION_ERROR`, `details` per param ("Endpoint ini tidak menerima query parameter") |
  | `GET /theses/<mhs1>` (sesi admin) | `200`, `sourceSubmission.decisions` ada (1 keputusan) |
  | `GET /theses/<mhs1>` (sesi mhs1 pemilik) | `200`, `sourceSubmission.decisions` ada |
  | `GET /theses/<mhs1>` (sesi dosen1 pembimbing) | `200`, `sourceSubmission` tanpa `decisions`, field lain (`id`/`title`/`status`/`submittedAt`/`createdAt`) tetap utuh |
  | `POST /theses/<mhs1>/complete` tanpa Origin | `403 CSRF_INVALID` ("Origin permintaan tidak sah") |
  | `POST /theses/<mhs1>/complete` Origin sah tanpa CSRF | `403 CSRF_INVALID` ("Token CSRF tidak ada") |
  | `POST /theses/<mhs1>/complete` Origin + CSRF sah (admin, bukan role DOSEN) | `403 FORBIDDEN` (role) |

### Verifikasi `SBS-11` perbaikan review PO (5 Desember 2026, lokal)

- **Perubahan:** `supervisorId` divalidasi sebagai UUID di parser query (`400 VALIDATION_ERROR` + `details`), filter `supervisorId` hanya mencocokkan pembimbing aktif, `activeStudents` dosen hanya menghitung skripsi `ACTIVE`, dan detail `GET /theses/:id` memuat maks. 20 revisi/jadwal/catatan terbaru plus `counts` (UI mahasiswa memakai `counts`).
- **Elemen UI tanpa fungsi dihapus:** tombol "Ekspor Laporan" di monitoring progres mahasiswa (ekspor tidak termasuk F/UC baseline) dan input "Cari berkas revisi" di dashboard mahasiswa (pencarian berkas revisi adalah scope `SBS-09` di halaman Berkas Revisi). Pencarian dan filter `SBS-11` yang terhubung ke backend tetap ada di monitoring progres admin (`GET /theses?q=...`).
- **Gate aplikasi setelah merge `main` (termasuk guard `AppError` dari #34):** `npm run typecheck`, `npm run lint`, `npm run build` lulus; `npm test --workspace=server` `65/65` lulus; `npm run test:db --workspace=server` `111/111` lulus (`monitoring.test.ts` `49/49`).
- **Uji mutasi:** mengembalikan filter `supervisorId` tanpa `endedAt: null` dan `activeStudents` tanpa filter `ACTIVE` membuat 2 test `monitoring.test.ts` gagal; kode dipulihkan setelahnya.
- **Smoke endpoint aktual (dev server + seed):**

  | Skenario | Hasil |
  |---|---|
  | `GET /theses?supervisorId=abc` (admin) | `400 VALIDATION_ERROR`, `details: [{field:"supervisorId", message:"Harus berupa UUID"}]` |
  | `GET /theses/<mhs1>` (mhs1) | `200`, `counts: {revisions:0, guidanceSchedules:2, completedGuidanceSchedules:1, lecturerNotes:2}` |
  | `GET /dashboard/summary` (dosen1) | `200`, `activeStudents: 1` |

- **UI tiga role (Chromium headless, dashboard + monitoring progres):** tidak ada error JS dan tidak ada respons API gagal selain `401 GET /auth/me` sebelum login (pemulihan sesi, diharapkan). Kartu mahasiswa tetap menampilkan "2 Sesi, 1 Selesai", "2 Catatan", dan "8 Peristiwa" seperti sebelum perubahan.
