/**
 * Salinan aturan server `server/src/modules/users/identityNumber.ts` (CLR-015) untuk validasi
 * form sebelum dikirim. Server tetap menjadi sumber kebenaran; ubah keduanya bersamaan.
 */
export type IdentityRole = 'ADMIN' | 'DOSEN' | 'MAHASISWA';

export const NIM_FORMAT_MESSAGE =
  'NIM harus 10 digit sesuai Pedoman Akademik: jenjang (0–3), tahun masuk (2 digit), kode program studi (3 digit), dan nomor urut (4 digit)';
export const NIP_FORMAT_MESSAGE =
  'NIP harus 18 digit: tanggal lahir (8 digit), tahun dan bulan pengangkatan pertama (6 digit), jenis kelamin 1/2 (1 digit), dan nomor urut (3 digit)';

const NIM_PATTERN = /^[0-3]\d{9}$/;
const NIP_PATTERN = /^\d{18}$/;

/** Spasi dibuang agar NIP yang ditulis berkelompok (`19850312 201001 1 001`) tetap diterima. */
export function normalizeIdentityNumber(value: string | null): string | null {
  if (value === null) return null;
  const compact = value.replace(/\s+/g, '');
  return compact === '' ? null : compact;
}

function isValidDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function nipError(nip: string, now: Date): string | null {
  if (!NIP_PATTERN.test(nip)) return NIP_FORMAT_MESSAGE;
  const currentYear = now.getUTCFullYear();
  const birthYear = Number(nip.slice(0, 4));
  const birthMonth = Number(nip.slice(4, 6));
  const birthDay = Number(nip.slice(6, 8));
  if (birthYear < 1900 || birthYear > currentYear || !isValidDate(birthYear, birthMonth, birthDay)) {
    return 'Tanggal lahir pada NIP (digit 1–8) tidak valid';
  }
  const tmtYear = Number(nip.slice(8, 12));
  const tmtMonth = Number(nip.slice(12, 14));
  if (tmtMonth < 1 || tmtMonth > 12 || tmtYear < birthYear || tmtYear > currentYear) {
    return 'Tahun dan bulan pengangkatan pada NIP (digit 9–14) tidak valid';
  }
  if (nip[14] !== '1' && nip[14] !== '2') {
    return 'Digit jenis kelamin pada NIP (digit 15) harus 1 atau 2';
  }
  return null;
}

/**
 * Mengembalikan pesan kesalahan bila nomor identitas tidak sesuai role, atau `null` bila valid.
 * `value` harus sudah dinormalisasi (lihat `normalizeIdentityNumber`).
 */
export function identityNumberError(role: IdentityRole, value: string | null, now: Date = new Date()): string | null {
  switch (role) {
    case 'ADMIN':
      return value === null ? null : 'Akun admin tidak memakai nomor identitas';
    case 'MAHASISWA':
      if (value === null) return 'NIM wajib diisi untuk akun mahasiswa';
      return NIM_PATTERN.test(value) ? null : NIM_FORMAT_MESSAGE;
    case 'DOSEN':
      if (value === null) return 'NIP wajib diisi untuk akun dosen';
      return nipError(value, now);
  }
}

/** Label nomor identitas per role, dipakai form, daftar pengguna, profil, dan kartu bimbingan. */
export function identityLabel(role: IdentityRole): string | null {
  if (role === 'MAHASISWA') return 'NIM';
  if (role === 'DOSEN') return 'NIP';
  return null;
}

/** Penjelasan struktur nomor untuk bantuan di bawah field. */
export const IDENTITY_STRUCTURE_HELP: Record<'MAHASISWA' | 'DOSEN', string> = {
  MAHASISWA: 'Struktur NIM: jenjang (1 = S1) · tahun masuk · kode program studi · nomor urut, misalnya 1 · 22 · 705 · xxxx.',
  DOSEN: 'Struktur NIP: tanggal lahir (8 digit) · tahun dan bulan pengangkatan (6) · jenis kelamin 1/2 (1) · nomor urut (3). Spasi boleh dipakai.',
};
