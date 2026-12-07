import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { PrismaClient } from '../generated/prisma/client.js';
import { AppError } from '../utils/appError.js';
import {
  getRevisionDownloadMeta,
  listRevisionsByThesis,
  uploadThesisRevision,
} from '../modules/revisions/revision.service.js';
import {
  assertValidUuid,
  parseDateRangeFilter,
  parseRevisionListQuery,
  parseSummaryOfChanges,
  validateRevisionFile,
} from '../modules/revisions/revision.validation.js';

const VALID_THESIS_ID = '11111111-1111-4111-8111-111111111111';
const VALID_REVISION_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUPERVISOR_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER_USER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function createPdfBuffer(): Buffer {
  return Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(32, 0x20)]);
}

function createDocxBuffer(): Buffer {
  // ZIP local file header signature: 50 4B 03 04
  return Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(32, 0x00)]);
}

describe('Revisions validation (SBS-09)', () => {
  it('validates UUID and rejects invalid ID with 400 VALIDATION_ERROR', () => {
    assert.equal(assertValidUuid(`  ${VALID_THESIS_ID}  `, 'thesisId'), VALID_THESIS_ID);

    assert.throws(
      () => assertValidUuid('bukan-uuid', 'thesisId'),
      (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );
  });

  it('parses valid date range and rejects invalid range', () => {
    const parsed = parseDateRangeFilter({
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-12-01T23:59:59.999Z',
    });
    assert.ok(parsed.from instanceof Date);
    assert.ok(parsed.to instanceof Date);

    assert.throws(
      () =>
        parseDateRangeFilter({
          from: '2026-12-10T00:00:00.000Z',
          to: '2026-12-01T00:00:00.000Z',
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 400,
    );
  });

  it('normalizes summaryOfChanges and rejects overly long text', () => {
    assert.equal(parseSummaryOfChanges('   '), null);
    assert.equal(parseSummaryOfChanges('  Perbaikan Bab 2  '), 'Perbaikan Bab 2');

    assert.throws(
      () => parseSummaryOfChanges('a'.repeat(2001)),
      (err: unknown) => err instanceof AppError && err.statusCode === 400,
    );
  });

  it('accepts valid PDF and DOCX buffers and rejects invalid mime/signature/size', () => {
    const pdfBuf = createPdfBuffer();
    const pdfMeta = validateRevisionFile({
      originalname: '../bab-1.pdf',
      mimetype: 'application/pdf',
      size: pdfBuf.length,
      buffer: pdfBuf,
    });
    assert.equal(pdfMeta.ext, '.pdf');
    assert.equal(pdfMeta.sanitizedOriginalName, 'bab-1.pdf');

    const docxBuf = createDocxBuffer();
    const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const docxMeta = validateRevisionFile({
      originalname: 'bab-2.docx',
      mimetype: docxMime,
      size: docxBuf.length,
      buffer: docxBuf,
    });
    assert.equal(docxMeta.ext, '.docx');

    // Fake PDF extension with non-PDF content
    assert.throws(
      () =>
        validateRevisionFile({
          originalname: 'fake.pdf',
          mimetype: 'application/pdf',
          size: 16,
          buffer: Buffer.from('NOT_A_REAL_PDF_FILE'),
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 415 && err.code === 'UNSUPPORTED_FILE_TYPE',
    );

    // Oversized file (> 10 MiB)
    assert.throws(
      () =>
        validateRevisionFile({
          originalname: 'besar.pdf',
          mimetype: 'application/pdf',
          size: 10 * 1024 * 1024 + 1,
          buffer: pdfBuf,
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 413 && err.code === 'FILE_TOO_LARGE',
    );
  });
});

describe('Revisions service (SBS-09)', () => {
  it('increments versionNumber sequentially on upload and saves private file', async () => {
    const tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sbs-revisions-test-'));

    try {
      const createdRevisions: Array<{
        id: string;
        thesisId: string;
        uploadedById: string;
        versionNumber: number;
        originalFileName: string;
        storedFileName: string;
        mimeType: string;
        fileSizeBytes: number;
        summaryOfChanges: string | null;
        uploadedAt: Date;
      }> = [];

      const stageHistory: Array<{ stage: string; sourceEvent: string }> = [];

      const mockPrisma = {
        thesis: {
          findUnique: async () => ({
            id: VALID_THESIS_ID,
studentId: STUDENT_ID,
status: 'ACTIVE',
supervisorAssignments: [{ supervisorId: SUPERVISOR_ID }],
          }),
        },
        $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
          const tx = {
            $queryRaw: async () => [],
            thesis: {
              findUnique: async () => ({
                id: VALID_THESIS_ID,
                studentId: STUDENT_ID,
                status: 'ACTIVE',
                currentStage: 'GUIDANCE_IN_PROGRESS',
                supervisorAssignments: [{ id: 'active-assignment' }],
              }),
              update: async () => ({ id: VALID_THESIS_ID }),
            },
            thesisStageHistory: {
              create: async ({ data }: { data: Record<string, unknown> }) => {
                stageHistory.push({
                  stage: String(data.stage),
                  sourceEvent: String(data.sourceEvent),
                });
                return data;
              },
            },
            revision: {
              findFirst: async () => {
                const maxVersion = createdRevisions.reduce(
                  (acc, item) => Math.max(acc, item.versionNumber),
                  0,
                );
                return maxVersion > 0 ? { versionNumber: maxVersion } : null;
              },
              create: async ({ data }: { data: Record<string, unknown> }) => {
                const record = {
                  id: VALID_REVISION_ID,
                  thesisId: String(data.thesisId),
                  uploadedById: String(data.uploadedById),
                  versionNumber: Number(data.versionNumber),
                  originalFileName: String(data.originalFileName),
                  storedFileName: String(data.storedFileName),
                  mimeType: String(data.mimeType),
                  fileSizeBytes: Number(data.fileSizeBytes),
                  summaryOfChanges: (data.summaryOfChanges as string | null) ?? null,
                  uploadedAt: new Date('2026-12-01T10:00:00.000Z'),
                };
                createdRevisions.push(record);
                return {
                  id: record.id,
                  thesisId: record.thesisId,
                  uploadedById: record.uploadedById,
                  versionNumber: record.versionNumber,
                  originalFileName: record.originalFileName,
                  mimeType: record.mimeType,
                  fileSizeBytes: record.fileSizeBytes,
                  summaryOfChanges: record.summaryOfChanges,
                  uploadedAt: record.uploadedAt,
                };
              },
            },
          };
          return fn(tx);
        },
      } as unknown as PrismaClient;

      const pdfBuf = createPdfBuffer();
      const first = await uploadThesisRevision(
        mockPrisma,
        tempUploadDir,
        VALID_THESIS_ID,
        'Revisi pertama',
        {
          originalname: 'revisi-v1.pdf',
          mimetype: 'application/pdf',
          size: pdfBuf.length,
          buffer: pdfBuf,
        },
        { userId: STUDENT_ID, role: 'MAHASISWA' },
      );

      assert.equal(first.versionNumber, 1);
      assert.equal(first.summaryOfChanges, 'Revisi pertama');
      assert.equal('storedFileName' in first, false);
      assert.equal(stageHistory.length, 1);
      assert.equal(stageHistory[0]?.stage, 'REVISION_IN_PROGRESS');
      assert.equal(stageHistory[0]?.sourceEvent, 'FIRST_REVISION_UPLOADED');

      const second = await uploadThesisRevision(
        mockPrisma,
        tempUploadDir,
        VALID_THESIS_ID,
        null,
        {
          originalname: 'revisi-v2.pdf',
          mimetype: 'application/pdf',
          size: pdfBuf.length,
          buffer: pdfBuf,
        },
        { userId: STUDENT_ID, role: 'MAHASISWA' },
      );

      assert.equal(second.versionNumber, 2);
      assert.equal(stageHistory.length, 1);
      const filesInDir = await fs.readdir(tempUploadDir);
      assert.equal(filesInDir.length, 2);
    } finally {
      await fs.rm(tempUploadDir, { recursive: true, force: true });
    }
  });

  it('blocks non-owner upload and allows supervisor to read cancelled thesis revisions', async () => {
    const oldRevision = {
      id: VALID_REVISION_ID,
      thesisId: VALID_THESIS_ID,
      uploadedById: STUDENT_ID,
      versionNumber: 1,
      originalFileName: 'bab-1.pdf',
      storedFileName: 'stored-bab-1.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 100,
      summaryOfChanges: 'Perbaikan bab pertama',
      uploadedAt: new Date('2026-12-01T10:00:00.000Z'),
    };

    const mockPrisma = {
      thesis: {
        findUnique: async () => ({
          id: VALID_THESIS_ID,
          studentId: STUDENT_ID,
          status: 'CANCELLED',
          supervisorAssignments: [{ supervisorId: SUPERVISOR_ID }],
        }),
      },
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
        fn({
          $queryRaw: async () => [],
          thesis: {
            findUnique: async () => ({
              id: VALID_THESIS_ID,
              studentId: STUDENT_ID,
              status: 'CANCELLED',
            }),
          },
        }),
      revision: {
        findMany: async () => [oldRevision],
        count: async () => 1,
        findUnique: async () => oldRevision,
      },
    } as unknown as PrismaClient;

    const pdfBuf = createPdfBuffer();

    await assert.rejects(
      () =>
        uploadThesisRevision(
          mockPrisma,
          os.tmpdir(),
          VALID_THESIS_ID,
          undefined,
          {
            originalname: 'bab-1.pdf',
            mimetype: 'application/pdf',
            size: pdfBuf.length,
            buffer: pdfBuf,
          },
          { userId: OTHER_USER_ID, role: 'MAHASISWA' },
        ),
      (err: unknown) => err instanceof AppError && err.statusCode === 404,
    );

    const list = await listRevisionsByThesis(
      mockPrisma,
      VALID_THESIS_ID,
      parseRevisionListQuery({}),
      { userId: SUPERVISOR_ID, role: 'DOSEN' },
    );
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0]?.versionNumber, 1);
    assert.equal(list.items[0]?.originalFileName, 'bab-1.pdf');
    assert.equal(list.meta.totalItems, 1);

    const meta = await getRevisionDownloadMeta(
      mockPrisma,
      VALID_REVISION_ID,
      { userId: SUPERVISOR_ID, role: 'DOSEN' },
    );
    assert.equal(meta.originalFileName, 'bab-1.pdf');
    await assert.rejects(
      () =>
        getRevisionDownloadMeta(
          mockPrisma,
          VALID_REVISION_ID,
          { userId: OTHER_USER_ID, role: 'MAHASISWA' },
        ),
      (err: unknown) => err instanceof AppError && err.statusCode === 404,
    );

    const inactiveSupervisorPrisma = {
      ...mockPrisma,
      thesis: {
        findUnique: async () => ({
          id: VALID_THESIS_ID,
          studentId: STUDENT_ID,
          status: 'CANCELLED',
          supervisorAssignments: [],
        }),
      },
    } as unknown as PrismaClient;

    await assert.rejects(
      () =>
        getRevisionDownloadMeta(
          inactiveSupervisorPrisma,
          VALID_REVISION_ID,
          { userId: OTHER_USER_ID, role: 'DOSEN' },
        ),
      (err: unknown) => err instanceof AppError && err.statusCode === 404,
    );
  });
  it('rejects upload when thesis has no active supervisor', async () => {
    const tempUploadDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'sbs-revisions-no-supervisor-test-'),
    );

    try {
      const mockPrisma = {
        $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
          fn({
            $queryRaw: async () => [],
            thesis: {
              findUnique: async () => ({
                id: VALID_THESIS_ID,
                studentId: STUDENT_ID,
                status: 'ACTIVE',
                currentStage: 'GUIDANCE_IN_PROGRESS',
                supervisorAssignments: [],
              }),
            },
          }),
      } as unknown as PrismaClient;

      const pdfBuf = createPdfBuffer();

      await assert.rejects(
        () =>
          uploadThesisRevision(
            mockPrisma,
            tempUploadDir,
            VALID_THESIS_ID,
            'Pengujian tanpa pembimbing aktif',
            {
              originalname: 'revisi.pdf',
              mimetype: 'application/pdf',
              size: pdfBuf.length,
              buffer: pdfBuf,
            },
            { userId: STUDENT_ID, role: 'MAHASISWA' },
          ),
        (err: unknown) =>
          err instanceof AppError &&
          err.statusCode === 409 &&
          err.code === 'SUPERVISOR_REQUIRED',
      );

      const filesInDir = await fs.readdir(tempUploadDir);
      assert.equal(filesInDir.length, 0);
    } finally {
      await fs.rm(tempUploadDir, { recursive: true, force: true });
    }
  });
  it('rejects upload when thesis is completed', async () => {
    const tempUploadDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'sbs-revisions-completed-test-'),
    );

    try {
      const mockPrisma = {
        $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
          fn({
            $queryRaw: async () => [],
            thesis: {
              findUnique: async () => ({
                id: VALID_THESIS_ID,
                studentId: STUDENT_ID,
                status: 'COMPLETED',
              }),
            },
          }),
      } as unknown as PrismaClient;

      const pdfBuf = createPdfBuffer();

      await assert.rejects(
        () =>
          uploadThesisRevision(
            mockPrisma,
            tempUploadDir,
            VALID_THESIS_ID,
            'Revisi terakhir',
            {
              originalname: 'revisi.pdf',
              mimetype: 'application/pdf',
              size: pdfBuf.length,
              buffer: pdfBuf,
            },
            { userId: STUDENT_ID, role: 'MAHASISWA' },
          ),
        (err: unknown) =>
          err instanceof AppError &&
          err.statusCode === 409 &&
          err.code === 'THESIS_COMPLETED',
      );

      const filesInDir = await fs.readdir(tempUploadDir);
      assert.equal(filesInDir.length, 0);
    } finally {
      await fs.rm(tempUploadDir, { recursive: true, force: true });
    }
  });
  it('rejects upload when thesis is cancelled and leaves no file', async () => {
    const tempUploadDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'sbs-revisions-cancelled-test-'),
    );

    try {
      const mockPrisma = {
        $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
          fn({
            $queryRaw: async () => [],
            thesis: {
              findUnique: async () => ({
                id: VALID_THESIS_ID,
                studentId: STUDENT_ID,
                status: 'CANCELLED',
              }),
            },
          }),
      } as unknown as PrismaClient;

      const pdfBuf = createPdfBuffer();

      await assert.rejects(
        () =>
          uploadThesisRevision(
            mockPrisma,
            tempUploadDir,
            VALID_THESIS_ID,
            'Revisi skripsi dibatalkan',
            {
              originalname: 'revisi.pdf',
              mimetype: 'application/pdf',
              size: pdfBuf.length,
              buffer: pdfBuf,
            },
            { userId: STUDENT_ID, role: 'MAHASISWA' },
          ),
        (err: unknown) =>
          err instanceof AppError &&
          err.statusCode === 409 &&
          err.code === 'THESIS_CANCELLED',
      );

      const filesInDir = await fs.readdir(tempUploadDir);
      assert.equal(filesInDir.length, 0);
    } finally {
      await fs.rm(tempUploadDir, { recursive: true, force: true });
    }
  });
  it('removes uploaded file when database transaction fails', async () => {
    const tempUploadDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'sbs-revisions-rollback-test-'),
    );
    const transactionError = new Error('database failure');

    try {

      const mockPrisma = {
        thesis: {
          findUnique: async () => ({
            id: VALID_THESIS_ID,
            studentId: STUDENT_ID,
            status: 'ACTIVE',
            supervisorAssignments: [],
          }),
        },
        $transaction: async () => {
          throw transactionError;
        },
      } as unknown as PrismaClient;

      const pdfBuf = createPdfBuffer();

      await assert.rejects(
        () =>
          uploadThesisRevision(
            mockPrisma,
            tempUploadDir,
            VALID_THESIS_ID,
            'Pengujian rollback',
            {
              originalname: 'revisi.pdf',
              mimetype: 'application/pdf',
              size: pdfBuf.length,
              buffer: pdfBuf,
            },
            { userId: STUDENT_ID, role: 'MAHASISWA' },
          ),
        (err: unknown) => err === transactionError,
      );

      const filesInDir = await fs.readdir(tempUploadDir);
      assert.equal(filesInDir.length, 0);
    } finally {
      await fs.rm(tempUploadDir, { recursive: true, force: true });
    }
  });
});
