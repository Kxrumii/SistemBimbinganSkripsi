import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { getPrismaClient } from '../../database/prisma.js';
import {
  cleanup,
  loginAs,
  makeThesis,
  makeUser,
} from './auth-helpers.js';
import {
  DOCX_MIME,
  createDocmBuffer,
  createDocxBuffer,
  createPdfBuffer,
  createPlainZipBuffer,
  createTruncatedPdfBuffer,
} from '../revision-fixtures.js';

const prisma = getPrismaClient();
const suffix = `.sbs09-${randomUUID()}@test.example.test`;
const ORIGIN = loadEnv().clientOrigin;
const BASE = '/api/v1';

const PDF = createPdfBuffer();
const DOCX = createDocxBuffer();

let uploadDir = '';
let app: ReturnType<typeof createApp>;
let student: Awaited<ReturnType<typeof makeUser>>;
let otherStudent: Awaited<ReturnType<typeof makeUser>>;
let concurrentStudent: Awaited<ReturnType<typeof makeUser>>;
let completedStudent: Awaited<ReturnType<typeof makeUser>>;
let cancelledStudent: Awaited<ReturnType<typeof makeUser>>;
let concurrentSession: Awaited<ReturnType<typeof loginAs>>;
let completedSession: Awaited<ReturnType<typeof loginAs>>;
let cancelledSession: Awaited<ReturnType<typeof loginAs>>;
let admin: Awaited<ReturnType<typeof makeUser>>;
let supervisor: Awaited<ReturnType<typeof makeUser>>;
let studentSession: Awaited<ReturnType<typeof loginAs>>;
let supervisorSession: Awaited<ReturnType<typeof loginAs>>;
let adminSession: Awaited<ReturnType<typeof loginAs>>;
let otherSession: Awaited<ReturnType<typeof loginAs>>;
let thesisId = '';
let concurrentThesisId = '';

async function assignSupervisor(id: string) {
  await prisma.supervisorAssignment.create({
    data: {
      thesisId: id,
      supervisorId: supervisor.id,
      assignedById: admin.id,
    },
  });
}

async function upload(
  id: string,
  session: typeof studentSession,
  buffer: Buffer,
  filename: string,
  contentType: string,
  fields: Record<string, string> = {},
) {
  let req = session.agent
    .post(`${BASE}/theses/${id}/revisions`)
    .set('Origin', ORIGIN)
    .set('X-CSRF-Token', session.csrf);

  for (const [key, value] of Object.entries(fields)) {
    req = req.field(key, value);
  }

  return req.attach('file', buffer, {
    filename,
    contentType,
  });
}

before(async () => {
  uploadDir =
    process.env.SBS09_KEEP_PERSISTENCE_FIXTURE === '1'
      ? path.join(os.tmpdir(), 'sbs09-persistence-files')
      : await fs.mkdtemp(path.join(os.tmpdir(), 'sbs09-http-'));
  await fs.mkdir(uploadDir, { recursive: true });
  const config = { ...loadEnv(), uploadDir };
  app = createApp(config);

  admin = await makeUser(suffix, 'admin-sbs09', 'ADMIN');
  supervisor = await makeUser(suffix, 'dosen-sbs09', 'DOSEN');
  student = await makeUser(suffix, 'mhs-sbs09', 'MAHASISWA');
  otherStudent = await makeUser(suffix, 'mhs-lain-sbs09', 'MAHASISWA');
  concurrentStudent = await makeUser(suffix, 'mhs-bersamaan-sbs09', 'MAHASISWA');
  completedStudent = await makeUser(suffix, 'mhs-selesai-sbs09', 'MAHASISWA');
  cancelledStudent = await makeUser(suffix, 'mhs-batal-sbs09', 'MAHASISWA');

  const thesis = await makeThesis(student.id, 'Skripsi Integrasi Revisi SBS-09');
  thesisId = thesis.id;
  await assignSupervisor(thesisId);

  const concurrentThesis = await makeThesis(
    concurrentStudent.id,
    'Skripsi Uji Upload Bersamaan SBS-09',
  );
  concurrentThesisId = concurrentThesis.id;
  await assignSupervisor(concurrentThesisId);

  studentSession = await loginAs(app, ORIGIN, student.email);
  concurrentSession = await loginAs(app, ORIGIN, concurrentStudent.email);
  completedSession = await loginAs(app, ORIGIN, completedStudent.email);
  cancelledSession = await loginAs(app, ORIGIN, cancelledStudent.email);
  otherSession = await loginAs(app, ORIGIN, otherStudent.email);
  supervisorSession = await loginAs(app, ORIGIN, supervisor.email);
  adminSession = await loginAs(app, ORIGIN, admin.email);

  assert.equal(studentSession.res.status, 200, 'Login mahasiswa harus berhasil');
  assert.equal(otherSession.res.status, 200, 'Login mahasiswa lain harus berhasil');
  assert.ok(studentSession.csrf, 'Token CSRF mahasiswa harus tersedia');
});

