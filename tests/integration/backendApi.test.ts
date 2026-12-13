import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type {
  CancelSearchResponse,
  HotelSearchInput,
  SearchHotelsStartResponse,
  SearchHotelsStatusResponse,
} from '@hotel-rate-comparator/shared';
import { createApp } from '../../apps/backend/src/app';
import { AppError } from '../../apps/backend/src/middleware/errorHandler';
import type { HotelWorkflowService } from '../../apps/backend/src/services/temporalService';
import { resetSupplierFailureCounters } from '../../apps/backend/src/suppliers/supplierSimulator';

function createMockWorkflowService(): HotelWorkflowService {
  return {
    startHotelSearch: vi.fn(async (input: HotelSearchInput): Promise<SearchHotelsStartResponse> => ({
      workflowId: input.workflowId ?? 'hotel-search-delhi-123',
      status: 'RUNNING',
      searchParams: {
        city: input.city,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
      },
    })),
    getHotelSearchStatus: vi.fn(async (workflowId: string): Promise<SearchHotelsStatusResponse> => ({
      workflowId,
      status: 'COMPLETED',
      result: {
        success: true,
        bestHotel: {
          hotelId: 'HOTEL_101',
          name: 'Hotel Sunrise',
          price: 4200,
          currency: 'INR',
          city: 'Delhi',
          supplier: 'Supplier B',
        },
        supplierResults: [],
        metadata: {
          workflowId,
          city: 'Delhi',
          checkIn: '2026-12-20',
          checkOut: '2026-12-23',
          completedAt: '2026-12-13T10:00:00.000Z',
          partialSuccess: false,
          tieBreakApplied: false,
        },
      },
    })),
    cancelHotelSearch: vi.fn(async (workflowId: string): Promise<CancelSearchResponse> => ({
      workflowId,
      status: 'CANCELLING',
      message: 'Hotel search cancellation requested.',
    })),
    checkHealth: vi.fn(async () => ({ connected: true })),
    close: vi.fn(async () => undefined),
  };
}

