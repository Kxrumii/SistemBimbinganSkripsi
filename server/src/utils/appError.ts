/**
 * Kode error yang boleh dikirim ke klien beserta status HTTP-nya.
 * Sumber kebenaran: tabel "Kode error" di docs/design/api-contract.md §1.
 * `appError.test.ts` memastikan daftar ini sama persis dengan tabel tersebut.
 */
export const ERROR_CODE_STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  FORBIDDEN: 403,
  CSRF_INVALID: 403,
  NOT_FOUND: 404,
  ACTIVE_SUBMISSION_EXISTS: 409,
  INVALID_STATE_TRANSITION: 409,
  SCHEDULE_CONFLICT: 409,
  SUPERVISOR_REQUIRED: 409,
  THESIS_COMPLETED: 409,
  THESIS_CANCELLED: 409,
  THESIS_ALREADY_EXISTS: 409,
  EMAIL_ALREADY_USED: 409,
  NOTE_ALREADY_CORRECTED: 409,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_FILE_TYPE: 415,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_CODE_STATUS;

/** Status HTTP yang sah untuk `code` tertentu, mis. `ErrorStatus<'NOT_FOUND'>` = `404`. */
export type ErrorStatus<C extends ErrorCode = ErrorCode> = (typeof ERROR_CODE_STATUS)[C];

/**
 * Field-level validation detail exposed to clients (api-contract: only on VALIDATION_ERROR).
 */
export interface AppErrorDetail {
  field: string;
  message: string;
}

/**
 * Operational application error with safe HTTP status code and machine-readable code.
 *
 * `code` hanya menerima kode dari kontrak API, dan `statusCode` harus cocok dengan kode
 * tersebut. Kode di luar kontrak (mis. `SUBMISSION_NOT_FOUND`) atau pasangan yang salah
 * (mis. `403` dengan `NOT_FOUND`) gagal di typecheck.
 */
export class AppError<C extends ErrorCode = ErrorCode> extends Error {
  public readonly statusCode: ErrorStatus<C>;
  public readonly code: C;
  public readonly details?: AppErrorDetail[];

  constructor(statusCode: ErrorStatus<C>, code: C, message: string, details?: AppErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    if (details && details.length > 0) {
      this.details = details;
    }
  }
}
