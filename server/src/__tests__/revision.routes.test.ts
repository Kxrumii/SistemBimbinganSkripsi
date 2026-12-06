import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import express, { type Request } from 'express';
import { createErrorHandler } from '../middlewares/errorHandler.js';
import { revisionUploadMiddleware } from '../modules/revisions/revision.routes.js';

interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

describe('Revision upload multipart middleware', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;

  before(async () => {
    const app = express();

    app.post('/upload', revisionUploadMiddleware, (req, res) => {
      const file = (req as Request & { file?: UploadedFile }).file;

      res.status(200).json({
        fields: req.body as Record<string, string>,
        file: file
          ? {
              originalname: file.originalname,
              mimetype: file.mimetype,
              size: file.size,
              content: file.buffer.toString('utf8'),
            }
          : null,
      });
    });

    app.use(createErrorHandler('test'));

    await new Promise<void>((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;

        closeServer = () =>
          new Promise<void>((done, fail) => {
            server.close((err) => (err ? fail(err) : done()));
          });

        resolve();
      });
    });
  });

  after(async () => {
    if (closeServer) {
      await closeServer();
    }
  });

  it('rejects requests that are not multipart/form-data', async () => {
    const response = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"summaryOfChanges":"Perbaikan bab 1"}',
    });

    assert.equal(response.status, 400);

    const body = (await response.json()) as {
      success: boolean;
      error: { code: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  it('rejects multipart requests without a boundary', async () => {
    const response = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'multipart/form-data' },
      body: 'invalid multipart body',
    });

    assert.equal(response.status, 400);

    const body = (await response.json()) as {
      success: boolean;
      error: { code: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  it('parses a valid multipart file and summary field', async () => {
    const form = new FormData();
    const fileContent = '%PDF-1.4\nsample revision document';

    form.append('summaryOfChanges', 'Perbaikan bab 1');
    form.append(
      'file',
      new Blob([fileContent], { type: 'application/pdf' }),
      'bab-1.pdf',
    );

    const response = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      body: form,
    });

    assert.equal(response.status, 200);

    const body = (await response.json()) as {
      fields: Record<string, string>;
      file: {
        originalname: string;
        mimetype: string;
        size: number;
        content: string;
      } | null;
    };

    assert.equal(body.fields.summaryOfChanges, 'Perbaikan bab 1');
    assert.ok(body.file);
    assert.equal(body.file.originalname, 'bab-1.pdf');
    assert.equal(body.file.mimetype, 'application/pdf');
    assert.equal(body.file.size, Buffer.byteLength(fileContent));
    assert.equal(body.file.content, fileContent);
  });
});