describe('Backend REST API Integration', () => {
  beforeEach(() => {
    resetSupplierFailureCounters();
  });

  it('GET /health returns service and temporal connectivity status', async () => {
    const workflowService = createMockWorkflowService();
    const { app } = createApp({ workflowService });

    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.temporal).toEqual({ connected: true });
  });

  it('POST /api/search-hotels validates input and starts workflow', async () => {
    const workflowService = createMockWorkflowService();
    const { app } = createApp({ workflowService });

    const res = await request(app).post('/api/search-hotels').send({
      city: 'Delhi',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
    });

    expect(res.status).toBe(202);
    expect(res.body.workflowId).toBe('hotel-search-delhi-123');
    expect(res.body.status).toBe('RUNNING');
  });

  it('POST /api/search-hotels rejects invalid city, missing checkIn, and invalid date range', async () => {
    const workflowService = createMockWorkflowService();
    const { app } = createApp({ workflowService });

    const invalidCity = await request(app).post('/api/search-hotels').send({
      city: '12345',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
    });
    expect(invalidCity.status).toBe(400);
    expect(invalidCity.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidCity.body.error.details.city).toBeDefined();

    const missingCheckIn = await request(app).post('/api/search-hotels').send({
      city: 'Delhi',
      checkOut: '2026-12-23',
    });
    expect(missingCheckIn.status).toBe(400);

    const invalidRange = await request(app).post('/api/search-hotels').send({
      city: 'Delhi',
      checkIn: '2026-12-23',
      checkOut: '2026-12-20',
    });
    expect(invalidRange.status).toBe(400);
    expect(invalidRange.body.error.details.checkOut).toBeDefined();
  });

  it('POST /api/search-hotels returns 409 on duplicate workflow ID and 503 when Temporal is unavailable', async () => {
    const workflowService = createMockWorkflowService();
    vi.mocked(workflowService.startHotelSearch).mockRejectedValueOnce(
      new AppError(409, 'DUPLICATE_WORKFLOW_ID', 'Duplicate workflow ID'),
    );
    const { app } = createApp({ workflowService });

    const dupRes = await request(app).post('/api/search-hotels').send({
      city: 'Delhi',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
      workflowId: 'dup-id-1',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_WORKFLOW_ID');

    vi.mocked(workflowService.startHotelSearch).mockRejectedValueOnce(
      new AppError(503, 'TEMPORAL_UNAVAILABLE', 'Workflow engine unavailable'),
    );
    const unavailableRes = await request(app).post('/api/search-hotels').send({
      city: 'Delhi',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
    });
    expect(unavailableRes.status).toBe(503);
    expect(unavailableRes.body.error.code).toBe('TEMPORAL_UNAVAILABLE');
  });

  it('GET /api/search-hotels/:workflowId returns workflow result and 404 when not found', async () => {
    const workflowService = createMockWorkflowService();
    const { app } = createApp({ workflowService });

    const found = await request(app).get('/api/search-hotels/hotel-search-delhi-123');
    expect(found.status).toBe(200);
    expect(found.body.status).toBe('COMPLETED');
    expect(found.body.result.bestHotel.price).toBe(4200);

    vi.mocked(workflowService.getHotelSearchStatus).mockRejectedValueOnce(
      new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found'),
    );
    const missing = await request(app).get('/api/search-hotels/missing-id');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('WORKFLOW_NOT_FOUND');
  });

  it('POST /api/search-hotels/:workflowId/cancel handles active and already-completed workflows', async () => {
    const workflowService = createMockWorkflowService();
    const { app } = createApp({ workflowService });

    const cancelled = await request(app).post('/api/search-hotels/wf-1/cancel');
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('CANCELLING');

    vi.mocked(workflowService.cancelHotelSearch).mockRejectedValueOnce(
      new AppError(409, 'WORKFLOW_ALREADY_COMPLETED', 'Already completed'),
    );
    const conflict = await request(app).post('/api/search-hotels/wf-1/cancel');
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('WORKFLOW_ALREADY_COMPLETED');
  });

  it('GET /supplierA/hotels and /supplierB/hotels support normal, empty, error, and fail-n modes', async () => {
    const workflowService = createMockWorkflowService();
    let modeA: 'normal' | 'empty' | 'error' | 'fail-n' = 'normal';
    let modeB: 'normal' | 'empty' | 'error' | 'fail-n' = 'normal';

    const { app } = createApp({
      workflowService,
      resolveSupplierConfig: (supplier) => ({
        mode: supplier === 'Supplier A' ? modeA : modeB,
        delayMs: 0,
        timeoutMs: 8000,
        failAttempts: 2,
      }),
    });

    const resA = await request(app).get('/supplierA/hotels?city=Delhi');
    expect(resA.status).toBe(200);
    expect(resA.body.supplier).toBe('Supplier A');
    expect(resA.body.hotels.length).toBeGreaterThan(0);

    modeB = 'empty';
    const resBEmpty = await request(app).get('/supplierB/hotels?city=Delhi');
    expect(resBEmpty.status).toBe(200);
    expect(resBEmpty.body.hotels).toEqual([]);

    modeB = 'error';
    const resBError = await request(app).get('/supplierB/hotels?city=Delhi');
    expect(resBError.status).toBe(500);

    modeA = 'fail-n';
    const fail1 = await request(app).get('/supplierA/hotels?city=Delhi&checkIn=2026-12-20&checkOut=2026-12-23');
    const fail2 = await request(app).get('/supplierA/hotels?city=Delhi&checkIn=2026-12-20&checkOut=2026-12-23');
    const ok3 = await request(app).get('/supplierA/hotels?city=Delhi&checkIn=2026-12-20&checkOut=2026-12-23');
    expect(fail1.status).toBe(503);
    expect(fail2.status).toBe(503);
    expect(ok3.status).toBe(200);
  });
});

