import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { AdminCliError, runAdminCommand, setAdminStatusTx } from '../../database/adminAccount.js';
import { getPrismaClient } from '../../database/prisma.js';
import { cleanup, loginAs, makeUser } from './auth-helpers.js';

const config = loadEnv();
const app = createApp(config);
const ORIGIN = config.clientOrigin;
const SUFFIX = '@sbs13adm.test.example.test';
const prisma = getPrismaClient();
const stdin = (value: string) => async () => `${value}\n`;

before(() => cleanup(SUFFIX));
after(() => cleanup(SUFFIX));

describe('CLI admin:upsert (CLR-017)', () => {
  it('membuat akun admin baru yang bisa login, tanpa nomor identitas', async () => {
    const email = `baru${SUFFIX}`;
    const out = await runAdminCommand(prisma, { action: 'upsert', email, name: 'Admin Baru' }, stdin('PasswordAdmin1'));
    assert.match(out, /dibuat/);
    assert.doesNotMatch(out, /PasswordAdmin1/);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    assert.deepEqual([user.role, user.status, user.identityNumber], ['ADMIN', 'ACTIVE', null]);
    assert.notEqual(user.passwordHash, 'PasswordAdmin1');
    assert.equal((await loginAs(app, ORIGIN, email, 'PasswordAdmin1')).res.status, 200);
  });

  it('akun baru tanpa --name ditolak', async () => {
    await assert.rejects(
      runAdminCommand(prisma, { action: 'upsert', email: `tanpanama${SUFFIX}` }, stdin('PasswordAdmin1')),
      /--name/,
    );
    assert.equal(await prisma.user.count({ where: { email: `tanpanama${SUFFIX}` } }), 0);
  });

  it('mengganti password admin yang ada mencabut semua sesinya', async () => {
    const admin = await makeUser(SUFFIX, 'reset', 'ADMIN');
    const session = await loginAs(app, ORIGIN, admin.email);
    assert.equal(session.res.status, 200);
    const out = await runAdminCommand(prisma, { action: 'upsert', email: admin.email }, stdin('PasswordAdmin2'));
    assert.match(out, /1 sesi dicabut/);
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 401);
    assert.equal((await loginAs(app, ORIGIN, admin.email)).res.status, 401, 'password lama ditolak');
    assert.equal((await loginAs(app, ORIGIN, admin.email, 'PasswordAdmin2')).res.status, 200);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).name, 'reset', 'nama tetap');
  });

  it('email milik dosen atau mahasiswa ditolak dan akunnya tidak berubah', async () => {
    const student = await makeUser(SUFFIX, 'mhs', 'MAHASISWA');
    await assert.rejects(
      runAdminCommand(prisma, { action: 'upsert', email: student.email, name: 'X' }, stdin('PasswordAdmin3')),
      /dosen atau mahasiswa/,
    );
    await assert.rejects(runAdminCommand(prisma, { action: 'deactivate', email: student.email }, stdin('')), AdminCliError);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
    assert.deepEqual([after.role, after.status, after.passwordHash], ['MAHASISWA', 'ACTIVE', student.passwordHash]);
  });

  it('password pendek dari stdin ditolak sebelum menyentuh database', async () => {
    await assert.rejects(
      runAdminCommand(prisma, { action: 'upsert', email: `pendek${SUFFIX}`, name: 'X' }, stdin('pendek')),
      /minimal 8/,
    );
    assert.equal(await prisma.user.count({ where: { email: `pendek${SUFFIX}` } }), 0);
  });

  it('menonaktifkan dan mengaktifkan kembali admin; sesi dicabut saat nonaktif', async () => {
    const admin = await makeUser(SUFFIX, 'status', 'ADMIN');
    const session = await loginAs(app, ORIGIN, admin.email);
    assert.match(await runAdminCommand(prisma, { action: 'deactivate', email: admin.email }, stdin('')), /dinonaktifkan/);
    assert.equal((await session.agent.get('/api/v1/auth/me')).status, 401);
    assert.equal((await loginAs(app, ORIGIN, admin.email)).res.status, 401);
    assert.match(await runAdminCommand(prisma, { action: 'deactivate', email: admin.email }, stdin('')), /sudah nonaktif/);
    assert.match(await runAdminCommand(prisma, { action: 'activate', email: admin.email }, stdin('')), /diaktifkan kembali/);
    assert.equal((await loginAs(app, ORIGIN, admin.email)).res.status, 200);
    await assert.rejects(runAdminCommand(prisma, { action: 'activate', email: `tidakada${SUFFIX}` }, stdin('')), /tidak ditemukan/);
  });

  it('admin aktif terakhir tidak dapat dinonaktifkan', async () => {
    const admin = await makeUser(SUFFIX, 'terakhir', 'ADMIN');
    // Simulasi di transaksi yang dibatalkan: admin lain dibuat nonaktif sementara.
    const rollback = new Error('rollback');
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await tx.user.updateMany({ where: { role: 'ADMIN', status: 'ACTIVE', NOT: { id: admin.id } }, data: { status: 'INACTIVE' } });
        await assert.rejects(setAdminStatusTx(tx, admin.email, 'INACTIVE'), /aktif terakhir/);
        throw rollback;
      }),
      (err) => err === rollback,
    );
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).status, 'ACTIVE');
    assert.ok((await prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE', NOT: { email: { endsWith: SUFFIX } } } })) > 0);
  });
});
