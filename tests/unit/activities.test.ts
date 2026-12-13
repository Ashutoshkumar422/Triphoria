import { describe, expect, it } from 'vitest';
import { MockActivityEnvironment } from '@temporalio/testing';
import { ApplicationFailure, CancelledFailure } from '@temporalio/activity';
import { createSupplierActivities } from '../../apps/worker/src/activities/supplierActivities';

describe('Temporal Supplier Activities', () => {
  const sampleInput = {
    city: 'Delhi',
    checkIn: '2026-12-20',
    checkOut: '2026-12-23',
  };

  it('fetches and normalizes valid supplier hotels', async () => {
    const env = new MockActivityEnvironment();
    const activities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            supplier: 'Supplier A',
            hotels: [
              { hotelId: 'H1', name: 'Hotel Sunrise', price: 4500, currency: 'INR', city: 'Delhi' },
              { hotelId: 'H2', name: 'Budget Inn', price: 3900, currency: 'INR', city: 'Delhi' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    const result = await env.run(activities.fetchSupplierAHotels, sampleInput);
    expect(result.status).toBe('SUCCESS');
    expect(result.cheapestHotel?.price).toBe(3900);
    expect(result.cheapestHotel?.supplier).toBe('Supplier A');
  });

  it('returns EMPTY status when supplier returns zero hotels', async () => {
    const env = new MockActivityEnvironment();
    const activities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: async () =>
        new Response(JSON.stringify({ supplier: 'Supplier B', hotels: [] }), { status: 200 }),
    });

    const result = await env.run(activities.fetchSupplierBHotels, sampleInput);
    expect(result.status).toBe('EMPTY');
    expect(result.hotels).toEqual([]);
  });

  it('throws retryable ApplicationFailure on HTTP 503', async () => {
    const env = new MockActivityEnvironment();
    const activities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: async () => new Response('Service Unavailable', { status: 503 }),
    });

    await expect(env.run(activities.fetchSupplierAHotels, sampleInput)).rejects.toSatisfy(
      (err: unknown) => err instanceof ApplicationFailure && err.nonRetryable === false,
    );
  });

  it('throws non-retryable ApplicationFailure on HTTP 400 or negative-only prices', async () => {
    const env = new MockActivityEnvironment();

    const badStatusActivities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: async () => new Response('Bad Request', { status: 400 }),
    });

    await expect(
      env.run(badStatusActivities.fetchSupplierAHotels, sampleInput),
    ).rejects.toSatisfy((err: unknown) => err instanceof ApplicationFailure && err.nonRetryable === true);

    const negativePriceActivities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            supplier: 'Supplier A',
            hotels: [
              { hotelId: 'BAD', name: 'Negative Hotel', price: -200, currency: 'INR', city: 'Delhi' },
            ],
          }),
          { status: 200 },
        ),
    });

    await expect(
      env.run(negativePriceActivities.fetchSupplierAHotels, sampleInput),
    ).rejects.toSatisfy((err: unknown) => err instanceof ApplicationFailure && err.nonRetryable === true);
  });

  it('throws non-retryable ApplicationFailure on invalid supplier JSON structure', async () => {
    const env = new MockActivityEnvironment();
    const activities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
    });

    await expect(env.run(activities.fetchSupplierBHotels, sampleInput)).rejects.toSatisfy(
      (err: unknown) => err instanceof ApplicationFailure && err.nonRetryable === true,
    );
  });

  it('aborts HTTP request and throws CancelledFailure on activity cancellation', async () => {
    const env = new MockActivityEnvironment();
    const activities = createSupplierActivities({
      apiBaseUrl: 'http://mock-api.local',
      fetchFn: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    });

    const promise = env.run(activities.fetchSupplierAHotels, sampleInput);
    env.cancel();

    await expect(promise).rejects.toBeInstanceOf(CancelledFailure);
  });
});

