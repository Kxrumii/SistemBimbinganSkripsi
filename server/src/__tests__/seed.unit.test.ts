import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSeedClock, SEED_EMAIL_DOMAIN, SEED_USERS } from '../database/seed.js';
import { identityNumberError } from '../modules/users/identityNumber.js';

describe('Akun seed demo', () => {
  it('semua nomor identitas mengikuti CLR-015', () => {
    for (const user of SEED_USERS) {
      assert.equal(identityNumberError(user.role, user.identityNumber), null, `${user.email}: ${user.identityNumber}`);
    }
  });

  it('memakai email, ID, dan nomor identitas yang unik di domain seed', () => {
    const unique = (values: unknown[]) => new Set(values).size === values.length;
    assert.ok(unique(SEED_USERS.map((user) => user.id)));
    assert.ok(unique(SEED_USERS.map((user) => user.email)));
    assert.ok(unique(SEED_USERS.map((user) => user.identityNumber).filter((value) => value !== null)));
    for (const user of SEED_USERS) {
      assert.ok(user.email.endsWith(`@${SEED_EMAIL_DOMAIN}`));
    }
  });

  it('memakai nomor urut fiktif 9xxx/9xx agar tidak bentrok dengan NIM/NIP nyata maupun fixture test', () => {
    for (const user of SEED_USERS) {
      if (user.role === 'MAHASISWA') assert.match(user.identityNumber!, /^1\d{2}7059\d{3}$/);
      if (user.role === 'DOSEN') assert.match(user.identityNumber!, /9\d{2}$/);
    }
  });

  it('memuat persona anggota kelompok (CLR-016) dan akun yang dipakai smoke test', () => {
    const emails = SEED_USERS.map((user) => user.email.split('@')[0]);
    for (const key of ['admin', 'dosen1', 'mhs1', 'fahri', 'alden', 'aldi', 'azkiya', 'azmi', 'aulia']) {
      assert.ok(emails.includes(key), key);
    }
    assert.equal(SEED_USERS.filter((user) => user.role === 'MAHASISWA').length, 15);
    assert.equal(SEED_USERS.filter((user) => user.role === 'DOSEN').length, 5);
  });

  it('demo cukup dengan 6 akun: admin, dua dosen persona, dan tiga mahasiswa persona', () => {
    const role = (key: string) => SEED_USERS.find((user) => user.email === `${key}@${SEED_EMAIL_DOMAIN}`)?.role;
    assert.equal(role('admin'), 'ADMIN');
    for (const key of ['fahri', 'alden']) assert.equal(role(key), 'DOSEN', key);
    // Aldi memperagakan akun admin; akun mahasiswa Aldi hanya data latar.
    for (const key of ['azkiya', 'azmi', 'aulia', 'aldi']) assert.equal(role(key), 'MAHASISWA', key);
  });
});

describe('createSeedClock', () => {
  it('menghitung jam dinding WIB relatif terhadap hari seed', () => {
    // 12 Des 2026 pukul 23.30 WIB = 16.30 UTC.
    const day = createSeedClock(new Date('2026-12-12T16:30:00.000Z'));
    assert.equal(day(0, 9).toISOString(), '2026-12-12T02:00:00.000Z');
    assert.equal(day(-3, 10).toISOString(), '2026-12-09T03:00:00.000Z');
    assert.equal(day(2, 13, 30).toISOString(), '2026-12-14T06:30:00.000Z');
  });

  it('memakai tanggal WIB, bukan UTC, saat seed dijalankan dini hari', () => {
    // 13 Des 2026 pukul 01.00 WIB = 12 Des 18.00 UTC.
    const day = createSeedClock(new Date('2026-12-12T18:00:00.000Z'));
    assert.equal(day(0, 8).toISOString(), '2026-12-13T01:00:00.000Z');
  });
});
