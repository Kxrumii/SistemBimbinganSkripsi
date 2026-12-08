import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { PrismaClient } from '../generated/prisma/client.js';
import { AppError } from '../utils/appError.js';
import {
  getRevisionDownloadMeta,
  uploadThesisRevision,
} from '../modules/revisions/revision.service.js';
import {
  hasValidDocxStructure,
  hasValidPdfStructure,
  parseRevisionListQuery,
  parseSummaryOfChanges,
  validateRevisionFile,
} from '../modules/revisions/revision.validation.js';
import { buildAttachmentDisposition } from '../modules/revisions/revision.controller.js';
import {
  DOCX_MIME,
  buildZip,
  createDocmBuffer,
  createDocxBuffer,
  createPdfBuffer,
  createPlainZipBuffer,
  createTruncatedPdfBuffer,
} from './revision-fixtures.js';

const THESIS_ID = '11111111-1111-4111-8111-111111111111';
const REVISION_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STUDENT = { userId: STUDENT_ID, role: 'MAHASISWA' as const };

function pdfFile(name = 'revisi.pdf') {
  const buffer = createPdfBuffer();
  return { originalname: name, mimetype: 'application/pdf', size: buffer.length, buffer };
}

function isAppError(status: number, code: string) {
  return (err: unknown) => err instanceof AppError && err.statusCode === status && err.code === code;
}

function hasFieldDetail(field: string) {
  return (err: unknown) =>
    err instanceof AppError &&
    err.statusCode === 400 &&
    err.code === 'VALIDATION_ERROR' &&
    (err.details ?? []).some((detail) => detail.field === field);
}

describe('Validasi berkas revisi (SBS-09, ADR-011)', () => {
  it('menerima PDF dengan header dan trailer, menolak PDF palsu atau terpotong', () => {
    assert.equal(hasValidPdfStructure(createPdfBuffer()), true);
    assert.equal(hasValidPdfStructure(createTruncatedPdfBuffer()), false);
    assert.equal(hasValidPdfStructure(Buffer.from('BUKAN PDF %%EOF')), false);
  });

  it('menerima DOCX valid (stored dan deflate) dan menolak ZIP biasa, DOCM, atau ZIP rusak', () => {
    assert.equal(hasValidDocxStructure(createDocxBuffer(true)), true);
    assert.equal(hasValidDocxStructure(createDocxBuffer(false)), true);
    assert.equal(hasValidDocxStructure(createPlainZipBuffer()), false);
    assert.equal(hasValidDocxStructure(createDocmBuffer()), false);
    assert.equal(
      hasValidDocxStructure(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64)])),
      false,
    );
    // Struktur Word tanpa content type dokumen utama.
    assert.equal(
      hasValidDocxStructure(
        buildZip([
          { name: '[Content_Types].xml', content: '<Types/>' },
          { name: 'word/document.xml', content: '<w:document/>' },
        ]),
      ),
      false,
    );
    // Berkas DOCX yang terpotong di tengah.
    const docx = createDocxBuffer();
    assert.equal(hasValidDocxStructure(docx.subarray(0, docx.length - 30)), false);
  });

  it('validateRevisionFile memetakan setiap pelanggaran ke kode kontrak', () => {
    const pdf = validateRevisionFile(pdfFile('../bab-1.pdf'));
    assert.equal(pdf.ext, '.pdf');
    assert.equal(pdf.sanitizedOriginalName, 'bab-1.pdf');

    const docxBuffer = createDocxBuffer();
    const docx = validateRevisionFile({
      originalname: 'Bab 2 – Revisi Ü.docx',
      mimetype: DOCX_MIME,
      size: docxBuffer.length,
      buffer: docxBuffer,
    });
    assert.equal(docx.ext, '.docx');
    assert.equal(docx.sanitizedOriginalName, 'Bab 2 – Revisi Ü.docx');

    const plainZip = createPlainZipBuffer();
    assert.throws(
      () => validateRevisionFile({ originalname: 'arsip.docx', mimetype: DOCX_MIME, size: plainZip.length, buffer: plainZip }),
      isAppError(415, 'UNSUPPORTED_FILE_TYPE'),
    );
    assert.throws(
      () => validateRevisionFile({ originalname: 'bab.docx', mimetype: 'application/pdf', size: docxBuffer.length, buffer: docxBuffer }),
      isAppError(415, 'UNSUPPORTED_FILE_TYPE'),
    );
    assert.throws(
      () => validateRevisionFile({ ...pdfFile(), originalname: 'bab.doc' }),
      isAppError(415, 'UNSUPPORTED_FILE_TYPE'),
    );
    const truncated = createTruncatedPdfBuffer();
    assert.throws(
      () => validateRevisionFile({ originalname: 'potong.pdf', mimetype: 'application/pdf', size: truncated.length, buffer: truncated }),
      isAppError(415, 'UNSUPPORTED_FILE_TYPE'),
    );
    assert.throws(
      () => validateRevisionFile({ ...pdfFile(), size: 10 * 1024 * 1024 + 1 }),
      isAppError(413, 'FILE_TOO_LARGE'),
    );
    assert.throws(() => validateRevisionFile(undefined), hasFieldDetail('file'));
    assert.throws(() => validateRevisionFile({ ...pdfFile(), originalname: `${'a'.repeat(252)}.pdf` }), hasFieldDetail('file'));
  });

  it('menormalkan summaryOfChanges dan menolak teks terlalu panjang', () => {
    assert.equal(parseSummaryOfChanges('   '), null);
    assert.equal(parseSummaryOfChanges('  Perbaikan Bab 2  '), 'Perbaikan Bab 2');
    assert.throws(() => parseSummaryOfChanges('a'.repeat(2001)), hasFieldDetail('summaryOfChanges'));
  });

  it('menolak rentang from > to dengan details', () => {
    assert.throws(
      () => parseRevisionListQuery({ from: '2026-12-10', to: '2026-12-01' }),
      hasFieldDetail('from'),
    );
  });

  it('to berupa tanggal saja mencakup satu hari penuh, waktu lengkap dipakai apa adanya', () => {
    const dateOnly = parseRevisionListQuery({ from: '2026-12-08', to: '2026-12-08' });
    assert.deepEqual(dateOnly.uploadedAt, {
      gte: new Date('2026-12-08T00:00:00.000Z'),
      lt: new Date('2026-12-09T00:00:00.000Z'),
    });

    const exact = parseRevisionListQuery({ to: '2026-12-08T10:00:00+07:00' });
    assert.deepEqual(exact.uploadedAt, { lte: new Date('2026-12-08T03:00:00.000Z') });

    assert.equal(parseRevisionListQuery({}).uploadedAt, undefined);
  });

  it('Content-Disposition membawa cadangan ASCII dan filename* UTF-8', () => {
    const header = buildAttachmentDisposition('Bab 1 – "Revisi" 日本.pdf');
    assert.match(header, /^attachment; filename="[\x20-\x7e]+"; filename\*=UTF-8''/);
    assert.ok(!header.slice(0, header.indexOf('filename*')).includes('"Revisi"'));
    const encoded = /filename\*=UTF-8''(.+)$/.exec(header)?.[1] ?? '';
    assert.equal(decodeURIComponent(encoded), 'Bab 1 – "Revisi" 日本.pdf');
  });
});

