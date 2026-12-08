export const MAX_REVISION_FILE_SIZE_BYTES = 10_485_760; // 10 MiB (ADR-011)

export const ALLOWED_REVISION_EXTENSIONS = ['.pdf', '.docx'] as const;

export const ALLOWED_REVISION_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export interface RevisionUploadInputFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface RevisionListItem {
  id: string;
  thesisId: string;
  uploadedById: string;
  versionNumber: number;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  summaryOfChanges: string | null;
  uploadedAt: Date;
}

export interface RevisionDownloadMeta {
  id: string;
  thesisId: string;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  fileSizeBytes: number;
}
