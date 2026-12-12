import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import { PASSWORD, cleanup, loginAs, makeUser } from './auth-helpers.js';

const SUFFIX = '@sbs05.test.example.test';
const config = loadEnv();
const app = createApp(config);
const ORIGIN = config.clientOrigin;
const BASE = '/api/v1/auth';
const EMAIL = `auth-admin${SUFFIX}`;
const cookiesOf = (r: request.Response) => (r.headers['set-cookie'] ?? []) as unknown as string[];

before(async () => {
  await cleanup(SUFFIX);
  await makeUser(SUFFIX, 'auth-admin', 'ADMIN');
  await makeUser(SUFFIX, 'auth-nonaktif', 'MAHASISWA', 'INACTIVE');
  await makeUser(SUFFIX, 'auth-dosen', 'DOSEN');
  await makeUser(SUFFIX, 'auth-mhs', 'MAHASISWA');
});
after(async () => {
  await cleanup(SUFFIX);
  await getPrismaClient().$disconnect();
});

describe('Login', () => {
  it('sukses: cookie HttpOnly + SameSite=Lax, tanpa Secure di development/test, tanpa passwordHash', async () => {
    const { res } = await loginAs(app, ORIGIN, EMAIL);
    assert.equal(res.status, 200);
    const cookie = cookiesOf(res)[0];
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.doesNotMatch(cookie, /Secure/i);
    assert.doesNotMatch(JSON.stringify(res.body), /passwordHash/);
  });
  it('ketiga role dapat login dengan role yang benar di response dan /auth/me', async () => {
    for (const [tag, role] of [['auth-admin', 'ADMIN'], ['auth-dosen', 'DOSEN'], ['auth-mhs', 'MAHASISWA']]) {
      const { agent, res } = await loginAs(app, ORIGIN, `${tag}${SUFFIX}`);
      assert.equal(res.status, 200, tag);
      assert.equal(res.body.data.user.role, role, tag);
      const me = await agent.get(`${BASE}/me`);
      assert.equal(me.status, 200, tag);
      assert.equal(me.body.data.user.role, role, tag);
    }
  });
  it('login dan /auth/me memuat identityNumber untuk panel profil (CLR-015)', async () => {
    const prisma = getPrismaClient();
    await prisma.user.update({ where: { email: `auth-mhs${SUFFIX}` }, data: { identityNumber: '3997058777' } });
    const { agent, res } = await loginAs(app, ORIGIN, `auth-mhs${SUFFIX}`);
    assert.equal(res.body.data.user.identityNumber, '3997058777');
    const me = await agent.get(`${BASE}/me`);
    assert.equal(me.body.data.user.identityNumber, '3997058777');
    const admin = await loginAs(app, ORIGIN, `auth-admin${SUFFIX}`);
    assert.equal(admin.res.body.data.user.identityNumber, null);
  });
  it('mode production: cookie ber-Secure', async () => {
    const prodApp = createApp({ ...config, nodeEnv: 'production' });
    const res = await request(prodApp).post(`${BASE}/login`).set('Origin', ORIGIN)
      .send({ email: EMAIL, password: PASSWORD });
    assert.equal(res.status, 200);
    assert.match(cookiesOf(res)[0], /Secure/i);
    assert.match(cookiesOf(res)[0], /HttpOnly/i);
  });
  it('password salah -> 401', async () => {
    assert.equal((await loginAs(app, ORIGIN, EMAIL, 'salah')).res.status, 401);
  });
  it('email tidak terdaftar -> 401', async () => {
    assert.equal((await loginAs(app, ORIGIN, `tidakada${SUFFIX}`)).res.status, 401);
  });
  it('akun INACTIVE -> 401', async () => {
    assert.equal((await loginAs(app, ORIGIN, `auth-nonaktif${SUFFIX}`)).res.status, 401);
  });
  it('password salah -> kode INVALID_CREDENTIALS sesuai kontrak', async () => {
    const { res } = await loginAs(app, ORIGIN, EMAIL, 'salah');
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });
  it('tanpa Origin -> 403 CSRF_INVALID', async () => {
    const res = await request(app).post(`${BASE}/login`).send({ email: EMAIL, password: PASSWORD });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_INVALID');
  });
  it('input tidak valid -> 400 VALIDATION_ERROR dengan details per field', async () => {
    const res = await request(app).post(`${BASE}/login`).set('Origin', ORIGIN).send({ email: 'bukan-email' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    const fields = (res.body.error.details as Array<{ field: string; message: string }>).map((d) => d.field);
    assert.ok(fields.includes('email'));
    assert.ok(fields.includes('password'));
    assert.doesNotMatch(JSON.stringify(res.body), /bukan-email/);
  });
});

describe('Sesi, CSRF, dan logout', () => {
  it('endpoint privat tanpa sesi -> 401 UNAUTHENTICATED', async () => {
    const res = await request(app).get(`${BASE}/me`);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  });
  it('cookie sesi palsu -> 401 UNAUTHENTICATED', async () => {
    const res = await request(app).get(`${BASE}/me`).set('Cookie', 'sbs_session=bukan.jwt.valid');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  });
  it('GET /auth/csrf dengan sesi aktif -> token yang sama dengan login', async () => {
    const { agent, csrf } = await loginAs(app, ORIGIN, EMAIL);
    const res = await agent.get(`${BASE}/csrf`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.csrfToken, csrf);
  });
  it('GET /auth/csrf tanpa sesi -> 401', async () => {
    assert.equal((await request(app).get(`${BASE}/csrf`)).status, 401);
  });
  it('sesi kedaluwarsa -> 401 UNAUTHENTICATED', async () => {
    const user = await makeUser(SUFFIX, 'auth-kedaluwarsa', 'MAHASISWA');
    const { agent } = await loginAs(app, ORIGIN, `auth-kedaluwarsa${SUFFIX}`);
    assert.equal((await agent.get(`${BASE}/me`)).status, 200);
    await getPrismaClient().authSession.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await agent.get(`${BASE}/me`);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  });
  it('akun dinonaktifkan saat sesi masih aktif -> 401', async () => {
    const email = `auth-dinonaktifkan${SUFFIX}`;
    await makeUser(SUFFIX, 'auth-dinonaktifkan', 'DOSEN');
    const { agent } = await loginAs(app, ORIGIN, email);
    assert.equal((await agent.get(`${BASE}/me`)).status, 200);
    await getPrismaClient().user.update({ where: { email }, data: { status: 'INACTIVE' } });
    assert.equal((await agent.get(`${BASE}/me`)).status, 401);
  });
  it('/me dengan sesi aktif -> 200 dan tanpa passwordHash', async () => {
    const { agent } = await loginAs(app, ORIGIN, EMAIL);
    const res = await agent.get(`${BASE}/me`);
    assert.equal(res.status, 200);
    assert.doesNotMatch(JSON.stringify(res.body), /passwordHash/);
  });
  it('logout tanpa token CSRF -> 403', async () => {
    const { agent } = await loginAs(app, ORIGIN, EMAIL);
    assert.equal((await agent.post(`${BASE}/logout`).set('Origin', ORIGIN)).status, 403);
  });
  it('logout dengan token CSRF salah -> 403', async () => {
    const { agent } = await loginAs(app, ORIGIN, EMAIL);
    const res = await agent.post(`${BASE}/logout`).set('Origin', ORIGIN).set('x-csrf-token', 'salah');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_INVALID');
  });
  it('logout dengan Origin asing -> 403', async () => {
    const { agent, csrf } = await loginAs(app, ORIGIN, EMAIL);
    const res = await agent.post(`${BASE}/logout`).set('Origin', 'http://evil.com').set('x-csrf-token', csrf);
    assert.equal(res.status, 403);
  });
  it('logout sah -> 200 dan cookie dibersihkan', async () => {
    const { agent, csrf } = await loginAs(app, ORIGIN, EMAIL);
    const res = await agent.post(`${BASE}/logout`).set('Origin', ORIGIN).set('x-csrf-token', csrf);
    assert.equal(res.status, 200);
    assert.match(cookiesOf(res)[0], /sbs_session=;/);
  });
  it('replay token lama setelah logout -> 401 (session revocation)', async () => {
    const { res: login, csrf } = await loginAs(app, ORIGIN, EMAIL);
    const cookie = cookiesOf(login);
    const out = await request(app).post(`${BASE}/logout`).set('Cookie', cookie)
      .set('Origin', ORIGIN).set('x-csrf-token', csrf);
    assert.equal(out.status, 200);
    assert.equal((await request(app).get(`${BASE}/me`).set('Cookie', cookie)).status, 401);
  });
});