interface FakeOptions {
  inScope?: boolean;
  status?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  hasSupervisor?: boolean;
  currentStage?: string;
  failCreate?: Error;
}

function createFakePrisma(options: FakeOptions = {}) {
  const state = {
    currentStage: options.currentStage ?? 'GUIDANCE_IN_PROGRESS',
    revisions: [] as Array<{ versionNumber: number; storedFileName: string }>,
    history: [] as Array<{ stage: string; sourceEvent: string }>,
  };
  const inScope = options.inScope ?? true;

  const thesisRow = () => ({
    id: THESIS_ID,
    status: options.status ?? 'ACTIVE',
    supervisorAssignments: options.hasSupervisor === false ? [] : [{ id: 'assignment' }],
  });

  const tx = {
    $queryRaw: async () => [],
    thesis: {
      findFirst: async () => (inScope ? thesisRow() : null),
      updateMany: async ({ where }: { where: { currentStage: { in: string[] } } }) => {
        if (!where.currentStage.in.includes(state.currentStage)) return { count: 0 };
        state.currentStage = 'REVISION_IN_PROGRESS';
        return { count: 1 };
      },
    },
    thesisStageHistory: {
      create: async ({ data }: { data: { stage: string; sourceEvent: string } }) => {
        state.history.push({ stage: data.stage, sourceEvent: data.sourceEvent });
        return data;
      },
    },
    revision: {
      findFirst: async () => {
        const max = state.revisions.reduce((acc, item) => Math.max(acc, item.versionNumber), 0);
        return max > 0 ? { versionNumber: max } : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (options.failCreate) throw options.failCreate;
        state.revisions.push({
          versionNumber: Number(data.versionNumber),
          storedFileName: String(data.storedFileName),
        });
        return {
          id: REVISION_ID,
          thesisId: THESIS_ID,
          uploadedById: String(data.uploadedById),
          versionNumber: Number(data.versionNumber),
          originalFileName: String(data.originalFileName),
          mimeType: String(data.mimeType),
          fileSizeBytes: Number(data.fileSizeBytes),
          summaryOfChanges: (data.summaryOfChanges as string | null) ?? null,
          uploadedAt: new Date('2026-12-01T10:00:00.000Z'),
        };
      },
    },
  };

  const prisma = {
    thesis: { findFirst: async () => (inScope ? { id: THESIS_ID } : null) },
    revision: { findFirst: async () => null },
    $transaction: async <T>(fn: (client: unknown) => Promise<T>): Promise<T> => fn(tx),
  } as unknown as PrismaClient;

  return { prisma, state };
}

