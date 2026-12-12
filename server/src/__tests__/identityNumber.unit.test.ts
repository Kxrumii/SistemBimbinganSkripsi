import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  identityNumberError,
  normalizeIdentityNumber,
  NIM_FORMAT_MESSAGE,
  NIP_FORMAT_MESSAGE,
} from '../modules/users/identityNumber.js';

/** CLR-015: NIM sesuai Pedoman Akademik bagian D, NIP sesuai Perka BKN 22/2007. */
const NOW = new Date('2026-12-12T00:00:00Z');

describe('normalizeIdentityNumber', () => {
  it('membuang spasi dan mengubah string kosong menjadi null', () => {
    assert.equal(normalizeIdentityNumber(' 19850312 201001 1 001 '), '198503122010011001');
    assert.equal(normalizeIdentityNumber('   '), null);
    assert.equal(normalizeIdentityNumber(null), null);
  });
});

describe('identityNumberError', () => {
  it('MAHASISWA: NIM wajib, 10 digit, jenjang 0-3', () => {
    assert.equal(identityNumberError('MAHASISWA', '1227059001', NOW), null);
    assert.equal(identityNumberError('MAHASISWA', '0227059001', NOW), null);
    assert.match(identityNumberError('MAHASISWA', null, NOW) ?? '', /NIM wajib/);
    for (const bad of ['4227059001', '122705900', '12270590011', '12270590a1']) {
      assert.equal(identityNumberError('MAHASISWA', bad, NOW), NIM_FORMAT_MESSAGE, bad);
    }
  });

  it('DOSEN: NIP wajib dan strukturnya diperiksa', () => {
    assert.equal(identityNumberError('DOSEN', '198503122010011001', NOW), null);
    assert.equal(identityNumberError('DOSEN', '199602292022032001', NOW), null, 'tahun kabisat');
    assert.match(identityNumberError('DOSEN', null, NOW) ?? '', /NIP wajib/);
    assert.equal(identityNumberError('DOSEN', '19850312201001100', NOW), NIP_FORMAT_MESSAGE);
    assert.match(identityNumberError('DOSEN', '199502292020011001', NOW) ?? '', /Tanggal lahir/, '29 Feb bukan kabisat');
    assert.match(identityNumberError('DOSEN', '189912312020011001', NOW) ?? '', /Tanggal lahir/);
    assert.match(identityNumberError('DOSEN', '203001012050011001', NOW) ?? '', /Tanggal lahir/, 'lahir di masa depan');
    assert.match(identityNumberError('DOSEN', '198503122010001001', NOW) ?? '', /pengangkatan/, 'bulan 00');
    assert.match(identityNumberError('DOSEN', '198503121984011001', NOW) ?? '', /pengangkatan/, 'TMT sebelum lahir');
    assert.match(identityNumberError('DOSEN', '198503122030011001', NOW) ?? '', /pengangkatan/, 'TMT di masa depan');
    assert.match(identityNumberError('DOSEN', '198503122010010001', NOW) ?? '', /jenis kelamin/);
  });

  it('ADMIN: tanpa nomor identitas', () => {
    assert.equal(identityNumberError('ADMIN', null, NOW), null);
    assert.match(identityNumberError('ADMIN', '1227059001', NOW) ?? '', /admin tidak memakai/);
  });
});

describe('salinan aturan di client', () => {
  it('client/src/lib/identityNumber.ts memuat aturan yang identik dengan server', async () => {
    const { readFile } = await import('node:fs/promises');
    const rulesOf = (source: string) => source.slice(source.indexOf('export type IdentityRole'), source.lastIndexOf('\n}\n') + 3);
    const server = await readFile(new URL('../modules/users/identityNumber.ts', import.meta.url), 'utf8');
    const client = await readFile(new URL('../../../client/src/lib/identityNumber.ts', import.meta.url), 'utf8');
    const serverRules = rulesOf(server);
    assert.ok(serverRules.includes('function identityNumberError'));
    assert.ok(client.includes(serverRules), 'Aturan CLR-015 di client berbeda dari server; salin ulang dari server.');
  });
});
