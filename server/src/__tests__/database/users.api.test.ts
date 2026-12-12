import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import { cleanup, loginAs, makeThesis, makeUser } from './auth-helpers.js';

/** SBS-06: kelola pengguna lewat HTTP (api-contract §2, CLR-007, CLR-013, F11-01..F11-07). */

const SUFFIX = '@sbs06usr.test.example.test';
const config = loadEnv();
const app = createApp(config);
const ORIGIN = config.clientOrigin;
const BASE = '/api/v1/users';
const prisma = getPrismaClient();

type Session = Awaited<ReturnType<typeof loginAs>>;
type Method = 'post' | 'patch' | 'delete';

async function login(role: 'ADMIN' | 'DOSEN' | 'MAHASISWA', tag: string) {
  const user = await makeUser(SUFFIX, tag, role);
  const session = await loginAs(app, ORIGIN, user.email);
  assert.equal(session.res.status, 200, 'login gagal');
  return { user, session };
}

function write(session: Session, method: Method, path: string, body?: unknown) {
  const req = session.agent[method](`${BASE}${path}`).set('Origin', ORIGIN).set('X-CSRF-Token', session.csrf);
  return body === undefined ? req : req.send(body as object);
}
const read = (session: Session, path = '') => session.agent.get(`${BASE}${path}`);
type HttpResponse = Awaited<ReturnType<typeof read>>;

function expectError(res: HttpResponse, status: number, code: string) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, code);
}
const fields = (res: HttpResponse): string[] =>
  (res.body.error.details ?? []).map((d: { field: string }) => d.field);

// CLR-015: NIM 10 digit (Pedoman Akademik) dan NIP 18 digit (Perka BKN 22/2007).
// Rentang khusus test (NIM `3997…`, NIP lahir 1 Jan 1970) agar tidak bentrok dengan nilai fiktif seed.
let seq = Math.floor(Math.random() * 4000);
const nextNim = () => `399705${String(++seq % 10000).padStart(4, '0')}`;
const nextNip = () => `19700101199901${(seq % 2) + 1}${String(++seq % 1000).padStart(3, '0')}`;

let admin: Session, dosen: Session, mhs: Session;
let adminId: string;

before(async () => {
  await cleanup(SUFFIX);
  const a = await login('ADMIN', 'usr-admin');
  admin = a.session;
  adminId = a.user.id;
  dosen = (await login('DOSEN', 'usr-dosen')).session;
  mhs = (await login('MAHASISWA', 'usr-mhs')).session;
});
after(async () => {
  await cleanup(SUFFIX);
  await prisma.$disconnect();
});

