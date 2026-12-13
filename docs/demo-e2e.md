# Naskah Demo End-to-End

Naskah ini dipakai untuk video demo `SBS-17` (maksimal 10 menit) dan untuk uji SUITE-05. Demo memakai tepat enam akun: satu untuk setiap anggota kelompok (CLR-016). Setiap anggota login sekali di awal dan tetap di akunnya sendiri sampai langkah terakhir, tanpa berganti akun. Seluruh tujuh fitur wajib Kelompok A4 dan kebutuhan umum aplikasi (login/logout, dashboard per role, pencarian/filter, batas akses role, tampilan responsif) muncul minimal sekali.

Setiap langkah dimulai dari dashboard, panel "Perlu tindakan", menu, atau tautan di toast, tanpa mengetik URL, kecuali langkah uji batas akses.

## Akun demo

Semua akun memakai password demo tim. Password tidak ditulis di dokumen ini. Halaman login tidak menampilkan daftar akun, jadi setiap anggota mengetik email akunnya. Nama anggota dipakai dengan persetujuan mereka; NIM, NIP, email, dan gelar dosen bersifat fiktif (CLR-016).

| Anggota | Akun | Role | Kondisi awal dari seed dan `infra/demo_data.py` |
|---|---|---|---|
| Aldi (memperagakan admin) | `admin@seed.example.test` (Admin Prodi) | Admin | Ada pengajuan judul yang menunggu tinjauan dan satu skripsi tanpa aktivitas lebih dari 30 hari |
| Fahri | `fahri@seed.example.test` | Dosen | Membimbing Aulia (Revisi Berjalan, sudah ada revisi versi 1 dan catatannya), Aldi (Bimbingan Berjalan), dan satu mahasiswa yang skripsinya Selesai |
| Alden | `alden@seed.example.test` | Dosen | Membimbing Azmi (satu sesi terkonfirmasi pagi hari seed dijalankan, siap ditandai selesai, dan satu permintaan jadwal menunggu) serta dua mahasiswa pengaya |
| Azkiya | `azkiya@seed.example.test` | Mahasiswa | Punya draf judul yang belum dikirim |
| Azmi | `azmi@seed.example.test` | Mahasiswa | Bimbingan Berjalan bersama Alden |
| Aulia | `aulia@seed.example.test` | Mahasiswa | Revisi Berjalan bersama Fahri |

Database juga berisi akun yang tidak dipakai login selama demo: akun mahasiswa Aldi Pramana (bimbingan Fahri) dan akun pengaya (`dosen1`–`dosen3`, `mhs1`–`mhs11`) di berbagai tahap, sehingga daftar, pencarian, filter, dan statistik tidak kosong.

## Persiapan sebelum rekaman

