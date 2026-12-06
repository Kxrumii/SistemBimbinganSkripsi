# Matriks RBAC dan Scope Kepemilikan Data

Semua pemeriksaan di bawah **wajib dijalankan di backend** pada setiap endpoint. Route guard di frontend hanya membantu tampilan dan tidak menggantikan pemeriksaan server.

## Scope dasar per role

| Role | Scope data Thesis dan turunannya |
|---|---|
| `ADMIN` | Semua data sesuai kewenangan administrasi |
| `DOSEN` | Hanya Thesis yang memiliki `SupervisorAssignment` dengan `supervisorId = user aktif` dan `endedAt IS NULL` |
| `MAHASISWA` | Hanya `TitleSubmission` dan `Thesis` dengan `studentId = user aktif` |

"Turunan Thesis" mencakup `SupervisorAssignment`, `GuidanceSchedule`, `GuidanceScheduleEvent`, `Revision`, `LecturerNote`, dan `ThesisStageHistory`.

Contoh scope Prisma konseptual:

```ts
type AuthUser = { id: string; role: "ADMIN" | "DOSEN" | "MAHASISWA" };

function thesisScope(user: AuthUser) {
  switch (user.role) {
    case "ADMIN":
      return {};
    case "DOSEN":
      return { supervisorAssignments: { some: { supervisorId: user.id, endedAt: null } } };
    case "MAHASISWA":
      return { studentId: user.id };
  }
}
```

## Matriks use case × role

Keterangan: **✓** diizinkan, **S** diizinkan hanya dalam scope sendiri, **—** ditolak (`403`).

| Use case / aksi | ADMIN | DOSEN | MAHASISWA |
|---|---|---|---|
| UC-01 Login, logout, lihat profil sendiri | ✓ | ✓ | ✓ |
| UC-02 Lihat/buat/ubah/nonaktifkan akun | ✓ | — | — |
| UC-11 Buat, ubah draf, kirim pengajuan judul | — | — | S |
| UC-11 Tarik pengajuan judul | — | — | S |
| UC-12 Lihat pengajuan judul & keputusan | ✓ | — | S |
| UC-03 Mulai tinjau, setujui, tolak pengajuan | ✓ | — | — |
| UC-12/UC-06 Lihat Thesis | ✓ | S | S |
| UC-04 Tetapkan/ganti pembimbing utama | ✓ | — | — |
| UC-04 Lihat riwayat assignment pembimbing | ✓ | S (assignment aktif saja) | S (pembimbing aktif saja) |
| UC-13 Ajukan jadwal | — | — | S |
| UC-07 Konfirmasi/tolak jadwal | — | S | — |
| UC-07/UC-13 Usulkan reschedule | — | S | S |
| UC-07/UC-13 Terima/tolak usulan reschedule | — | S (jika penerima) | S (jika penerima) |
| UC-07/UC-13 Batalkan jadwal | — | S (`CONFIRMED`) | S (`PENDING`/`CONFIRMED`) |
| UC-07 Tandai jadwal selesai | — | S | — |
| Lihat jadwal & riwayat event | ✓ | S | S |
| UC-14 Unggah revisi | — | — | S |
| UC-08/UC-14 Lihat & unduh revisi | ✓ | S | S |
| UC-09 Tulis catatan (termasuk koreksi) | — | S | — |
| UC-15/UC-09 Baca catatan | ✓ | S | S |
| UC-05/UC-10/UC-15 Lihat progres & timeline | ✓ | S | S |
| UC-10 Tandai skripsi selesai (CLR-001) | — | S | — |
| UC-05 Hentikan skripsi (`DCR-001`) | ✓ | — | — |
| UC-05/UC-10/UC-15 Lihat & cetak kartu bimbingan (CLR-010) | ✓ | S | S |
| Dashboard ringkasan | ✓ | S | S |

## Aturan anti-IDOR

1. **Identitas dari sesi, bukan dari request.** `studentId`, `supervisorId` (kecuali input admin pada UC-04), `authorId`, `uploadedById`, `createdById`, dan `actorId` selalu diisi dari user sesi.
2. **Scope diterapkan di query.** Resource dicari dengan `where: { id, ...scope }`, bukan dicari dulu lalu dicek.
3. **Resource di luar scope dibalas `404 NOT_FOUND`**, bukan `403`, agar keberadaan data milik pengguna lain tidak bocor. `403 FORBIDDEN` dipakai untuk aksi yang tidak diizinkan bagi role tersebut.
4. **Endpoint nested dicek berantai.** Contoh: `GET /revisions/:id/download` memverifikasi Revision → Thesis → scope user sebelum stream file.
5. **Mantan pembimbing tidak punya akses operasional.** Setelah `endedAt` terisi, dosen lama tidak dapat membaca atau menulis data Thesis tersebut.
6. **Akun `INACTIVE` ditolak** pada login dan pada setiap request (sesi dicabut saat dinonaktifkan).
7. **Thesis `COMPLETED` dan `CANCELLED` baca-saja** (CLR-001, `DCR-001`): aksi tulis dibalas `409 THESIS_COMPLETED` atau `409 THESIS_CANCELLED` sesuai statusnya.
8. **Tidak membocorkan data sensitif:** `passwordHash`, `tokenId`, `storedFileName`, path file, dan detail error internal tidak pernah dikirim ke client.
9. **Pesan bentrok jadwal tidak memuat identitas mahasiswa lain** (CLR-004).

## Skenario uji negatif minimum

| Skenario | Hasil yang diharapkan |
|---|---|
| Mahasiswa A membuka Thesis/revisi/catatan milik mahasiswa B | `404` |
| Dosen membuka Thesis yang bukan bimbingan aktifnya | `404` |
| Dosen lama mengakses Thesis setelah pembimbing diganti | `404` |
| Dosen membuka `TitleSubmission` | `403` |
| Mahasiswa memanggil endpoint admin (`/users`, review judul, assignment) | `403` |
| Mahasiswa mengirim `studentId` milik orang lain di body | Diabaikan, data tetap milik user sesi |
| Request tanpa cookie sesi | `401` |
| Request dengan sesi yang sudah logout | `401` |
| Request tulis tanpa token CSRF atau dengan `Origin` asing | `403` |