describe('buat dan ubah akun (F11-01, F11-02)', () => {
  const nim = nextNim();

  it('membuat akun: email huruf kecil, password di-hash, respons tanpa passwordHash', async () => {
    const res = await write(admin, 'post', '', {
      name: ' Pengguna Baru ',
      email: `Baru.Satu${SUFFIX}`,
      identityNumber: nim,
      password: 'PasswordBaru1',
      role: 'MAHASISWA',
      status: 'INACTIVE', // dibuang zod
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.email, `baru.satu${SUFFIX}`);
    assert.equal(res.body.data.name, 'Pengguna Baru');
    assert.equal(res.body.data.status, 'ACTIVE');
    assert.doesNotMatch(JSON.stringify(res.body), /passwordHash/);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: res.body.data.id } });
    assert.match(row.passwordHash, /^\$2[aby]\$/);
    assert.notEqual(row.passwordHash, 'PasswordBaru1');
  });

  it('F11-02: email yang sama (beda huruf besar/kecil) -> 409 EMAIL_ALREADY_USED', async () => {
    const res = await write(admin, 'post', '', {
      name: 'Duplikat', email: `BARU.SATU${SUFFIX}`, identityNumber: nextNip(), password: 'PasswordBaru1', role: 'DOSEN',
    });
    expectError(res, 409, 'EMAIL_ALREADY_USED');
  });

  it('nomor identitas yang sama -> 400 VALIDATION_ERROR pada field identityNumber', async () => {
    const res = await write(admin, 'post', '', {
      name: 'Kembar', email: `kembar${SUFFIX}`, identityNumber: nim, password: 'PasswordBaru1', role: 'MAHASISWA',
    });
    expectError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(fields(res), ['identityNumber']);
  });

  it('validasi body: email, password pendek, role asing, nama kosong', async () => {
    const res = await write(admin, 'post', '', { name: '', email: 'bukan-email', password: 'pendek', role: 'KEPALA' });
    expectError(res, 400, 'VALIDATION_ERROR');
    for (const f of ['name', 'email', 'password', 'role']) assert.ok(fields(res).includes(f), f);
    expectError(await write(admin, 'post', '', {}), 400, 'VALIDATION_ERROR');
  });

  it('PATCH mengubah nama, email, nomor identitas; status dan passwordHash di body diabaikan', async () => {
    const { user } = await login('MAHASISWA', 'usr-patch');
    const before = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const newNim = nextNim();
    const res = await write(admin, 'patch', `/${user.id}`, {
      name: 'Nama Baru', email: `Patch.Baru${SUFFIX}`, identityNumber: ` ${newNim.slice(0, 5)} ${newNim.slice(5)} `,
      status: 'INACTIVE', passwordHash: 'x',
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.name, 'Nama Baru');
    assert.equal(res.body.data.email, `patch.baru${SUFFIX}`);
    assert.equal(res.body.data.identityNumber, newNim, 'spasi dibuang');
    assert.equal(res.body.data.status, 'ACTIVE');
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(after.passwordHash, before.passwordHash);
  });

  it('PATCH body kosong -> 400, user tidak ada -> 404, email milik akun lain -> 409', async () => {
    const { user } = await login('DOSEN', 'usr-patch2');
    expectError(await write(admin, 'patch', `/${user.id}`, {}), 400, 'VALIDATION_ERROR');
    expectError(await write(admin, 'patch', `/${randomUUID()}`, { name: 'X' }), 404, 'NOT_FOUND');
    expectError(await write(admin, 'patch', `/${user.id}`, { email: `baru.satu${SUFFIX}` }), 409, 'EMAIL_ALREADY_USED');
  });

  it('ganti password: sesi lama target dicabut, password lama gagal, password baru berhasil', async () => {
    const { user, session } = await login('MAHASISWA', 'usr-pw');
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 200);
    const res = await write(admin, 'patch', `/${user.id}`, { password: 'PasswordBaru2' });
    assert.equal(res.status, 200);
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 401);
    assert.equal((await loginAs(app, ORIGIN, user.email)).res.status, 401);
    assert.equal((await loginAs(app, ORIGIN, user.email, 'PasswordBaru2')).res.status, 200);
  });
});