async function withUploadDir(run: (dir: string) => Promise<void>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sbs-revisions-unit-'));
  try {
    await run(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

describe('Layanan revisi (SBS-09)', () => {
  it('menaikkan versi, menyimpan berkas, dan memajukan tahap sekali saja (CLR-002)', async () => {
    await withUploadDir(async (dir) => {
      const { prisma, state } = createFakePrisma();

      const first = await uploadThesisRevision(prisma, dir, THESIS_ID, 'Revisi pertama', pdfFile(), STUDENT);
      const second = await uploadThesisRevision(prisma, dir, THESIS_ID, null, pdfFile(), STUDENT);

      assert.equal(first.versionNumber, 1);
      assert.equal(second.versionNumber, 2);
      assert.equal('storedFileName' in first, false);
      assert.equal(state.currentStage, 'REVISION_IN_PROGRESS');
      assert.deepEqual(state.history, [{ stage: 'REVISION_IN_PROGRESS', sourceEvent: 'FIRST_REVISION_UPLOADED' }]);
      assert.equal((await fs.readdir(dir)).length, 2);
    });
  });

  it('tidak menambah histori bila tahap tidak maju', async () => {
    await withUploadDir(async (dir) => {
      const { prisma, state } = createFakePrisma({ currentStage: 'REVISION_IN_PROGRESS' });
      await uploadThesisRevision(prisma, dir, THESIS_ID, null, pdfFile(), STUDENT);
      assert.equal(state.history.length, 0);
    });
  });

  it('skripsi di luar scope dibalas 404 sebelum isi berkas diperiksa', async () => {
    await withUploadDir(async (dir) => {
      const { prisma } = createFakePrisma({ inScope: false });
      const invalid = { originalname: 'x.pdf', mimetype: 'application/pdf', size: 9, buffer: Buffer.from('bukan pdf') };
      await assert.rejects(
        () => uploadThesisRevision(prisma, dir, THESIS_ID, null, invalid, STUDENT),
        isAppError(404, 'NOT_FOUND'),
      );
      assert.equal((await fs.readdir(dir)).length, 0);
    });
  });

  it('hanya mahasiswa yang dapat mengunggah', async () => {
    await withUploadDir(async (dir) => {
      const { prisma } = createFakePrisma();
      await assert.rejects(
        () => uploadThesisRevision(prisma, dir, THESIS_ID, null, pdfFile(), { userId: STUDENT_ID, role: 'DOSEN' }),
        isAppError(403, 'FORBIDDEN'),
      );
    });
  });

  for (const [label, options, status, code] of [
    ['tanpa pembimbing aktif', { hasSupervisor: false }, 409, 'SUPERVISOR_REQUIRED'],
    ['skripsi COMPLETED', { status: 'COMPLETED' }, 409, 'THESIS_COMPLETED'],
    ['skripsi CANCELLED', { status: 'CANCELLED' }, 409, 'THESIS_CANCELLED'],
  ] as const) {
    it(`menolak upload ${label} tanpa meninggalkan berkas`, async () => {
      await withUploadDir(async (dir) => {
        const { prisma } = createFakePrisma(options);
        await assert.rejects(
          () => uploadThesisRevision(prisma, dir, THESIS_ID, null, pdfFile(), STUDENT),
          isAppError(status, code),
        );
        assert.equal((await fs.readdir(dir)).length, 0);
      });
    });
  }

  it('menghapus berkas yang sudah ditulis bila insert database gagal', async () => {
    await withUploadDir(async (dir) => {
      const failure = new Error('database failure');
      const { prisma } = createFakePrisma({ failCreate: failure });
      await assert.rejects(
        () => uploadThesisRevision(prisma, dir, THESIS_ID, null, pdfFile(), STUDENT),
        (err: unknown) => err === failure,
      );
      assert.equal((await fs.readdir(dir)).length, 0);
    });
  });

  it('download revisi di luar scope atau tidak ada dibalas 404', async () => {
    const { prisma } = createFakePrisma();
    await assert.rejects(
      () => getRevisionDownloadMeta(prisma, REVISION_ID, STUDENT),
      isAppError(404, 'NOT_FOUND'),
    );
  });
});
