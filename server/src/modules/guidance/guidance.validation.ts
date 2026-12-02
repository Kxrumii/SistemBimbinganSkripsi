import { AppError } from '../../utils/appError.js';

export type GuidanceScheduleInput = {
  topic: string;
  scheduledAt: Date;
  locationOrLink: string | null;
};

export type GuidanceRescheduleInput = {
  proposedAt: Date;
};

const MAX_TOPIC_LENGTH = 255;
const MAX_LOCATION_LENGTH = 255;

// API harus mengirim ISO 8601 dengan timezone eksplisit,
// misalnya 2026-12-03T09:00:00+07:00 atau 2026-12-03T02:00:00Z.
const ISO_DATETIME_WITH_TIMEZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i;

function invalidInput(message: string): never {
  throw new AppError(400, 'INVALID_GUIDANCE_INPUT', message);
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
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/i,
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
    ,
    timezone,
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

  if (timezone.toUpperCase() !== 'Z') {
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

  if (typeof data.topic !== 'string' || !data.topic.trim()) {
    invalidInput('Topik bimbingan wajib diisi');
  }

  const topic = data.topic.trim();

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

  return {
    topic,
    scheduledAt: parseDateTime(data.scheduledAt, 'scheduledAt'),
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

  return {
    proposedAt: parseDateTime(data.proposedAt, 'proposedAt'),
  };
}