- Muat data demo paling lama seminggu sebelum rekaman. Tanggal di seed relatif terhadap hari seed dijalankan, jadi data yang terlalu lama akan menua (misalnya semua skripsi tampak tidak aktif). Di staging ikuti [`deployment.md`](deployment.md) §7.1; di lokal ikuti [`database/README.md`](../database/README.md).
- Siapkan satu berkas PDF kecil untuk diunggah Aulia (maksimal 10 MiB, tanpa data pribadi).
- Setiap anggota membuka jendela browser sendiri dan login ke akunnya sebelum rekaman dimulai, atau satu orang memakai enam jendela privat terpisah. Selama demo tidak ada yang keluar atau berganti akun sampai langkah 15.
- Batas login API adalah 20 kali per 15 menit per IP. Enam login demo ditambah `infra/demo_data.py` (lima login) masih di bawah batas; hindari login berulang saat gladi.
- Langkah yang mengubah data (membuat akun, mengirim judul, menandai sesi, mengunggah revisi) hanya bisa diperagakan sekali. Untuk mengulang dari awal, muat ulang data demo.
- Pastikan rekaman tidak menampilkan password, isi `.env`, terminal server, atau bilah alamat yang memuat kredensial (issue #17).

## Langkah

| # | Waktu | Anggota | Aksi | Hasil yang terlihat | Fitur |
|---|---|---|---|---|---|
| 1 | 0:00–0:40 | Aldi | Buka domain, ketik email dan password Admin Prodi. Tunjukkan dashboard admin (statistik dan "Perlu tindakan") | Dashboard admin dengan jumlah pengajuan dan skripsi | Login, dashboard per role |
| 2 | 0:40–1:40 | Aldi | Menu **Kelola Pengguna** → **Tambah Pengguna** → role Mahasiswa → isi NIM `12270590` (8 digit) → **Buat Akun** | Ditolak di bawah field NIM, dengan penjelasan struktur NIM (jenjang, tahun masuk, kode prodi, nomor urut) | Kelola akun (CLR-015) |
| 3 | | Aldi | Perbaiki NIM menjadi 10 digit sesuai pola, misalnya `1257059015` → **Buat Akun**. Cari akun baru di kolom pencarian | Toast akun dibuat; akun muncul di daftar dengan NIM-nya. Bila waktu cukup: **Nonaktifkan** akun itu lalu **Aktifkan** kembali (CLR-017) | Pencarian, siklus hidup akun |
| 4 | 1:40–2:20 | Azkiya | Login → klik nama di sidebar untuk membuka **Profil Saya** (NIM tampil) → tutup → **Langkah berikutnya** "Lanjutkan draf judul Anda" → **Lanjutkan Draf** → **Kirim untuk Ditinjau** | Toast "Judul terkirim"; status menjadi Diajukan | F1 Pengajuan judul |
| 5 | 2:20–3:20 | Aldi | Dashboard → **Perlu tindakan** "Pengajuan judul belum ditinjau" → **Mulai Tinjau** pada judul Azkiya → **Setujui** → konfirmasi | Toast "Judul disetujui" dengan tautan **Tetapkan pembimbing** | F2 Persetujuan judul |
| 6 | | Aldi | Klik **Tetapkan pembimbing** di toast → pilih "Fahri Khairun Ariansyah" dari daftar dosen (bawaannya "Pilih dosen") → **Tetapkan** | Toast "Pembimbing ditetapkan"; tahap Azkiya menjadi Pembimbing Ditetapkan | F3 Penetapan pembimbing |
| 7 | 3:20–4:00 | Azkiya | Dashboard → **Ajukan Jadwal** → pilih tanggal beberapa hari ke depan, isi topik dan lokasi → **Kirim Permintaan** | Toast "Permintaan jadwal terkirim"; kartu pembimbing Fahri tampil | F4 Jadwal bimbingan |
| 8 | 4:00–4:30 | Fahri | Login → **Perlu tindakan** "Jadwal menunggu tanggapan" → **Konfirmasi** pada permintaan Azkiya | Jadwal Azkiya menjadi Terkonfirmasi | F4 |
| 9 | 4:30–5:30 | Alden | Login → menu **Jadwal Bimbingan** → tab **Perlu tanggapan** → sesi Azmi pagi ini berlabel "Menunggu ditandai selesai" → **Tandai Selesai** → konfirmasi → segera klik tautan **Tulis catatan sesi** di toast (sebelum toast hilang) → isi catatan → **Simpan Catatan** | Sesi menjadi Selesai; panel catatan terbuka dengan sesi sudah tertaut; toast "Catatan tersimpan" | F4, F6 Catatan dosen |
| 10 | 5:30–6:00 | Azmi | Login → menu **Jadwal Bimbingan** → sesi yang baru selesai → **Lihat Catatan** | Dialog Catatan Sesi menampilkan catatan Alden; mahasiswa hanya bisa membaca | F6 |
| 11 | 6:00–6:30 | Azmi | Ketik di bilah alamat URL kartu bimbingan milik Aulia (`/app/progres/00000000-0000-4000-8000-000000004021/kartu`), lalu URL `/app/pengguna` | Kartu Aulia ditolak dengan pesan "Skripsi tidak ditemukan"; `/app/pengguna` kembali ke dashboard | Batas akses role |
| 12 | 6:30–7:30 | Aulia | Di ponsel atau mode 375 px: login → buka drawer menu → **Berkas Revisi** → **Unggah Revisi** → pilih PDF dan isi ringkasan → **Unggah** | Toast "Versi 2 berhasil diunggah"; riwayat menampilkan versi 1 dan 2 | F5 Upload revisi, responsif |
| 13 | 7:30–8:15 | Fahri | Menu **Mahasiswa Bimbingan** → ketik "Aulia" di kolom **Cari mahasiswa bimbingan** → aksi **Revisi** pada Aulia → **Unduh versi 2** → kembali → menu **Catatan Dosen** → tulis catatan untuk revisi versi 2 | Daftar tersaring ke Aulia; berkas terunduh; catatan baru tertaut ke versi 2 | F5, F6, pencarian |
| 14 | 8:15–9:15 | Aldi | Menu **Progres** → filter tahap "Revisi Berjalan" → kembalikan ke "Semua tahap", lalu filter aktivitas "Tanpa aktivitas > 30 hari" → kembalikan filter → tombol **Kartu** pada baris Aulia → **Cetak Kartu** | Filter tahap menampilkan Aulia dan satu mahasiswa lain; filter aktivitas menampilkan satu skripsi dengan tanda "Aktivitas terakhir …"; kartu A4 memuat NIM Aulia dan NIP Fahri | F7 Monitoring progres, filter |
| 15 | 9:15–9:40 | Semua | Masing-masing membuka **Profil Saya** → **Keluar** | Kembali ke halaman login | Logout |

Total sekitar 9 menit 40 detik, menyisakan jeda untuk perpindahan antar-pemeraga. Bila waktu kurang, langkah 3 (pencarian) dan langkah 11 bagian `/app/pengguna` bisa dipersingkat.

## Cakupan

| Kebutuhan | Langkah |
|---|---|
| F1 Pengajuan judul | 4 |
| F2 Persetujuan judul | 5 |
| F3 Penetapan dosen pembimbing | 6 |
| F4 Jadwal bimbingan (ajukan, konfirmasi, tandai selesai) | 7, 8, 9 |
| F5 Upload berkas revisi dan unduhan terotorisasi | 12, 13 |
| F6 Catatan dosen (tulis dan baca) | 9, 10, 13 |
| F7 Monitoring progres, indikator tanpa aktivitas, kartu bimbingan | 14 |
| Login, logout, dan dashboard per role | 1, 4, 8, 9, 15 |
| Kelola akun, format nomor identitas (CLR-015), dan aktifkan kembali (CLR-017) | 2, 3, 4 |
| Pencarian dan filter | 3, 13, 14 |
| Batas akses role (RBAC) | 11 |
| Tampilan responsif 375 px | 12 |

## Setelah demo

Data hasil demo tetap tersimpan, karena seed bersifat idempoten dan tidak menimpa data. Untuk mengulang dari kondisi awal, muat ulang data demo: di lokal sesuai [`database/README.md`](../database/README.md), di staging sesuai [`deployment.md`](deployment.md) §7.1. Memuat ulang di staging menghapus data dan perlu persetujuan Project Owner.
