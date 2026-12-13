import { describe, expect, it } from 'vitest';
import {
  createSearchHotelsSchema,
  hotelOfferSchema,
  isValidCalendarDate,
  supplierApiResponseSchema,
} from '@hotel-rate-comparator/shared';

describe('Validation Schemas', () => {
  const referenceDate = new Date(2026, 11, 13); // 2026-12-13
  const schema = createSearchHotelsSchema(referenceDate);

  it('accepts valid search input', () => {
    const parsed = schema.safeParse({
      city: 'Delhi',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.city).toBe('Delhi');
    }
  });

  it('rejects invalid cities such as empty, too short, numeric, or symbolic', () => {
    for (const invalidCity of ['', 'A', '12345', '!!!']) {
      const result = schema.safeParse({
        city: invalidCity,
        checkIn: '2026-12-20',
        checkOut: '2026-12-23',
      });
      expect(result.success).toBe(false);
    }
  });

  it('rejects missing check-in date', () => {
    const result = schema.safeParse({
      city: 'Mumbai',
      checkOut: '2026-12-23',
    });
    expect(result.success).toBe(false);
  });

  it('rejects check-in date in the past', () => {
    const result = schema.safeParse({
      city: 'Mumbai',
      checkIn: '2026-12-10',
      checkOut: '2026-12-23',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === 'checkIn')).toBe(true);
    }
  });

  it('rejects invalid date range where checkOut <= checkIn', () => {
    const sameDay = schema.safeParse({
      city: 'Goa',
      checkIn: '2026-12-20',
      checkOut: '2026-12-20',
    });
    const earlierDay = schema.safeParse({
      city: 'Goa',
      checkIn: '2026-12-20',
      checkOut: '2026-12-18',
    });

    expect(sameDay.success).toBe(false);
    expect(earlierDay.success).toBe(false);
  });

  it('rejects impossible calendar dates like 2026-02-30', () => {
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-12-20')).toBe(true);
  });

  it('rejects negative or non-finite hotel prices', () => {
    expect(
      hotelOfferSchema.safeParse({
        hotelId: 'H1',
        name: 'Bad Hotel',
        price: -500,
        currency: 'INR',
        city: 'Delhi',
      }).success,
    ).toBe(false);

    expect(
      supplierApiResponseSchema.safeParse({
        supplier: 'Supplier A',
        hotels: [
          {
            hotelId: 'H2',
            name: 'Zero Hotel',
            price: 0,
            currency: 'INR',
            city: 'Delhi',
          },
        ],
      }).success,
    ).toBe(false);
  });
});

