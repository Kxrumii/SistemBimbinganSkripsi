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

const prisma = getPrismaClient();
const suffix = `.sbs09-${randomUUID()}@test.example.test`;
const ORIGIN = 'http://127.0.0.1:5173';
const BASE = '/api/v1';

const PDF = Buffer.concat([
  Buffer.from('%PDF-1.4\n'),
  Buffer.alloc(64, 0x20),
]);
const DOCX = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.alloc(64, 0x00),
]);
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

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
      },
    );

    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.equal(first.body.data.versionNumber, 1);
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

  it('RBAC-06: mahasiswa pemilik dapat mengunduh berkas revisinya', async () => {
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
    const exactSize = Buffer.alloc(10 * 1024 * 1024, 0x20);
    exactSize.write('%PDF-1.4\n');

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
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1, 0x20);
    oversized.write('%PDF-1.4\n');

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

  it('F5-06: membersihkan file ketika insert database gagal setelah file ditulis', async () => {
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
  });
});
