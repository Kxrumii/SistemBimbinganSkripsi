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
  it('tanpa Origin -> 403', async () => {
    const res = await request(app).post(`${BASE}/login`).send({ email: EMAIL, password: PASSWORD });
    assert.equal(res.status, 403);
  });
  it('input tidak valid -> 400', async () => {
    const res = await request(app).post(`${BASE}/login`).set('Origin', ORIGIN).send({ email: 'bukan-email' });
    assert.equal(res.status, 400);
  });
});

describe('Sesi, CSRF, dan logout', () => {
  it('endpoint privat tanpa sesi -> 401', async () => {
    assert.equal((await request(app).get(`${BASE}/me`)).status, 401);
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