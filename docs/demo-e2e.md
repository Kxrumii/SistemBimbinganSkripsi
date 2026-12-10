# Naskah Demo End-to-End Tiga Role

Naskah ini menjalankan satu siklus skripsi dari pengajuan judul sampai kartu bimbingan dicetak, berpindah antara mahasiswa, admin, dan dosen. Urutannya sama dengan uji perjalanan (*journey test*) pada Verifikasi `SBS-23` di [`testing.md`](testing.md), dan dapat dipakai sebagai bahan video demo `SBS-17`.

Setiap langkah dimulai dari dashboard, panel "Perlu tindakan", badge menu, atau tautan di toast, tanpa mengetik URL.

## Persiapan

- Database berisi seed sintetis (`npm run db:seed --workspace=server`). Semua akun memakai password demo tim; password tidak ditulis di dokumen ini.

  | Role | Akun | Peran dalam demo |
  |---|---|---|
  | Mahasiswa | `mhs3@seed.example.test` (Cahyo Nugroho) | Punya draf judul yang belum dikirim |
  | Admin | `admin@seed.example.test` | Meninjau judul dan menetapkan pembimbing |
  | Dosen | `dosen2@seed.example.test` (Budi Santoso, M.Kom.) | Pembimbing yang ditetapkan |

- Buka tiga jendela browser terpisah (atau satu jendela biasa dan dua jendela privat) supaya ketiga akun tetap login.
- Siapkan satu berkas PDF untuk diunggah sebagai revisi (maksimal 10 MiB).
- Sesi bimbingan baru bisa ditandai selesai setelah waktunya lewat. Pada langkah 5, usulkan waktu beberapa menit dari sekarang agar langkah 7 bisa dijalankan tanpa menunggu lama.

## Langkah

| # | Role | Aksi | Hasil yang terlihat |
|---|---|---|---|
| 1 | Mahasiswa | Dashboard → kartu **Langkah berikutnya** "Lanjutkan draf judul Anda" → **Lanjutkan Draf** → di panel, **Kirim untuk Ditinjau** | Toast "Judul terkirim"; status pengajuan menjadi Diajukan |
| 2 | Admin | Dashboard → **Perlu tindakan** "Pengajuan judul belum ditinjau" → **Mulai Tinjau** → panel detail terbuka → **Setujui** → konfirmasi **Setujui Judul** | Toast "Judul disetujui" dengan tautan **Tetapkan pembimbing**; badge menu Pengajuan Judul berkurang |
| 3 | Admin | Klik **Tetapkan pembimbing** di toast → pilih Budi Santoso → **Tetapkan** | Panel Tetapkan Pembimbing langsung terbuka untuk skripsi yang baru disetujui; toast "Pembimbing ditetapkan" |
| 4 | Mahasiswa | Dashboard → **Langkah berikutnya** "Ajukan jadwal bimbingan" → **Ajukan Jadwal** → isi topik dan lokasi → **Kirim Permintaan** | Toast "Permintaan jadwal terkirim"; kartu pembimbing tampil di dashboard |
| 5 | Dosen | Dashboard → **Perlu tindakan** "Jadwal menunggu tanggapan" → **Usulkan Waktu Lain** → isi waktu beberapa menit dari sekarang → **Kirim Usulan** | Status jadwal menjadi Usulan Ganti Waktu |
| 6 | Mahasiswa | Dashboard → **Tanggapi Usulan** → **Terima Usulan** → konfirmasi **Ya, Terima Usulan** | Jadwal menjadi Terkonfirmasi |
| 7 | Dosen | Setelah waktu sesi lewat: **Jadwal menunggu tanggapan** → **Tandai Selesai** → konfirmasi → toast "Sesi ditandai selesai" → klik **Tulis catatan sesi** di toast → isi catatan → **Simpan Catatan** | Panel catatan terbuka dengan sesi sudah tertaut; toast "Catatan tersimpan" |
| 8 | Mahasiswa | Dashboard menampilkan catatan terbaru → kartu **Versi Revisi** → **Unggah Revisi** → pilih PDF dan isi ringkasan → **Unggah** | Toast "Versi 1 berhasil diunggah"; riwayat revisi bertambah |
| 9 | Dosen | Menu **Mahasiswa Bimbingan** → aksi **Revisi** pada Cahyo → **Unduh versi 1**; kembali ke Mahasiswa Bimbingan → aksi **Progres** → **Tandai Skripsi Selesai** → konfirmasi **Tandai Selesai** | Berkas terunduh; toast "Skripsi ditandai selesai" |
| 10 | Dosen | Di halaman progres → **Kartu Bimbingan** → **Cetak** (opsional) → **Kembali** | Kartu A4 berisi identitas, pembimbing, dan sesi; tombol Kembali kembali ke halaman asal |
| 11 | Mahasiswa | Buka dashboard | Status "Skripsi selesai" |

Langkah 9 di layar 375 px melewati drawer menu, sehingga jumlah kliknya lebih banyak (9 klik, dibanding 7 di desktop). Jumlah klik setiap langkah dicatat di Verifikasi `SBS-23`.

## Setelah demo

Data demo tersimpan di database. Seed bersifat idempoten dan tidak menghapus data demo. Untuk mengulang dari awal di lingkungan lokal, kosongkan database dengan `npx prisma migrate reset` lalu jalankan seed, sesuai [`database/README.md`](../database/README.md). Di staging, ikuti prosedur di [`deployment.md`](deployment.md) dan jangan menghapus data tanpa persetujuan Project Owner.
