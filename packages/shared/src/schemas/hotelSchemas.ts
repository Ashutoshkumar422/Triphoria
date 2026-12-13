import { z } from 'zod';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CITY_REGEX = /^(?=.*[\p{L}])[\p{L}\s.'-]+$/u;

export function formatLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function createSearchHotelsSchema(referenceDate?: Date) {
  return z
    .object({
      city: z
        .string({ required_error: 'City is required.' })
        .trim()
        .min(2, 'City must be at least 2 characters.')
        .max(80, 'City must be at most 80 characters.')
        .regex(VALID_CITY_REGEX, 'City must contain valid alphabetic characters.'),
      checkIn: z
        .string({ required_error: 'Check-in date is required.' })
        .trim()
        .refine(isValidCalendarDate, 'Check-in date must be a valid YYYY-MM-DD date.'),
      checkOut: z
        .string({ required_error: 'Check-out date is required.' })
        .trim()
        .refine(isValidCalendarDate, 'Check-out date must be a valid YYYY-MM-DD date.'),
      workflowId: z
        .string()
        .trim()
        .min(3, 'Workflow ID must be at least 3 characters.')
        .max(120, 'Workflow ID must be at most 120 characters.')
        .regex(/^[a-zA-Z0-9_-]+$/, 'Workflow ID may only contain letters, numbers, hyphens, and underscores.')
        .optional(),
    })
    .superRefine((data, ctx) => {
      const today = formatLocalDateISO(referenceDate ?? new Date());
      if (isValidCalendarDate(data.checkIn) && data.checkIn < today) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkIn'],
          message: 'Check-in date cannot be in the past.',
        });
      }
      if (
        isValidCalendarDate(data.checkIn) &&
        isValidCalendarDate(data.checkOut) &&
        data.checkOut <= data.checkIn
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkOut'],
          message: 'Check-out date must be later than check-in date.',
        });
      }
    });
}

export const searchHotelsSchema = createSearchHotelsSchema();

export const hotelOfferSchema = z.object({
  hotelId: z.string().trim().min(1),
  name: z.string().trim().min(1),
  price: z.number().finite().positive('Hotel price must be a positive finite number.'),
  currency: z.string().trim().min(1).default('INR'),
  city: z.string().trim().min(1),
});

export const supplierApiResponseSchema = z.object({
  supplier: z.enum(['Supplier A', 'Supplier B']),
  hotels: z.array(hotelOfferSchema),
});

export const supplierQuerySchema = z.object({
  city: z
    .string({ required_error: 'city query parameter is required.' })
    .trim()
    .min(2, 'city must be at least 2 characters.')
    .regex(VALID_CITY_REGEX, 'city must contain valid alphabetic characters.'),
  checkIn: z
    .string()
    .trim()
    .refine(isValidCalendarDate, 'checkIn must be a valid YYYY-MM-DD date.')
    .optional(),
  checkOut: z
    .string()
    .trim()
    .refine(isValidCalendarDate, 'checkOut must be a valid YYYY-MM-DD date.')
    .optional(),
});

export const workflowIdParamSchema = z.object({
  workflowId: z
    .string()
    .trim()
    .min(3, 'Invalid workflowId.')
    .max(128, 'Invalid workflowId.'),
});

