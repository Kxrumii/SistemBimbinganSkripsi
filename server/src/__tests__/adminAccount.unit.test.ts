import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AdminCliError, parseAdminArgs, parsePassword } from '../database/adminAccount.js';

describe('CLI admin:upsert (CLR-017): argumen', () => {
  it('membuat atau mengganti password: email dinormalisasi, nama opsional', () => {
    assert.deepEqual(parseAdminArgs(['--email', ' Admin2@Kampus.Example.Test ', '--name', 'Admin Kedua']), {
      action: 'upsert', email: 'admin2@kampus.example.test', name: 'Admin Kedua',
    });
    assert.deepEqual(parseAdminArgs(['--email', 'admin@seed.example.test']), { action: 'upsert', email: 'admin@seed.example.test' });
  });

  it('aktifkan dan nonaktifkan', () => {
    assert.deepEqual(parseAdminArgs(['--email', 'a@seed.example.test', '--deactivate']), { action: 'deactivate', email: 'a@seed.example.test' });
    assert.deepEqual(parseAdminArgs(['--email', 'a@seed.example.test', '--activate']), { action: 'activate', email: 'a@seed.example.test' });
  });

  it('argumen salah ditolak, termasuk password lewat argumen', () => {
    for (const argv of [
      [],
      ['--email', 'bukan-email'],
      ['--email', 'a@seed.example.test', '--password', 'Rahasia123'],
      ['--email', 'a@seed.example.test', '--activate', '--deactivate'],
      ['--email', 'a@seed.example.test', '--deactivate', '--name', 'X'],
      ['--email', 'a@seed.example.test', '--name', '   '],
      ['posisi'],
    ]) {
      assert.throws(() => parseAdminArgs(argv), AdminCliError, argv.join(' '));
    }
  });

  it('password dari stdin: baris pertama, 8 sampai 72 karakter', () => {
    assert.equal(parsePassword('PasswordAdmin1\n'), 'PasswordAdmin1');
    assert.equal(parsePassword('PasswordAdmin1\r\nbaris lain'), 'PasswordAdmin1');
    assert.throws(() => parsePassword('pendek\n'), /minimal 8/);
    assert.throws(() => parsePassword(''), AdminCliError);
    assert.throws(() => parsePassword('x'.repeat(73)), /maksimal 72/);
  });
});