describe('nomor identitas per role (CLR-015)', () => {
  const create = (role: string, identityNumber?: string | null, tag = randomUUID().slice(0, 8)) =>
    write(admin, 'post', '', {
      name: `Id ${tag}`, email: `id-${tag}${SUFFIX}`, password: 'PasswordBaru1', role,
      ...(identityNumber === undefined ? {} : { identityNumber }),
    });
  const expectIdentityError = (res: HttpResponse, pattern: RegExp) => {
    expectError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(fields(res), ['identityNumber']);
    assert.match(res.body.error.details[0].message, pattern);
  };

  it('mahasiswa: NIM wajib, 10 digit, jenjang 0-3', async () => {
    expectIdentityError(await create('MAHASISWA'), /NIM wajib/);
    expectIdentityError(await create('MAHASISWA', ''), /NIM wajib/);
    for (const bad of ['122705900', '12270590011', '4227059001', '12270A9001', 'NIM-SEED-1']) {
      expectIdentityError(await create('MAHASISWA', bad), /10 digit/);
    }
    const ok = await create('MAHASISWA', nextNim());
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
  });

  it('dosen: NIP wajib, 18 digit dengan tanggal lahir, TMT, dan jenis kelamin valid; spasi diterima', async () => {
    expectIdentityError(await create('DOSEN'), /NIP wajib/);
    expectIdentityError(await create('DOSEN', '1985031220100110'), /18 digit/);
    expectIdentityError(await create('DOSEN', '198502302010011001'), /Tanggal lahir/);
    expectIdentityError(await create('DOSEN', '198503122010131001'), /pengangkatan/);
    expectIdentityError(await create('DOSEN', '198503121980011001'), /pengangkatan/);
    expectIdentityError(await create('DOSEN', '198503122010013001'), /jenis kelamin/);
    const nip = nextNip();
    const ok = await create('DOSEN', `${nip.slice(0, 8)} ${nip.slice(8, 14)} ${nip[14]} ${nip.slice(15)}`);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.data.identityNumber, nip);
  });

  it('admin: tidak dibuat lewat aplikasi (CLR-017), dengan atau tanpa nomor identitas', async () => {
    for (const identityNumber of [undefined, nextNim()]) {
      const res = await create('ADMIN', identityNumber);
      expectError(res, 400, 'VALIDATION_ERROR');
      assert.deepEqual(fields(res), ['role']);
      assert.match(res.body.error.details[0].message, /dikelola pengelola sistem/);
    }
  });

  it('PATCH: mengosongkan NIM mahasiswa atau ganti role tanpa nomor baru ditolak', async () => {
    const created = await create('MAHASISWA', nextNim());
    const id = created.body.data.id as string;
    expectIdentityError(await write(admin, 'patch', `/${id}`, { identityNumber: '' }), /NIM wajib/);
    expectIdentityError(await write(admin, 'patch', `/${id}`, { role: 'DOSEN' }), /18 digit/);
    // Menjadikan admin ditolak lebih dulu oleh CLR-017, apa pun nomornya
    expectError(await write(admin, 'patch', `/${id}`, { role: 'ADMIN', identityNumber: null }), 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id } })).role, 'MAHASISWA');
  });

  it('akun lama tanpa nomor yang sah tetap bisa diubah nama, email, dan password-nya', async () => {
    const { user } = await login('MAHASISWA', 'id-legacy');
    await prisma.user.update({ where: { id: user.id }, data: { identityNumber: `NIM-LAMA-${randomUUID().slice(0, 6)}` } });
    const res = await write(admin, 'patch', `/${user.id}`, { name: 'Akun Lama', password: 'PasswordBaru2' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
  });
});

describe('daftar dan detail (F11-01)', () => {
  before(async () => {
    await makeUser(SUFFIX, 'lst-mhs', 'MAHASISWA');
    await makeUser(SUFFIX, 'lst-dosen', 'DOSEN');
    await makeUser(SUFFIX, 'lst-off', 'DOSEN', 'INACTIVE');
  });

  it('data dan meta di tingkat atas, tanpa passwordHash', async () => {
    const res = await read(admin, '?q=lst-&pageSize=2');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 2);
    assert.deepEqual(res.body.meta, { page: 1, pageSize: 2, totalItems: 3, totalPages: 2 });
    assert.doesNotMatch(JSON.stringify(res.body), /passwordHash/);
  });

  it('filter role, status, dan pencarian', async () => {
    const dosenOnly = await read(admin, '?q=lst-&role=DOSEN');
    assert.equal(dosenOnly.body.meta.totalItems, 2);
    const inactive = await read(admin, '?q=lst-&status=INACTIVE');
    assert.deepEqual(inactive.body.data.map((u: { name: string }) => u.name), ['lst-off']);
    const byEmail = await read(admin, `?q=LST-MHS${SUFFIX.slice(0, 6)}`);
    assert.equal(byEmail.body.meta.totalItems, 1);
  });

  it('query di luar allowlist atau tidak valid -> 400 VALIDATION_ERROR', async () => {
    for (const qs of ['?foo=1', '?role=KEPALA', '?status=X', '?pageSize=101']) {
      expectError(await read(admin, qs), 400, 'VALIDATION_ERROR');
    }
  });

  it('detail: 200, ID bukan UUID -> 400, UUID tidak ada -> 404', async () => {
    const list = await read(admin, '?q=lst-mhs');
    const id = list.body.data[0].id as string;
    const ok = await read(admin, `/${id}`);
    assert.equal(ok.status, 200);
    assert.doesNotMatch(JSON.stringify(ok.body), /passwordHash/);
    const bad = await read(admin, '/abc');
    expectError(bad, 400, 'VALIDATION_ERROR');
    assert.deepEqual(fields(bad), ['id']);
    expectError(await read(admin, `/${randomUUID()}`), 404, 'NOT_FOUND');
  });
});

