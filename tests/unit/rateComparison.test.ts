import { describe, expect, it } from 'vitest';
import {
  filterValidHotels,
  formatCurrency,
  selectBestHotel,
  selectCheapestFromSupplier,
} from '@hotel-rate-comparator/shared/comparison';
import type { SupplierExecutionResult } from '@hotel-rate-comparator/shared';

describe('Rate Comparison Logic', () => {
  it('selects Supplier A when Supplier A is cheaper', () => {
    const results: SupplierExecutionResult[] = [
      {
        supplier: 'Supplier A',
        status: 'SUCCESS',
        durationMs: 100,
        hotels: [{ hotelId: 'H1', name: 'Hotel Sunrise', price: 3900, currency: 'INR', city: 'Delhi' }],
        cheapestHotel: {
          hotelId: 'H1',
          name: 'Hotel Sunrise',
          price: 3900,
          currency: 'INR',
          city: 'Delhi',
          supplier: 'Supplier A',
        },
      },
      {
        supplier: 'Supplier B',
        status: 'SUCCESS',
        durationMs: 120,
        hotels: [{ hotelId: 'H1', name: 'Hotel Sunrise', price: 4200, currency: 'INR', city: 'Delhi' }],
        cheapestHotel: {
          hotelId: 'H1',
          name: 'Hotel Sunrise',
          price: 4200,
          currency: 'INR',
          city: 'Delhi',
          supplier: 'Supplier B',
        },
      },
    ];

    const { bestHotel, tieBreakApplied } = selectBestHotel(results);
    expect(bestHotel?.supplier).toBe('Supplier A');
    expect(bestHotel?.price).toBe(3900);
    expect(tieBreakApplied).toBe(false);
  });

  it('selects Supplier B when Supplier B is cheaper', () => {
    const results: SupplierExecutionResult[] = [
      {
        supplier: 'Supplier A',
        status: 'SUCCESS',
        durationMs: 100,
        hotels: [{ hotelId: 'H1', name: 'Hotel Sunrise', price: 4500, currency: 'INR', city: 'Delhi' }],
        cheapestHotel: null,
      },
      {
        supplier: 'Supplier B',
        status: 'SUCCESS',
        durationMs: 110,
        hotels: [{ hotelId: 'H1', name: 'Hotel Sunrise', price: 4200, currency: 'INR', city: 'Delhi' }],
        cheapestHotel: null,
      },
    ];

    const { bestHotel, tieBreakApplied } = selectBestHotel(results);
    expect(bestHotel?.supplier).toBe('Supplier B');
    expect(bestHotel?.price).toBe(4200);
    expect(tieBreakApplied).toBe(false);
  });

  it('deterministically chooses Supplier A when both suppliers return the same rate', () => {
    const results: SupplierExecutionResult[] = [
      {
        supplier: 'Supplier B',
        status: 'SUCCESS',
        durationMs: 90,
        hotels: [{ hotelId: 'H1', name: 'Garden City Suites', price: 3800, currency: 'INR', city: 'Bengaluru' }],
        cheapestHotel: null,
      },
      {
        supplier: 'Supplier A',
        status: 'SUCCESS',
        durationMs: 110,
        hotels: [{ hotelId: 'H1', name: 'Garden City Suites', price: 3800, currency: 'INR', city: 'Bengaluru' }],
        cheapestHotel: null,
      },
    ];

    const { bestHotel, tieBreakApplied } = selectBestHotel(results);
    expect(bestHotel?.supplier).toBe('Supplier A');
    expect(bestHotel?.price).toBe(3800);
    expect(tieBreakApplied).toBe(true);
  });

  it('filters out invalid, negative, zero, and non-finite prices', () => {
    const valid = filterValidHotels([
      { hotelId: 'BAD1', name: 'Negative', price: -100, currency: 'INR', city: 'Delhi' },
      { hotelId: 'BAD2', name: 'Zero', price: 0, currency: 'INR', city: 'Delhi' },
      { hotelId: 'BAD3', name: 'NaN', price: Number.NaN, currency: 'INR', city: 'Delhi' },
      { hotelId: 'BAD4', name: 'Infinity', price: Number.POSITIVE_INFINITY, currency: 'INR', city: 'Delhi' },
      { hotelId: 'GOOD1', name: 'Valid Hotel', price: 3200, currency: 'INR', city: 'Delhi' },
    ]);

    expect(valid).toHaveLength(1);
    expect(valid[0].hotelId).toBe('GOOD1');
  });

  it('returns null when all supplier results are empty or failed', () => {
    const { bestHotel } = selectBestHotel([
      { supplier: 'Supplier A', status: 'EMPTY', hotels: [], cheapestHotel: null, durationMs: 50 },
      { supplier: 'Supplier B', status: 'FAILED', hotels: [], cheapestHotel: null, durationMs: 80 },
    ]);
    expect(bestHotel).toBeNull();
    expect(selectCheapestFromSupplier('Supplier A', [])).toBeNull();
  });

  it('formats INR currency cleanly', () => {
    expect(formatCurrency(4200, 'INR')).toContain('4,200');
  });
});

