# Dokumen Rancangan Sistem (`SBS-03`)

Direktori ini memuat rancangan resmi Sistem Bimbingan Skripsi Kelompok A4: Use Case, ERD, matriks RBAC, kontrak API/data, traceability, dan register perubahan. Seluruh implementasi (`SBS-05` sampai `SBS-12` dan `SBS-19`) wajib mengacu ke dokumen di sini.

## Baseline rancangan

| Atribut | Nilai |
|---|---|
| Versi baseline | **v1.0** |
| Sumber | Proposal Proyek Kelompok A4, 26 November 2026 (Gambar 1 Use Case Diagram dan Gambar 2 ERD) |
| Diagram baseline (tidak diubah) | [`baseline-v1.0/`](baseline-v1.0/) |
| Versi kerja saat ini | **v1.2** (`DCR-001`, `DCR-002`, klarifikasi CLR-001 s.d. CLR-017; lihat [`change-register.md`](change-register.md)) |

Baseline v1.0 adalah rencana awal yang diserahkan kepada dosen. **Hasil akhir aplikasi harus sesuai dengan baseline ini.** File di `baseline-v1.0/` tidak boleh diedit, diganti, atau dihapus. Jika rancangan harus berubah, perubahan dicatat sebagai versi baru melalui prosedur di bawah, sehingga riwayat dan alasannya selalu dapat ditelusuri.

Checksum SHA-256 file baseline:

| File | SHA-256 |
|---|---|
| `baseline-v1.0/use-case-diagram.drawio` | `f9e56950b8c43b6ae41cfe577b0d5376ed553563ab690ffbbf8d522418c929d0` |
| `baseline-v1.0/use-case-diagram.png` | `ee6386d9fb9e5c99d7f4fde7e98b11ef5bb60b4c14844757523a48f0759a665b` |
| `baseline-v1.0/erd.drawio` | `f98c7eb75464641c7b7a377cd802a6d423190c8ceaf2b6e83a60f4a2e111adaf` |
| `baseline-v1.0/erd.png` | `e7382f7ad003c06987715f549c120d155cfae2e2bc77f11b7035a74e73b5fae4` |

Verifikasi: `sha256sum docs/design/baseline-v1.0/*`.

## Isi direktori

| Dokumen | Isi |
|---|---|
| [`use-case.md`](use-case.md) | Spesifikasi 15 use case (UC-01 sampai UC-15) dan relasi include/extend |
| [`../../database/erd.md`](../../database/erd.md) | Kamus data 11 tabel, enum, constraint, index, dan state machine |
| [`rbac-matrix.md`](rbac-matrix.md) | Matriks hak akses role × use case × scope kepemilikan data |
| [`api-contract.md`](api-contract.md) | Kontrak REST API `/api/v1`: format response, error code, endpoint, validasi |
| [`traceability.md`](traceability.md) | Pemetaan fitur wajib → use case → tabel → endpoint → Issue → pengujian |
| [`change-register.md`](change-register.md) | Register perubahan (DCR) dan klarifikasi (CLR) terhadap baseline |

## Prosedur kontrol perubahan

Jenis catatan:

- **DCR (Design Change Request)**: perubahan struktur rancangan, yaitu menambah/menghapus/mengganti tabel, kolom, enum, relasi, use case, atau aktor.
- **CLR (Clarification)**: penjelasan aturan yang belum dirinci baseline **tanpa** mengubah struktur ERD atau diagram Use Case.

Langkah wajib untuk **DCR**:

1. Usulkan perubahan beserta alasan dan dampaknya pada Issue terkait.
2. Project Owner menyetujui atau menolak. Keputusan dicatat sebagai ADR baru.
3. Tambahkan entri DCR pada [`change-register.md`](change-register.md).
4. Buat diagram versi baru (misalnya `docs/design/v1.1/`) tanpa mengubah `baseline-v1.0/`.
5. Perbarui `database/erd.md`, `use-case.md`, `api-contract.md`, dan `traceability.md` agar konsisten dengan versi baru.
6. Baru setelah itu schema Prisma/migration atau kode boleh berubah.

Langkah untuk **CLR**: tambahkan entri pada `change-register.md`, perbarui dokumen yang terdampak, dan rujuk ADR bila klarifikasi menyangkut aturan bisnis.

Laporan akhir (BAB III) menyajikan rancangan versi terakhir beserta tabel register perubahan agar dosen dapat menilai kesesuaian hasil akhir terhadap rencana awal.