describe('role dan penonaktifan (F11-03..F11-06)', () => {
  it('F11-04: admin tidak dapat menonaktifkan atau mengubah role akunnya sendiri', async () => {
    expectError(await write(admin, 'delete', `/${adminId}`), 409, 'INVALID_STATE_TRANSITION');
    expectError(await write(admin, 'patch', `/${adminId}`, { role: 'DOSEN' }), 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).role, 'ADMIN');
    // Mengirim role yang sama bukan perubahan
    assert.equal((await write(admin, 'patch', `/${adminId}`, { role: 'ADMIN' })).status, 200);
  });

  it('F11-05: role akun tanpa data akademik boleh diubah', async () => {
    const { user } = await login('MAHASISWA', 'rl-free');
    const res = await write(admin, 'patch', `/${user.id}`, { role: 'DOSEN', identityNumber: nextNip() });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.role, 'DOSEN');
  });

  it('F11-05: role akun yang sudah punya data akademik ditolak 409, role tidak berubah', async () => {
    const { user } = await login('MAHASISWA', 'rl-data');
    await makeThesis(user.id, 'Skripsi Role');
    expectError(await write(admin, 'patch', `/${user.id}`, { role: 'DOSEN' }), 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role, 'MAHASISWA');
    // Field lain tetap bisa diubah
    assert.equal((await write(admin, 'patch', `/${user.id}`, { name: 'Tetap Bisa' })).status, 200);
  });

  it('F11-03: menonaktifkan akun mencabut semua sesi dan baris tetap ada', async () => {
    const { user, session } = await login('MAHASISWA', 'off-ok');
    const res = await write(admin, 'delete', `/${user.id}`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.status, 'INACTIVE');
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 401);
    assert.equal((await loginAs(app, ORIGIN, user.email)).res.status, 401);
    assert.equal(await prisma.authSession.count({ where: { userId: user.id, revokedAt: null } }), 0);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status, 'INACTIVE');
    // Idempoten
    assert.equal((await write(admin, 'delete', `/${user.id}`)).status, 200);
    expectError(await write(admin, 'delete', `/${randomUUID()}`), 404, 'NOT_FOUND');
  });

  it('F11-06: dosen pembimbing aktif ditolak, berhasil setelah assignment ditutup', async () => {
    const { user: lecturer, session } = await login('DOSEN', 'off-dosen');
    const { user: student } = await login('MAHASISWA', 'off-dosen-mhs');
    const thesis = await makeThesis(student.id, 'Skripsi Dosen');
    const assignment = await prisma.supervisorAssignment.create({
      data: { thesisId: thesis.id, supervisorId: lecturer.id, assignedById: adminId },
    });

    expectError(await write(admin, 'delete', `/${lecturer.id}`), 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 200, 'sesi tetap aktif');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: lecturer.id } })).status, 'ACTIVE');

    await prisma.supervisorAssignment.update({ where: { id: assignment.id }, data: { endedAt: new Date() } });
    assert.equal((await write(admin, 'delete', `/${lecturer.id}`)).status, 200);
  });

  it('F11-06: dosen pada skripsi yang sudah dihentikan boleh dinonaktifkan', async () => {
    const { user: lecturer } = await login('DOSEN', 'off-dosen2');
    const { user: student } = await login('MAHASISWA', 'off-dosen2-mhs');
    const thesis = await makeThesis(student.id, 'Skripsi Dihentikan');
    await prisma.supervisorAssignment.create({
      data: { thesisId: thesis.id, supervisorId: lecturer.id, assignedById: adminId },
    });
    await prisma.thesis.update({ where: { id: thesis.id }, data: { status: 'CANCELLED' } });
    assert.equal((await write(admin, 'delete', `/${lecturer.id}`)).status, 200);
  });

  it('F11-06: dosen yang pembimbing pada skripsi COMPLETED boleh dinonaktifkan (CLR-013)', async () => {
    // Penyelesaian skripsi tidak menutup assignment, jadi yang memblokir hanya skripsi ACTIVE.
    const { user: lecturer } = await login('DOSEN', 'off-dosen3');
    const { user: student } = await login('MAHASISWA', 'off-dosen3-mhs');
    const thesis = await makeThesis(student.id, 'Skripsi Selesai');
    await prisma.supervisorAssignment.create({
      data: { thesisId: thesis.id, supervisorId: lecturer.id, assignedById: adminId },
    });
    await prisma.thesis.update({ where: { id: thesis.id }, data: { status: 'COMPLETED' } });
    assert.equal((await write(admin, 'delete', `/${lecturer.id}`)).status, 200);
    assert.equal((await write(admin, 'delete', `/${student.id}`)).status, 200, 'mahasiswa dengan skripsi COMPLETED');
  });

  it('F11-06: mahasiswa dengan skripsi ACTIVE ditolak, berhasil setelah skripsi dihentikan', async () => {
    const { user, session } = await login('MAHASISWA', 'off-mhs');
    const thesis = await makeThesis(user.id, 'Skripsi Mahasiswa');
    expectError(await write(admin, 'delete', `/${user.id}`), 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 200);
    await prisma.thesis.update({ where: { id: thesis.id }, data: { status: 'CANCELLED' } });
    assert.equal((await write(admin, 'delete', `/${user.id}`)).status, 200);
  });

  it('CLR-013: pengajuan mahasiswa yang sudah dinonaktifkan tidak dapat disetujui', async () => {
    const { user } = await login('MAHASISWA', 'off-pending');
    const submission = await prisma.titleSubmission.create({
      data: { studentId: user.id, title: 'Judul Menunggu Keputusan', status: 'UNDER_REVIEW', submittedAt: new Date() },
    });
    // Belum punya skripsi, jadi penonaktifan sah.
    assert.equal((await write(admin, 'delete', `/${user.id}`)).status, 200);

    const res = await admin.agent
      .patch(`/api/v1/title-submissions/${submission.id}/review`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', admin.csrf)
      .send({ decision: 'APPROVED' });
    expectError(res, 409, 'INVALID_STATE_TRANSITION');
    assert.equal(await prisma.thesis.count({ where: { studentId: user.id } }), 0, 'tidak ada skripsi untuk akun nonaktif');
    const after = await prisma.titleSubmission.findUniqueOrThrow({ where: { id: submission.id } });
    assert.equal(after.status, 'UNDER_REVIEW');

    // Penolakan tetap boleh agar pengajuan tidak menggantung.
    const reject = await admin.agent
      .patch(`/api/v1/title-submissions/${submission.id}/review`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', admin.csrf)
      .send({ decision: 'REJECTED', note: 'Akun mahasiswa sudah dinonaktifkan' });
    assert.equal(reject.status, 200, JSON.stringify(reject.body));
  });
});