after(async () => {
  if (process.env.SBS09_KEEP_PERSISTENCE_FIXTURE !== '1') {
    await cleanup(suffix);
    if (uploadDir) {
      await fs.rm(uploadDir, { recursive: true, force: true });
    }
  }
});

describe('SBS-09 HTTP integration PostgreSQL', () => {
  it('F5-01 dan RBAC-06/09: menerima PDF dan DOCX, menaikkan versi, dan tidak membocorkan nama penyimpanan', async () => {
    const first = await upload(
      thesisId,
      studentSession,
      PDF,
      'revisi-bab-1.pdf',
      'application/pdf',
      {
        summaryOfChanges: 'Perbaikan Bab 1',
        studentId: otherStudent.id,
        authorId: otherStudent.id,
        versionNumber: '99',
        thesisId: concurrentThesisId,
      },
    );

    assert.equal(first.status, 201, JSON.stringify(first.body));
    // versionNumber dan thesisId dari body diabaikan (RBAC-06).
    assert.equal(first.body.data.versionNumber, 1);
    assert.equal(first.body.data.thesisId, thesisId);
    assert.equal(await prisma.revision.count({ where: { thesisId: concurrentThesisId } }), 0);
    assert.equal(first.body.data.uploadedById, student.id);
    assert.equal(first.body.data.summaryOfChanges, 'Perbaikan Bab 1');
    assert.equal('storedFileName' in first.body.data, false);
    assert.equal(JSON.stringify(first.body).includes(uploadDir), false);

    const second = await upload(
      thesisId,
      studentSession,
      DOCX,
      'revisi-bab-2.docx',
      DOCX_MIME,
    );

    assert.equal(second.status, 201, JSON.stringify(second.body));
    assert.equal(second.body.data.versionNumber, 2);
    assert.equal('storedFileName' in second.body.data, false);

    const records = await prisma.revision.findMany({
      where: { thesisId },
      orderBy: { versionNumber: 'asc' },
    });
    assert.deepEqual(
      records.map((record) => record.versionNumber),
      [1, 2],
    );
    assert.ok(records.every((record) => record.uploadedById === student.id));

    const history = await prisma.thesisStageHistory.findMany({
      where: { thesisId, sourceEvent: 'FIRST_REVISION_UPLOADED' },
    });
    assert.equal(history.length, 1);
  });

  it('F5-01: mahasiswa pemilik dapat mengunduh berkas revisinya', async () => {
    const revision = await prisma.revision.findFirst({
      where: { thesisId, versionNumber: 1 },
    });

    assert.ok(revision, 'Revisi pertama harus tersedia');

    const response = await studentSession.agent
      .get(`${BASE}/revisions/${revision.id}/download`)
      .set('Origin', ORIGIN);

    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.match(response.headers['content-type'] ?? '', /pdf/i);
  });
  it('F5-02: menerima berkas tepat 10 MiB', async () => {
    const exactSize = createPdfBuffer(10 * 1024 * 1024);

    const response = await upload(
      thesisId,
      studentSession,
      exactSize,
      'tepat-10-mib.pdf',
      'application/pdf',
    );

    assert.equal(response.status, 201, JSON.stringify(response.body));
    assert.equal(response.body.data.fileSizeBytes, 10 * 1024 * 1024);
  });

  it('F5-03: menolak berkas 10 MiB + 1 byte dengan 413 FILE_TOO_LARGE', async () => {
    const oversized = createPdfBuffer(10 * 1024 * 1024 + 1);

    const response = await upload(
      thesisId,
      studentSession,
      oversized,
      'terlalu-besar.pdf',
      'application/pdf',
    );

    assert.equal(response.status, 413, JSON.stringify(response.body));
    assert.equal(response.body.error?.code, 'FILE_TOO_LARGE');
  });

  it('F5-04: menolak signature PDF palsu dengan 415 UNSUPPORTED_FILE_TYPE', async () => {
    const response = await upload(
      thesisId,
      studentSession,
      Buffer.from('INI BUKAN BERKAS PDF'),
      'palsu.pdf',
      'application/pdf',
    );

    assert.equal(response.status, 415, JSON.stringify(response.body));
    assert.equal(response.body.error?.code, 'UNSUPPORTED_FILE_TYPE');
  });

  it('F5-07: membersihkan file ketika insert database gagal setelah file ditulis', async () => {
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION sbs09_fail_revision_insert()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF NEW."originalFileName" = 'force-db-failure.pdf' THEN
          RAISE EXCEPTION 'SBS09_TEST_DB_FAILURE';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER sbs09_fail_revision_insert_trigger
      BEFORE INSERT ON "Revision"
      FOR EACH ROW
      EXECUTE FUNCTION sbs09_fail_revision_insert();
    `);

    try {
      const before = await fs.readdir(uploadDir);

      const response = await upload(
        thesisId,
        studentSession,
        PDF,
        'force-db-failure.pdf',
        'application/pdf',
      );

      assert.equal(response.status, 500, JSON.stringify(response.body));

      const after = await fs.readdir(uploadDir);
      assert.deepEqual(after.sort(), before.sort(), 'File hasil upload yang gagal harus dibersihkan');

      const failedRevision = await prisma.revision.count({
        where: { thesisId, originalFileName: 'force-db-failure.pdf' },
      });
      assert.equal(failedRevision, 0);
    } finally {
      await prisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS sbs09_fail_revision_insert_trigger ON "Revision"',
      );
      await prisma.$executeRawUnsafe(
        'DROP FUNCTION IF EXISTS sbs09_fail_revision_insert()',
      );
    }
  });
  it('F5-05: dua upload bersamaan memperoleh nomor versi unik dan berurutan', async () => {
    const results = await Promise.all([
      upload(
        concurrentThesisId,
        concurrentSession,
        PDF,
        'bersamaan-a.pdf',
        'application/pdf',
      ),
      upload(
        concurrentThesisId,
        concurrentSession,
        PDF,
        'bersamaan-b.pdf',
        'application/pdf',
      ),
    ]);

    assert.deepEqual(
      results.map((result) => result.status).sort(),
      [201, 201],
    );

    const records = await prisma.revision.findMany({
      where: { thesisId: concurrentThesisId },
      orderBy: { versionNumber: 'asc' },
    });

    assert.deepEqual(
      records.map((record) => record.versionNumber),
      [1, 2],
    );
  });

  it('F5-06 dan RBAC-07: pengguna di luar cakupan mendapat 404 saat mengakses riwayat dan download', async () => {
    const records = await prisma.revision.findMany({
      where: { thesisId },
      orderBy: { versionNumber: 'asc' },
    });
    assert.ok(records.length > 0);

    const history = await otherSession.agent
      .get(`${BASE}/theses/${thesisId}/revisions`)
      .set('Origin', ORIGIN);

    assert.equal(history.status, 404, JSON.stringify(history.body));

    const download = await otherSession.agent
      .get(`${BASE}/revisions/${records[0]!.id}/download`)
      .set('Origin', ORIGIN);

    assert.equal(download.status, 404, JSON.stringify(download.body));
  });

  it('RBAC-08: menolak upload ketika skripsi berstatus COMPLETED atau CANCELLED', async () => {
    const filesBefore = (await fs.readdir(uploadDir)).sort();
    const completed = await makeThesis(completedStudent.id, 'Skripsi Selesai SBS-09');
    await assignSupervisor(completed.id);
    await prisma.thesis.update({
      where: { id: completed.id },
      data: { status: 'COMPLETED' },
    });

    const completedResponse = await upload(
      completed.id,
      completedSession,
      PDF,
      'completed.pdf',
      'application/pdf',
    );
    assert.equal(completedResponse.status, 409, JSON.stringify(completedResponse.body));
    assert.equal(completedResponse.body.error?.code, 'THESIS_COMPLETED');

    const cancelled = await makeThesis(cancelledStudent.id, 'Skripsi Batal SBS-09');
    await assignSupervisor(cancelled.id);
    await prisma.thesis.update({
      where: { id: cancelled.id },
      data: { status: 'CANCELLED' },
    });

    const cancelledResponse = await upload(
      cancelled.id,
      cancelledSession,
      PDF,
      'cancelled.pdf',
      'application/pdf',
    );
    assert.equal(cancelledResponse.status, 409, JSON.stringify(cancelledResponse.body));
    assert.equal(cancelledResponse.body.error?.code, 'THESIS_CANCELLED');
    assert.equal(
      await prisma.revision.count({ where: { thesisId: { in: [completed.id, cancelled.id] } } }),
      0,
    );
    assert.deepEqual((await fs.readdir(uploadDir)).sort(), filesBefore, 'Tidak boleh ada berkas tertinggal');
  });

  it('F5-01: tahap maju ke REVISION_IN_PROGRESS sekali dengan satu histori (CLR-002)', async () => {
    const thesis = await prisma.thesis.findUniqueOrThrow({
      where: { id: thesisId },
      select: { currentStage: true },
    });
    assert.equal(thesis.currentStage, 'REVISION_IN_PROGRESS');
    assert.equal(
      await prisma.thesisStageHistory.count({
        where: { thesisId, sourceEvent: 'FIRST_REVISION_UPLOADED' },
      }),
      1,
    );
    assert.equal(
      await prisma.thesisStageHistory.count({ where: { thesisId, stage: 'REVISION_IN_PROGRESS' } }),
      1,
      'Upload berikutnya tidak menambah histori tahap',
    );
  });

  it('F5-01: dosen pembimbing aktif dan ADMIN dapat membaca daftar dan mengunduh', async () => {
    const latest = await prisma.revision.findFirstOrThrow({
      where: { thesisId },
      orderBy: { versionNumber: 'desc' },
    });

    for (const session of [supervisorSession, adminSession]) {
      const list = await session.agent.get(`${BASE}/theses/${thesisId}/revisions?page=1&pageSize=2`);
      assert.equal(list.status, 200, JSON.stringify(list.body));
      assert.equal(list.body.meta.page, 1);
      assert.equal(list.body.meta.pageSize, 2);
      assert.ok(list.body.meta.totalItems >= 2);
      assert.equal(list.body.data.length, 2);
      assert.equal(list.body.data[0].versionNumber, latest.versionNumber, 'Urut dari versi terbaru');
      assert.ok(list.body.data.every((item: Record<string, unknown>) => !('storedFileName' in item)));

      const download = await session.agent.get(`${BASE}/revisions/${latest.id}/download`);
      assert.equal(download.status, 200);
      assert.match(String(download.headers['content-disposition']), /^attachment; /);
    }
  });

  it('daftar revisi memakai filter from/to dan menolak query di luar allowlist', async () => {
    const future = await studentSession.agent.get(
      `${BASE}/theses/${thesisId}/revisions?from=2099-01-01T00:00:00.000Z`,
    );
    assert.equal(future.status, 200);
    assert.equal(future.body.meta.totalItems, 0);

    // `to` tanggal saja mencakup unggahan hari itu juga (inklusif satu hari penuh UTC).
    const today = new Date().toISOString().slice(0, 10);
    const sameDay = await studentSession.agent.get(
      `${BASE}/theses/${thesisId}/revisions?from=${today}&to=${today}`,
    );
    assert.equal(sameDay.status, 200);
    assert.ok(sameDay.body.meta.totalItems > 0, 'Unggahan hari ini termasuk dalam to=hari ini');

    const reversed = await studentSession.agent.get(
      `${BASE}/theses/${thesisId}/revisions?from=2026-12-10T00:00:00.000Z&to=2026-12-01T00:00:00.000Z`,
    );
    assert.equal(reversed.status, 400);
    assert.equal(reversed.body.error.details[0].field, 'from');

    const unknown = await studentSession.agent.get(`${BASE}/theses/${thesisId}/revisions?versionNumber=1`);
    assert.equal(unknown.status, 400);
    assert.equal(unknown.body.error.details[0].field, 'versionNumber');
  });

  it('ID bukan UUID dibalas 400 VALIDATION_ERROR dengan details di ketiga endpoint', async () => {
    const list = await studentSession.agent.get(`${BASE}/theses/bukan-uuid/revisions`);
    const download = await studentSession.agent.get(`${BASE}/revisions/bukan-uuid/download`);
    const created = await upload('bukan-uuid', studentSession, PDF, 'x.pdf', 'application/pdf');

    for (const response of [list, download, created]) {
      assert.equal(response.status, 400, JSON.stringify(response.body));
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.equal(response.body.error.details[0].field, 'id');
    }
  });

  it('berkas tidak ada atau 0 byte dibalas 400 VALIDATION_ERROR pada field file', async () => {
    const noFile = await studentSession.agent
      .post(`${BASE}/theses/${thesisId}/revisions`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', studentSession.csrf)
      .field('summaryOfChanges', 'Tanpa berkas');
    const empty = await upload(thesisId, studentSession, Buffer.alloc(0), 'kosong.pdf', 'application/pdf');

    for (const response of [noFile, empty]) {
      assert.equal(response.status, 400, JSON.stringify(response.body));
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.equal(response.body.error.details[0].field, 'file');
    }
  });

  it('F5-04: ZIP biasa, DOCM, PDF terpotong, ekstensi, dan MIME di luar allowlist dibalas 415', async () => {
    const countBefore = await prisma.revision.count({ where: { thesisId } });
    const cases: Array<[Buffer, string, string]> = [
      [createPlainZipBuffer(), 'arsip.docx', DOCX_MIME],
      [createDocmBuffer(), 'makro.docx', DOCX_MIME],
      [createTruncatedPdfBuffer(), 'terpotong.pdf', 'application/pdf'],
      [PDF, 'bab-1.doc', 'application/msword'],
      [PDF, 'bab-1.pdf', 'application/zip'],
      [DOCX, 'bab-1.pdf', 'application/pdf'],
    ];

    for (const [buffer, filename, contentType] of cases) {
      const response = await upload(thesisId, studentSession, buffer, filename, contentType);
      assert.equal(response.status, 415, `${filename}: ${JSON.stringify(response.body)}`);
      assert.equal(response.body.error.code, 'UNSUPPORTED_FILE_TYPE');
    }

    assert.equal(await prisma.revision.count({ where: { thesisId } }), countBefore);
  });

  it('RBAC-07: upload ke skripsi orang lain dibalas 404 apa pun isi berkasnya', async () => {
    for (const buffer of [PDF, Buffer.from('bukan pdf')]) {
      const response = await upload(thesisId, otherSession, buffer, 'x.pdf', 'application/pdf');
      assert.equal(response.status, 404, JSON.stringify(response.body));
    }
  });

  it('nama berkas UTF-8 tersimpan utuh dan dikirim lewat filename*', async () => {
    const name = 'Revisi Bab 3 – Ünïcödé 日本.pdf';
    const created = await upload(thesisId, studentSession, PDF, name, 'application/pdf');
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.originalFileName, name);

    const download = await studentSession.agent.get(`${BASE}/revisions/${created.body.data.id}/download`);
    assert.equal(download.status, 200);
    const disposition = String(download.headers['content-disposition']);
    const encoded = /filename\*=UTF-8''(.+)$/.exec(disposition)?.[1] ?? '';
    assert.equal(decodeURIComponent(encoded), name);
    assert.equal(Number(download.headers['content-length']), PDF.length);
  });

  it('upload tanpa pembimbing aktif dibalas 409 SUPERVISOR_REQUIRED tanpa berkas tertinggal', async () => {
    const owner = await makeUser(suffix, 'mhs-tanpa-pembimbing-sbs09', 'MAHASISWA');
    const ownThesis = await makeThesis(owner.id, 'Skripsi Tanpa Pembimbing SBS-09');
    const session = await loginAs(app, ORIGIN, owner.email);
    const filesBefore = (await fs.readdir(uploadDir)).sort();

    const response = await upload(ownThesis.id, session, PDF, 'tanpa-pembimbing.pdf', 'application/pdf');
    assert.equal(response.status, 409, JSON.stringify(response.body));
    assert.equal(response.body.error.code, 'SUPERVISOR_REQUIRED');
    assert.deepEqual((await fs.readdir(uploadDir)).sort(), filesBefore);
    assert.equal(await prisma.revision.count({ where: { thesisId: ownThesis.id } }), 0);
  });

  it('RBAC-07: mantan pembimbing kehilangan akses, pembimbing pengganti mendapatkannya', async () => {
    const owner = await makeUser(suffix, 'mhs-ganti-pembimbing-sbs09', 'MAHASISWA');
    const ownThesis = await makeThesis(owner.id, 'Skripsi Ganti Pembimbing SBS-09');
    await assignSupervisor(ownThesis.id);
    const ownerSession = await loginAs(app, ORIGIN, owner.email);
    const created = await upload(ownThesis.id, ownerSession, PDF, 'sebelum-ganti.pdf', 'application/pdf');
    assert.equal(created.status, 201, JSON.stringify(created.body));

    const replacement = await makeUser(suffix, 'dosen-pengganti-sbs09', 'DOSEN');
    await prisma.$transaction([
      prisma.supervisorAssignment.updateMany({
        where: { thesisId: ownThesis.id, endedAt: null },
        data: { endedAt: new Date(), endReason: 'Pergantian pembimbing untuk pengujian SBS-09' },
      }),
      prisma.supervisorAssignment.create({
        data: { thesisId: ownThesis.id, supervisorId: replacement.id, assignedById: admin.id },
      }),
    ]);
    const replacementSession = await loginAs(app, ORIGIN, replacement.email);

    const formerList = await supervisorSession.agent.get(`${BASE}/theses/${ownThesis.id}/revisions`);
    const formerDownload = await supervisorSession.agent.get(`${BASE}/revisions/${created.body.data.id}/download`);
    assert.equal(formerList.status, 404);
    assert.equal(formerDownload.status, 404);

    const newList = await replacementSession.agent.get(`${BASE}/theses/${ownThesis.id}/revisions`);
    const newDownload = await replacementSession.agent.get(`${BASE}/revisions/${created.body.data.id}/download`);
    assert.equal(newList.status, 200);
    assert.equal(newDownload.status, 200);
  });

  it('RBAC-08: riwayat dan unduhan revisi lama tetap dapat diakses setelah skripsi COMPLETED atau CANCELLED', async () => {
    const owner = await makeUser(suffix, 'mhs-final-baca-sbs09', 'MAHASISWA');
    const ownThesis = await makeThesis(owner.id, 'Skripsi Final Baca SBS-09');
    await assignSupervisor(ownThesis.id);
    const ownerSession = await loginAs(app, ORIGIN, owner.email);
    const created = await upload(ownThesis.id, ownerSession, PDF, 'sebelum-final.pdf', 'application/pdf');
    assert.equal(created.status, 201, JSON.stringify(created.body));

    for (const status of ['COMPLETED', 'CANCELLED'] as const) {
      await prisma.thesis.update({ where: { id: ownThesis.id }, data: { status } });

      for (const [label, session] of [
        ['mahasiswa pemilik', ownerSession],
        ['dosen pembimbing aktif', supervisorSession],
        ['ADMIN', adminSession],
      ] as const) {
        const list = await session.agent.get(`${BASE}/theses/${ownThesis.id}/revisions`);
        const download = await session.agent.get(`${BASE}/revisions/${created.body.data.id}/download`);
        assert.equal(list.status, 200, `${status} ${label}: daftar`);
        assert.equal(list.body.meta.totalItems, 1, `${status} ${label}: jumlah`);
        assert.equal(download.status, 200, `${status} ${label}: unduh`);
      }

      const rejected = await upload(ownThesis.id, ownerSession, PDF, 'sesudah-final.pdf', 'application/pdf');
      assert.equal(rejected.status, 409);
      assert.equal(rejected.body.error?.code, status === 'COMPLETED' ? 'THESIS_COMPLETED' : 'THESIS_CANCELLED');
    }

    assert.equal(await prisma.revision.count({ where: { thesisId: ownThesis.id } }), 1);
  });

  it('dosen tidak dapat mengunggah revisi (403)', async () => {
    const response = await upload(thesisId, supervisorSession, PDF, 'dosen.pdf', 'application/pdf');
    assert.equal(response.status, 403, JSON.stringify(response.body));
  });
});
