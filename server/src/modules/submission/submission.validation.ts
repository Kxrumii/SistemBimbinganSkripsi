export interface CreateSubmissionInput {
  title: string;
  abstract?: string | null;
}

export interface ValidatedSubmissionInput {
  title: string;
  abstract: string | null;
}

export interface ValidationResult {
  success: boolean;
  data?: ValidatedSubmissionInput;
  errors: Record<string, string>;
}

export function validateCreateSubmission(
  input: CreateSubmissionInput,
): ValidationResult {
  const errors: Record<string, string> = {};

  const title = typeof input.title === 'string'
    ? input.title.trim()
    : '';

  const abstract = typeof input.abstract === 'string'
    ? input.abstract.trim()
    : '';

  if (!title) {
    errors.title = 'Judul wajib diisi.';
  } else if (title.length < 10 || title.length > 255) {
    errors.title = 'Judul harus terdiri dari 10 sampai 255 karakter.';
  }

  if (abstract.length > 5000) {
    errors.abstract = 'Abstrak maksimal 5000 karakter.';
  }

  if (Object.keys(errors).length > 0) {
    return {
      success: false,
      errors,
    };
  }

  return {
    success: true,
    data: {
      title,
      abstract: abstract || null,
    },
    errors: {},
  };
}