describe('akun admin dan aktifkan kembali (CLR-017)', () => {
  it('role admin tidak dapat diberikan maupun dicabut lewat aplikasi', async () => {
    const { user: student } = await login('MAHASISWA', 'adm-promote');
    expectError(await write(admin, 'patch', `/${student.id}`, { role: 'ADMIN' }), 409, 'INVALID_STATE_TRANSITION');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: student.id } })).role, 'MAHASISWA');
  });

  it('akun admin lain tidak dapat diubah, dinonaktifkan, atau diaktifkan lewat aplikasi', async () => {
    const { user: other, session } = await login('ADMIN', 'adm-other');
    const before = await prisma.user.findUniqueOrThrow({ where: { id: other.id } });
    for (const body of [{ name: 'Diambil Alih' }, { password: 'PasswordBaru9' }, { role: 'DOSEN', identityNumber: nextNip() }]) {
      const res = await write(admin, 'patch', `/${other.id}`, body);
      expectError(res, 409, 'INVALID_STATE_TRANSITION');
      assert.match(res.body.error.message, /admin lain/);
    }
    expectError(await write(admin, 'delete', `/${other.id}`), 409, 'INVALID_STATE_TRANSITION');
    expectError(await write(admin, 'post', `/${other.id}/activate`), 409, 'INVALID_STATE_TRANSITION');
    const after = await prisma.user.findUniqueOrThrow({ where: { id: other.id } });
    assert.deepEqual(
      [after.name, after.passwordHash, after.role, after.status],
      [before.name, before.passwordHash, before.role, before.status],
    );
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 200, 'sesi admin lain tetap hidup');
  });

  it('admin tetap dapat mengubah nama, email, dan password akunnya sendiri', async () => {
    const { user, session } = await login('ADMIN', 'adm-self');
    const res = await write(session, 'patch', `/${user.id}`, {
      name: 'Admin Diperbarui', email: `adm-self-baru${SUFFIX}`, password: 'PasswordBaru3',
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.name, 'Admin Diperbarui');
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 200, 'sesi yang dipakai tetap hidup');
  });

  it('aktifkan kembali: INACTIVE -> ACTIVE, idempoten, bisa login ulang tanpa sesi lama', async () => {
    const { user, session } = await login('MAHASISWA', 'adm-reactivate');
    assert.equal((await write(admin, 'delete', `/${user.id}`)).status, 200);
    const res = await write(admin, 'post', `/${user.id}/activate`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.status, 'ACTIVE');
    assert.equal(res.body.data.passwordHash, undefined);
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 401, 'sesi lama tetap dicabut');
    assert.equal((await loginAs(app, ORIGIN, user.email)).res.status, 200);
    // Akun yang sudah aktif: 200 tanpa perubahan
    const again = await write(admin, 'post', `/${user.id}/activate`);
    assert.equal(again.status, 200);
    assert.equal(again.body.data.status, 'ACTIVE');
    expectError(await write(admin, 'post', `/${randomUUID()}/activate`), 404, 'NOT_FOUND');
    expectError(await write(admin, 'post', '/bukan-uuid/activate'), 400, 'VALIDATION_ERROR');
  });

  it('akun lama dengan nomor identitas tidak sah tetap bisa diaktifkan kembali (CLR-015)', async () => {
    const { user } = await login('MAHASISWA', 'adm-legacy');
    await prisma.user.update({
      where: { id: user.id },
      data: { identityNumber: `NIM-LAMA-${randomUUID().slice(0, 6)}`, status: 'INACTIVE' },
    });
    const res = await write(admin, 'post', `/${user.id}/activate`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.status, 'ACTIVE');
  });
});

