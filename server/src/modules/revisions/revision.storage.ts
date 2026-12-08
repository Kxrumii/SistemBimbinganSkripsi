import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../utils/appError.js';

export function generateStoredRevisionFileName(ext: '.pdf' | '.docx'): string {
  const uniqueId = crypto.randomUUID();
  const timestamp = Date.now();
  return `rev_${timestamp}_${uniqueId}${ext}`;
}

export function resolvePrivateRevisionFilePath(
  uploadDir: string,
  storedFileName: string,
): string {
  const safeFileName = path.basename(storedFileName.trim());
  if (!safeFileName || safeFileName !== storedFileName.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Nama berkas penyimpanan tidak valid');
  }

  const baseDir = path.resolve(uploadDir);
  const resolvedPath = path.resolve(baseDir, safeFileName);
  const baseWithSep = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;

  if (!resolvedPath.startsWith(baseWithSep)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Jalur berkas berada di luar direktori privat');
  }

  return resolvedPath;
}

export async function savePrivateRevisionFile(
  uploadDir: string,
  storedFileName: string,
  buffer: Buffer,
): Promise<string> {
  const baseDir = path.resolve(uploadDir);
  await fsp.mkdir(baseDir, { recursive: true });

  const filePath = resolvePrivateRevisionFilePath(baseDir, storedFileName);
  await fsp.writeFile(filePath, buffer, { flag: 'wx' });
  return filePath;
}

export async function deletePrivateRevisionFile(
  uploadDir: string,
  storedFileName: string,
): Promise<void> {
  const filePath = resolvePrivateRevisionFilePath(uploadDir, storedFileName);
  await fsp.rm(filePath, { force: true });
}

export async function createRevisionReadStream(
  uploadDir: string,
  storedFileName: string,
): Promise<{ stream: fs.ReadStream; size: number }> {
  const filePath = resolvePrivateRevisionFilePath(uploadDir, storedFileName);

  let size: number;
  try {
    await fsp.access(filePath, fs.constants.R_OK);
    size = (await fsp.stat(filePath)).size;
  } catch {
    throw new AppError(404, 'NOT_FOUND', 'Berkas revisi tidak ditemukan di penyimpanan');
  }

  return { stream: fs.createReadStream(filePath), size };
}
