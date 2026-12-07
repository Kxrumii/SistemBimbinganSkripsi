import { z } from 'zod';
import { AppError } from '../../utils/appError.js';

export const guidanceThesisIdParamSchema = z.object({ thesisId: z.uuid() });
export const guidanceScheduleIdParamSchema = z.object({ id: z.uuid() });

export type GuidanceScheduleInput = {
  topic: string;
  scheduledAt: Date;
  locationOrLink: string | null;
};

export type GuidanceRescheduleInput = {
  proposedAt: Date;
  reason?: string;
};

const MIN_TOPIC_LENGTH = 3;
const MAX_TOPIC_LENGTH = 200;
const MAX_LOCATION_LENGTH = 255;
const MIN_REASON_LENGTH = 3;
const MAX_REASON_LENGTH = 500;

// ISO 8601 dengan timezone eksplisit.
const ISO_DATETIME_WITH_TIMEZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i;

function invalidInput(message: string): never {
  throw new AppError(400, 'VALIDATION_ERROR', message);
}

function parseDateTime(value: unknown, fieldName: string): Date {
  if (
    typeof value !== 'string' ||
    !ISO_DATETIME_WITH_TIMEZONE.test(value)
  ) {
    invalidInput(
      `${fieldName} harus berupa tanggal ISO 8601 dengan timezone`,
    );
  }

  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:(Z)|([+-])(\d{2}):(\d{2}))$/i,
  );

  if (!match) {
    invalidInput(`${fieldName} tidak valid`);
  }

  const [
    ,
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
    secondText = '0',
    utcMarker,
    ,
    offsetHourText,
    offsetMinuteText,
  ] = match;

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);

  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  const validCalendarDate =
    calendarDate.getUTCFullYear() === year &&
    calendarDate.getUTCMonth() === month - 1 &&
    calendarDate.getUTCDate() === day;

  if (
    !validCalendarDate ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    invalidInput(`${fieldName} tidak valid`);
  }

  if (utcMarker?.toUpperCase() !== 'Z') {
    const offsetHour = Number(offsetHourText);
    const offsetMinute = Number(offsetMinuteText);

    if (offsetHour > 23 || offsetMinute > 59) {
      invalidInput(`${fieldName} memiliki timezone yang tidak valid`);
    }
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    invalidInput(`${fieldName} tidak valid`);
  }

  return date;
}

function validateFutureDate(date: Date, fieldName: string): void {
  if (date.getTime() <= Date.now()) {
    invalidInput(`${fieldName} harus berupa waktu di masa depan`);
  }
}

export function validateGuidanceReason(
  reason: unknown,
  fieldName = 'Alasan',
): string {
  if (typeof reason !== 'string') {
    invalidInput(`${fieldName} wajib berupa teks`);
  }

  const trimmedReason = reason.trim();

  if (
    trimmedReason.length < MIN_REASON_LENGTH ||
    trimmedReason.length > MAX_REASON_LENGTH
  ) {
    invalidInput(
      `${fieldName} harus terdiri dari ${MIN_REASON_LENGTH}-${MAX_REASON_LENGTH} karakter`,
    );
  }

  return trimmedReason;
}

export function validateGuidanceScheduleInput(
  input: unknown,
): GuidanceScheduleInput {
  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input)
  ) {
    invalidInput('Data jadwal harus berupa object');
  }

  const data = input as Record<string, unknown>;

  if (typeof data.topic !== 'string') {
    invalidInput('Topik bimbingan wajib diisi');
  }

  const topic = data.topic.trim();

  if (topic.length < MIN_TOPIC_LENGTH) {
    invalidInput(
      `Topik bimbingan minimal ${MIN_TOPIC_LENGTH} karakter`,
    );
  }

  if (topic.length > MAX_TOPIC_LENGTH) {
    invalidInput(
      `Topik bimbingan maksimal ${MAX_TOPIC_LENGTH} karakter`,
    );
  }

  let locationOrLink: string | null = null;

  if (data.locationOrLink !== undefined && data.locationOrLink !== null) {
    if (typeof data.locationOrLink !== 'string') {
      invalidInput('Lokasi atau link harus berupa teks');
    }

    locationOrLink = data.locationOrLink.trim() || null;

    if (
      locationOrLink !== null &&
      locationOrLink.length > MAX_LOCATION_LENGTH
    ) {
      invalidInput(
        `Lokasi atau link maksimal ${MAX_LOCATION_LENGTH} karakter`,
      );
    }
  }

  const scheduledAt = parseDateTime(
    data.scheduledAt,
    'scheduledAt',
  );

  validateFutureDate(scheduledAt, 'scheduledAt');

  return {
    topic,
    scheduledAt,
    locationOrLink,
  };
}

export function validateGuidanceRescheduleInput(
  input: unknown,
): GuidanceRescheduleInput {
  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input)
  ) {
    invalidInput('Data reschedule harus berupa object');
  }

  const data = input as Record<string, unknown>;
  const proposedAt = parseDateTime(
    data.proposedAt,
    'proposedAt',
  );

  validateFutureDate(proposedAt, 'proposedAt');

  const reason =
    data.reason === undefined
      ? undefined
      : validateGuidanceReason(data.reason, 'Alasan reschedule');

  return {
    proposedAt,
    ...(reason !== undefined ? { reason } : {}),
  };
}