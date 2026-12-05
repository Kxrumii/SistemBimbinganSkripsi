/**
 * Field-level validation detail exposed to clients (api-contract: only on VALIDATION_ERROR).
 */
export interface AppErrorDetail {
  field: string;
  message: string;
}

/**
 * Operational application error with safe HTTP status code and machine-readable code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: AppErrorDetail[];

  constructor(statusCode: number, code: string, message: string, details?: AppErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    if (details && details.length > 0) {
      this.details = details;
    }
  }
}
