import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import { asyncHandler, createAuthMiddlewares, requireRole } from '../../middlewares/auth.js';
import { createErrorHandler } from '../../middlewares/errorHandler.js';
import { createAuthRouter } from '../../modules/auth/auth.route.js';
import { AppError } from '../../utils/appError.js';
import { sendOk } from '../../utils/response.js';
import { thesisScope } from '../../utils/scope.js';
import { cleanup, loginAs, makeThesis, makeUser } from './auth-helpers.js';
import request from 'supertest';

const SUFFIX = '@sbs05rbac.test.example.test';
const config = loadEnv();
const prisma = getPrismaClient();
const { authenticate } = createAuthMiddlewares(config);

// App mini khusus test: dua route probe memakai middleware dan helper scope asli
const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/v1/auth', createAuthRouter(config));
app.get('/probe/admin', authenticate, requireRole('ADMIN'), (_req, res) => sendOk(res, { ok: true }));
app.get('/probe/theses/:id', authenticate, asyncHandler(async (req, res) => {
  const t = await prisma.thesis.findFirst({
    where: { id: req.params.id, ...thesisScope(req.auth!.user) },
  });
  if (!t) throw new AppError(404, 'THESIS_NOT_FOUND', 'Skripsi tidak ditemukan');
  sendOk(res, { id: t.id });
}));
app.use(createErrorHandler(config.nodeEnv));

let admin: { id: string }, dosenA: { id: string }, mhsA: { id: string }, mhsB: { id: string };
let thesisA: { id: string }, thesisB: { id: string };
let assignmentId: string;

const get = async (tag: string, path: string) => {
  const { agent } = await loginAs(app, config.clientOrigin, `${tag}${SUFFIX}`);
  return agent.get(path);
};

before(async () => {
  await cleanup(SUFFIX);
  admin = await makeUser(SUFFIX, 'rb-admin', 'ADMIN');
  dosenA = await makeUser(SUFFIX, 'rb-dosena', 'DOSEN');
  await makeUser(SUFFIX, 'rb-dosenb', 'DOSEN');
  mhsA = await makeUser(SUFFIX, 'rb-mhsa', 'MAHASISWA');
  mhsB = await makeUser(SUFFIX, 'rb-mhsb', 'MAHASISWA');
  thesisA = await makeThesis(mhsA.id, 'Skripsi A');
  thesisB = await makeThesis(mhsB.id, 'Skripsi B');
  const a = await prisma.supervisorAssignment.create({
    data: { thesisId: thesisA.id, supervisorId: dosenA.id, assignedById: admin.id },
  });
  assignmentId = a.id;
});
after(async () => {
  await cleanup(SUFFIX);
  await prisma.$disconnect();
});

describe('Role check (RBAC)', () => {
  it('tanpa sesi -> 401', async () => {
    assert.equal((await request(app).get('/probe/admin')).status, 401);
  });
  it('MAHASISWA ke endpoint ADMIN -> 403', async () => {
    assert.equal((await get('rb-mhsa', '/probe/admin')).status, 403);
  });
  it('DOSEN ke endpoint ADMIN -> 403', async () => {
    assert.equal((await get('rb-dosena', '/probe/admin')).status, 403);
  });
  it('ADMIN ke endpoint ADMIN -> 200', async () => {
    assert.equal((await get('rb-admin', '/probe/admin')).status, 200);
  });
});

describe('Ownership dan simulasi IDOR', () => {
  it('mahasiswa A membuka skripsinya sendiri -> 200', async () => {
    assert.equal((await get('rb-mhsa', `/probe/theses/${thesisA.id}`)).status, 200);
  });
  it('mahasiswa A membuka skripsi mahasiswa B -> 404', async () => {
    assert.equal((await get('rb-mhsa', `/probe/theses/${thesisB.id}`)).status, 404);
  });
  it('dosen pembimbing aktif membuka skripsi bimbingannya -> 200', async () => {
    assert.equal((await get('rb-dosena', `/probe/theses/${thesisA.id}`)).status, 200);
  });
  it('dosen lain tanpa assignment (lintas dosen) -> 404', async () => {
    assert.equal((await get('rb-dosenb', `/probe/theses/${thesisA.id}`)).status, 404);
  });
  it('admin membuka skripsi mana pun -> 200', async () => {
    assert.equal((await get('rb-admin', `/probe/theses/${thesisB.id}`)).status, 200);
  });
  it('mantan pembimbing setelah assignment ditutup -> 404', async () => {
    await prisma.supervisorAssignment.update({
      where: { id: assignmentId }, data: { endedAt: new Date() },
    });
    assert.equal((await get('rb-dosena', `/probe/theses/${thesisA.id}`)).status, 404);
  });
});