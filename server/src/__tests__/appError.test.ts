import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { AppError, ERROR_CODE_STATUS } from '../utils/appError.js';

const CONTRACT_URL = new URL('../../../docs/design/api-contract.md', import.meta.url);

/** Baca tabel "Kode error" di api-contract.md §1 menjadi { CODE: status }. */
function readContractErrorCodes(): Record<string, number> {
  const markdown = readFileSync(CONTRACT_URL, 'utf8');
  const section = markdown.split('### Kode error')[1]?.split(/\n#{2,3} /)[0];
  assert.ok(section, 'Bagian "### Kode error" tidak ditemukan di api-contract.md');

  const codes: Record<string, number> = {};
  for (const match of section.matchAll(/^\|\s*(\d{3})\s*\|\s*`([A-Z_]+)`\s*\|/gm)) {
    const [, status, code] = match;
    assert.equal(codes[code!], undefined, `Kode ${code} tercantum dua kali di kontrak`);
    codes[code!] = Number(status);
  }
  return codes;
}

describe('ERROR_CODE_STATUS', () => {
  it('matches the error code table in api-contract.md exactly', () => {
    const contract = readContractErrorCodes();
    assert.ok(Object.keys(contract).length >= 10, 'Tabel kode error kontrak tidak terbaca');
    assert.deepEqual({ ...ERROR_CODE_STATUS }, contract);
  });
});

describe('AppError typing', () => {
  it('accepts contract codes with their matching status', () => {
    const err = new AppError(404, 'NOT_FOUND', 'Data tidak ditemukan');
    assert.equal(err.statusCode, 404);
    assert.equal(err.code, 'NOT_FOUND');
  });

  it('rejects non-contract codes and mismatched statuses at typecheck time', () => {
    // Baris di bawah hanya dicek oleh `tsc`; @ts-expect-error gagal bila baris itu justru lolos.
    // @ts-expect-error SUBMISSION_NOT_FOUND tidak ada di kontrak API.
    const unknownCode = new AppError(404, 'SUBMISSION_NOT_FOUND', 'x');
    // @ts-expect-error NOT_FOUND wajib berstatus 404, bukan 403.
    const wrongStatus = new AppError(403, 'NOT_FOUND', 'x');
    assert.ok(unknownCode instanceof AppError && wrongStatus instanceof AppError);
  });
});