describe('RBAC dan CSRF (F11-07)', () => {
  for (const [label, role] of [['DOSEN', () => dosen], ['MAHASISWA', () => mhs]] as const) {
    it(`${label} ditolak 403 pada semua endpoint /users`, async () => {
      const s = role();
      const id = randomUUID();
      expectError(await read(s), 403, 'FORBIDDEN');
      expectError(await read(s, `/${id}`), 403, 'FORBIDDEN');
      expectError(await write(s, 'post', '', { name: 'X', email: `x${SUFFIX}`, password: 'PasswordBaru1', role: 'ADMIN' }), 403, 'FORBIDDEN');
      expectError(await write(s, 'patch', `/${id}`, { role: 'ADMIN' }), 403, 'FORBIDDEN');
      expectError(await write(s, 'delete', `/${id}`), 403, 'FORBIDDEN');
      expectError(await write(s, 'post', `/${id}/activate`), 403, 'FORBIDDEN');
    });
  }

  it('mahasiswa tidak dapat menaikkan rolenya sendiri', async () => {
    const { user, session } = await login('MAHASISWA', 'esc');
    expectError(await write(session, 'patch', `/${user.id}`, { role: 'ADMIN' }), 403, 'FORBIDDEN');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role, 'MAHASISWA');
  });

  it('tanpa sesi 401, tanpa token CSRF 403, Origin asing 403', async () => {
    expectError(await request(app).get(BASE), 401, 'UNAUTHENTICATED');
    const noCsrf = await admin.agent.post(BASE).set('Origin', ORIGIN)
      .send({ name: 'X', email: `csrf${SUFFIX}`, password: 'PasswordBaru1', role: 'DOSEN' });
    expectError(noCsrf, 403, 'CSRF_INVALID');
    const foreign = await admin.agent.post(BASE).set('Origin', 'http://evil.example').set('X-CSRF-Token', admin.csrf)
      .send({ name: 'X', email: `evil${SUFFIX}`, password: 'PasswordBaru1', role: 'DOSEN' });
    assert.equal(foreign.status, 403);
    const { user: off } = await login('MAHASISWA', 'csrf-activate');
    await prisma.user.update({ where: { id: off.id }, data: { status: 'INACTIVE' } });
    expectError(await admin.agent.post(`${BASE}/${off.id}/activate`).set('Origin', ORIGIN), 403, 'CSRF_INVALID');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: off.id } })).status, 'INACTIVE');
    assert.equal(await prisma.user.count({ where: { email: { in: [`csrf${SUFFIX}`, `evil${SUFFIX}`] } } }), 0);
  });
});
