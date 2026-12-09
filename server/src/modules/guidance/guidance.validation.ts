import { z } from 'zod';
import { parseInput } from '../../utils/validate.js';

export const guidanceThesisIdParamSchema = z.object({
  thesisId: z.uuid({ error: 'Harus berupa UUID' }),
});
export const guidanceScheduleIdParamSchema = z.object({
  id: z.uuid({ error: 'Harus berupa UUID' }),
});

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

// ISO 8601 dengan timezone eksplisit (Z atau +hh:mm).
const ISO_DATETIME_WITH_TIMEZONE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-](\d{2}):(\d{2}))$/i;

/** Mengembalikan `Date` bila string adalah tanggal kalender dan jam yang mungkin, selain itu `null`. */
function parseIsoDateTime(value: string): Date | null {
  const match = ISO_DATETIME_WITH_TIMEZONE.exec(value);
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText = '0', offsetHour, offsetMinute] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  const calendar = new Date(Date.UTC(year, month - 1, day));
  const validCalendar =
    calendar.getUTCFullYear() === year && calendar.getUTCMonth() === month - 1 && calendar.getUTCDate() === day;

  if (
    !validCalendar ||
    Number(hourText) > 23 ||
    Number(minuteText) > 59 ||
    Number(secondText) > 59 ||
    (offsetHour !== undefined && (Number(offsetHour) > 23 || Number(offsetMinute) > 59))
  ) {
    return null;
  }

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Waktu ISO 8601 dengan timezone yang harus berada di masa depan. */
function futureDateTime(field: string) {
  return z.string({ error: `${field} wajib berupa tanggal ISO 8601 dengan timezone` }).transform((value, ctx) => {
    const date = parseIsoDateTime(value);
    if (!date) {
      ctx.addIssue({ code: 'custom', message: `${field} tidak valid (format ISO 8601 dengan timezone)` });
      return z.NEVER;
    }
    if (date.getTime() <= Date.now()) {
      ctx.addIssue({ code: 'custom', message: `${field} harus berupa waktu di masa depan` });
      return z.NEVER;
    }
    return date;
  });
}

function reasonField(label: string) {
  return z
    .string({ error: `${label} wajib berupa teks` })
    .trim()
    .min(MIN_REASON_LENGTH, `${label} minimal ${MIN_REASON_LENGTH} karakter`)
    .max(MAX_REASON_LENGTH, `${label} maksimal ${MAX_REASON_LENGTH} karakter`);
}

export const createScheduleBodySchema = z.object({
  scheduledAt: futureDateTime('scheduledAt'),
  topic: z
    .string({ error: 'Topik bimbingan wajib diisi' })
    .trim()
    .min(MIN_TOPIC_LENGTH, `Topik bimbingan minimal ${MIN_TOPIC_LENGTH} karakter`)
    .max(MAX_TOPIC_LENGTH, `Topik bimbingan maksimal ${MAX_TOPIC_LENGTH} karakter`),
  locationOrLink: z
    .string({ error: 'Lokasi atau tautan harus berupa teks' })
    .trim()
    .max(MAX_LOCATION_LENGTH, `Lokasi atau tautan maksimal ${MAX_LOCATION_LENGTH} karakter`)
    .nullish()
    .transform((value) => (value ? value : null)),
});

/** Body kontrak `POST /schedules/:id/decision`. */
export const decisionBodySchema = z.object({
  action: z.enum(['CONFIRM', 'REJECT'], { error: 'action harus CONFIRM atau REJECT' }),
  reason: reasonField('Alasan penolakan').optional(),
});

/** Body kontrak `POST /schedules/:id/reschedule`. Format waktu diperiksa ulang di service. */
export const rescheduleBodySchema = z.object({
  proposedTime: z
    .string({ error: 'proposedTime wajib berupa tanggal ISO 8601 dengan timezone' })
    .refine((value) => parseIsoDateTime(value) !== null, 'proposedTime tidak valid (format ISO 8601 dengan timezone)'),
  reason: reasonField('Alasan reschedule').optional(),
});

/** Body kontrak `POST /schedules/:id/reschedule-response`. */
export const rescheduleResponseBodySchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE'], { error: 'action harus ACCEPT atau DECLINE' }),
});

/** Body kontrak `POST /schedules/:id/cancel`. */
export const cancelBodySchema = z.object({
  reason: reasonField('Alasan pembatalan'),
});

const internalRescheduleSchema = z.object({
  proposedTime: futureDateTime('proposedTime'),
  reason: reasonField('Alasan reschedule').optional(),
});

export function validateGuidanceReason(reason: unknown, fieldName = 'Alasan'): string {
  return parseInput(z.object({ reason: reasonField(fieldName) }), { reason }).reason;
}

export function validateGuidanceScheduleInput(input: unknown): GuidanceScheduleInput {
  return parseInput(createScheduleBodySchema, input);
}

/** Input memakai nama field kontrak (`proposedTime`); hasilnya dipetakan ke kolom `proposedAt`. */
export function validateGuidanceRescheduleInput(input: unknown): GuidanceRescheduleInput {
  const { proposedTime: proposedAt, reason } = parseInput(internalRescheduleSchema, input);
  return reason === undefined ? { proposedAt } : { proposedAt, reason };
}
