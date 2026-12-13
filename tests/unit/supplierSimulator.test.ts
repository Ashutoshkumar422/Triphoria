import { beforeEach, describe, expect, it } from 'vitest';
import {
  resetSupplierFailureCounters,
  simulateSupplierResponse,
  SupplierSimulationError,
} from '../../apps/backend/src/suppliers/supplierSimulator';

describe('Mock Supplier Simulator', () => {
  beforeEach(() => {
    resetSupplierFailureCounters();
  });

  it('returns normal deterministic hotel datasets for known and fallback cities', async () => {
    const delhiA = await simulateSupplierResponse({
      supplier: 'Supplier A',
      city: 'Delhi',
      config: { mode: 'normal', delayMs: 0, timeoutMs: 8000, failAttempts: 0 },
    });
    const delhiB = await simulateSupplierResponse({
      supplier: 'Supplier B',
      city: 'Delhi',
      config: { mode: 'normal', delayMs: 0, timeoutMs: 8000, failAttempts: 0 },
    });
    const customCity = await simulateSupplierResponse({
      supplier: 'Supplier A',
      city: 'Pune',
      config: { mode: 'normal', delayMs: 0, timeoutMs: 8000, failAttempts: 0 },
    });

    expect(delhiA.hotels.length).toBeGreaterThan(0);
    expect(delhiB.hotels[0].price).toBeLessThan(delhiA.hotels[0].price);
    expect(customCity.hotels[0].city).toBe('Pune');
  });

  it('supports empty response mode', async () => {
    const res = await simulateSupplierResponse({
      supplier: 'Supplier A',
      city: 'Delhi',
      config: { mode: 'empty', delayMs: 0, timeoutMs: 8000, failAttempts: 0 },
    });
    expect(res).toEqual({ supplier: 'Supplier A', hotels: [] });
  });

  it('supports server error mode', async () => {
    await expect(
      simulateSupplierResponse({
        supplier: 'Supplier B',
        city: 'Delhi',
        config: { mode: 'error', delayMs: 0, timeoutMs: 8000, failAttempts: 0 },
      }),
    ).rejects.toMatchObject({
      statusCode: 500,
      code: 'SUPPLIER_SERVER_ERROR',
    });
  });

  it('fails N times deterministically before succeeding in fail-n mode', async () => {
    const req = {
      supplier: 'Supplier A' as const,
      city: 'Delhi',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
      config: { mode: 'fail-n' as const, delayMs: 0, timeoutMs: 8000, failAttempts: 2 },
    };

    await expect(simulateSupplierResponse(req)).rejects.toBeInstanceOf(SupplierSimulationError);
    await expect(simulateSupplierResponse(req)).rejects.toBeInstanceOf(SupplierSimulationError);

    const thirdAttempt = await simulateSupplierResponse(req);
    expect(thirdAttempt.supplier).toBe('Supplier A');
    expect(thirdAttempt.hotels.length).toBeGreaterThan(0);
  });

  it('aborts delay cleanly when AbortSignal fires', async () => {
    const controller = new AbortController();
    const promise = simulateSupplierResponse({
      supplier: 'Supplier A',
      city: 'Delhi',
      config: { mode: 'timeout', delayMs: 0, timeoutMs: 5000, failAttempts: 0 },
      signal: controller.signal,
    });

    controller.abort();
    await expect(promise).rejects.toMatchObject({ statusCode: 499 });
  });
});

