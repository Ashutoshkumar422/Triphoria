import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { bundleWorkflowCode, Worker, type WorkflowBundleWithSourceMap } from '@temporalio/worker';
import { ApplicationFailure, CancelledFailure, Context } from '@temporalio/activity';
import { WorkflowFailedError } from '@temporalio/client';
import type {
  HotelSearchInput,
  SupplierExecutionResult,
  SupplierName,
} from '@hotel-rate-comparator/shared';
import { hotelRateComparisonWorkflow } from '@hotel-rate-comparator/temporal';

function makeSuccessResult(
  supplier: SupplierName,
  price: number,
  hotelName = 'Hotel Sunrise',
  hotelId = 'HOTEL_101',
  city = 'Delhi',
  durationMs = 40,
  attempts = 1,
): SupplierExecutionResult {
  return {
    supplier,
    status: 'SUCCESS',
    durationMs,
    attempts,
    hotels: [
      {
        hotelId,
        name: hotelName,
        price,
        currency: 'INR',
        city,
      },
    ],
    cheapestHotel: {
      hotelId,
      name: hotelName,
      price,
      currency: 'INR',
      city,
      supplier,
    },
  };
}

describe('hotelRateComparisonWorkflow (Temporal Testing SDK)', () => {
  let testEnv: TestWorkflowEnvironment;
  let workflowBundle: WorkflowBundleWithSourceMap;

  const baseInput: HotelSearchInput = {
    city: 'Delhi',
    checkIn: '2026-12-20',
    checkOut: '2026-12-23',
  };

  beforeAll(async () => {
    testEnv = await TestWorkflowEnvironment.createTimeSkipping();
    workflowBundle = await bundleWorkflowCode({
      workflowsPath: path.resolve(
        __dirname,
        '../../packages/temporal/src/workflows/hotelRateComparisonWorkflow.ts',
      ),
    });
  }, 60000);

  afterAll(async () => {
    await testEnv?.teardown();
  });

  async function runWithActivities<T>(
    activities: {
      fetchSupplierAHotels: (input: HotelSearchInput) => Promise<SupplierExecutionResult>;
      fetchSupplierBHotels: (input: HotelSearchInput) => Promise<SupplierExecutionResult>;
    },
    fn: (taskQueue: string) => Promise<T>,
  ): Promise<T> {
    const taskQueue = `test-queue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue,
      workflowBundle,
      activities,
    });

    return worker.runUntil(() => fn(taskQueue));
  }

  it('Test 1: returns Supplier A hotel when Supplier A is cheaper', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => makeSuccessResult('Supplier A', 3900),
        fetchSupplierBHotels: async () => makeSuccessResult('Supplier B', 4200),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-1-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier A');
    expect(result.bestHotel?.price).toBe(3900);
    expect(result.metadata.tieBreakApplied).toBe(false);
  });

  it('Test 2: returns Supplier B hotel when Supplier B is cheaper', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => makeSuccessResult('Supplier A', 4500),
        fetchSupplierBHotels: async () => makeSuccessResult('Supplier B', 4200),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-2-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier B');
    expect(result.bestHotel?.price).toBe(4200);
  });

  it('Test 3: deterministically chooses Supplier A when both suppliers return the same rate', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () =>
          makeSuccessResult('Supplier A', 3800, 'Garden City Suites', 'HOTEL_401', 'Bengaluru'),
        fetchSupplierBHotels: async () =>
          makeSuccessResult('Supplier B', 3800, 'Garden City Suites', 'HOTEL_401', 'Bengaluru'),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-3-${Date.now()}`,
          args: [{ city: 'Bengaluru', checkIn: '2026-12-20', checkOut: '2026-12-23' }],
        }),
    );

    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier A');
    expect(result.bestHotel?.price).toBe(3800);
    expect(result.metadata.tieBreakApplied).toBe(true);
  });

  it('Test 4: returns Supplier B result when Supplier A fails and Supplier B succeeds', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => {
          throw ApplicationFailure.nonRetryable('Supplier A unavailable', 'NonRetryableSupplierError');
        },
        fetchSupplierBHotels: async () => makeSuccessResult('Supplier B', 4200),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-4-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier B');
    expect(result.metadata.partialSuccess).toBe(true);
    const supplierA = result.supplierResults.find((s) => s.supplier === 'Supplier A');
    expect(supplierA?.status).toBe('FAILED');
  });

  it('Test 5: returns structured ALL_SUPPLIERS_FAILED error when both suppliers fail', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => {
          throw ApplicationFailure.nonRetryable('Supplier A down', 'NonRetryableSupplierError');
        },
        fetchSupplierBHotels: async () => {
          throw ApplicationFailure.nonRetryable('Supplier B down', 'NonRetryableSupplierError');
        },
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-5-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(false);
    expect(result.bestHotel).toBeNull();
    expect(result.errorCode).toBe('ALL_SUPPLIERS_FAILED');
    expect(result.supplierResults.every((r) => r.status === 'FAILED')).toBe(true);
  });

  it('Test 6: uses available result when one supplier returns an empty response', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => ({
          supplier: 'Supplier A',
          status: 'EMPTY',
          hotels: [],
          cheapestHotel: null,
          durationMs: 30,
          attempts: 1,
        }),
        fetchSupplierBHotels: async () => makeSuccessResult('Supplier B', 4400),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-6-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier B');
    expect(result.bestHotel?.price).toBe(4400);
  });

  it('Test 7: returns NO_HOTELS_FOUND when both suppliers return empty responses', async () => {
    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => ({
          supplier: 'Supplier A',
          status: 'EMPTY',
          hotels: [],
          cheapestHotel: null,
          durationMs: 25,
          attempts: 1,
        }),
        fetchSupplierBHotels: async () => ({
          supplier: 'Supplier B',
          status: 'EMPTY',
          hotels: [],
          cheapestHotel: null,
          durationMs: 28,
          attempts: 1,
        }),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-7-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(false);
    expect(result.bestHotel).toBeNull();
    expect(result.errorCode).toBe('NO_HOTELS_FOUND');
  });

  it('Test 8: cancels slow supplier (>5s) and proceeds with fast supplier result', async () => {
    let slowActivityCancelled = false;

    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => makeSuccessResult('Supplier A', 4500),
        fetchSupplierBHotels: async () => {
          const ctx = Context.current();
          await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(resolve, 9000);
            ctx.cancellationSignal.addEventListener(
              'abort',
              () => {
                clearTimeout(timer);
                slowActivityCancelled = true;
                reject(new CancelledFailure('Slow supplier cancelled after deadline'));
              },
              { once: true },
            );
          });
          return makeSuccessResult('Supplier B', 3000);
        },
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-8-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier A');
    expect(result.bestHotel?.price).toBe(4500);
    expect(result.metadata.partialSuccess).toBe(true);
    expect(slowActivityCancelled).toBe(true);

    const supplierB = result.supplierResults.find((s) => s.supplier === 'Supplier B');
    expect(supplierB?.status).toBe('TIMEOUT');
  });

  it('Test 9: succeeds when Supplier A fails twice before succeeding on attempt 3', async () => {
    let supplierAAttempts = 0;

    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => {
          supplierAAttempts += 1;
          const attempt = Context.current().info.attempt;
          if (attempt < 3) {
            throw ApplicationFailure.retryable(
              `Transient failure attempt ${attempt}`,
              'RetryableSupplierError',
            );
          }
          return makeSuccessResult('Supplier A', 3700, 'Hotel Sunrise', 'HOTEL_101', 'Delhi', 40, attempt);
        },
        fetchSupplierBHotels: async () => makeSuccessResult('Supplier B', 4200),
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-9-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(supplierAAttempts).toBe(3);
    expect(result.success).toBe(true);
    expect(result.bestHotel?.supplier).toBe('Supplier A');
    expect(result.bestHotel?.price).toBe(3700);
    const supplierA = result.supplierResults.find((s) => s.supplier === 'Supplier A');
    expect(supplierA?.attempts).toBe(3);
  });

  it('Test 10: stops gracefully and cancels outstanding activities when user cancels mid-way', async () => {
    let supplierACancelled = false;
    let supplierBCancelled = false;
    let bothStartedResolve: (() => void) | null = null;
    let startedCount = 0;
    const bothStarted = new Promise<void>((resolve) => {
      bothStartedResolve = resolve;
    });

    const waitForCancellation = (onCancel: () => void) => {
      startedCount += 1;
      if (startedCount === 2) {
        bothStartedResolve?.();
      }
      const ctx = Context.current();
      return new Promise<SupplierExecutionResult>((_resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('Should have been cancelled'));
        }, 10000);
        ctx.cancellationSignal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            onCancel();
            reject(new CancelledFailure('Workflow cancelled by user'));
          },
          { once: true },
        );
      });
    };

    await runWithActivities(
      {
        fetchSupplierAHotels: () => waitForCancellation(() => {
          supplierACancelled = true;
        }),
        fetchSupplierBHotels: () => waitForCancellation(() => {
          supplierBCancelled = true;
        }),
      },
      async (taskQueue) => {
        const handle = await testEnv.client.workflow.start(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-test-10-${Date.now()}`,
          args: [baseInput],
        });

        await bothStarted;
        await handle.cancel();

        await expect(handle.result()).rejects.toBeInstanceOf(WorkflowFailedError);
        const description = await handle.describe();
        expect(description.status.name).toBe('CANCELLED');
      },
    );

    expect(supplierACancelled).toBe(true);
    expect(supplierBCancelled).toBe(true);
  });

  it('executes Supplier A and Supplier B activities concurrently in parallel', async () => {
    const startTimestamps: number[] = [];
    const endTimestamps: number[] = [];

    const result = await runWithActivities(
      {
        fetchSupplierAHotels: async () => {
          startTimestamps.push(Date.now());
          await new Promise((r) => setTimeout(r, 350));
          endTimestamps.push(Date.now());
          return makeSuccessResult('Supplier A', 4100);
        },
        fetchSupplierBHotels: async () => {
          startTimestamps.push(Date.now());
          await new Promise((r) => setTimeout(r, 350));
          endTimestamps.push(Date.now());
          return makeSuccessResult('Supplier B', 4200);
        },
      },
      (taskQueue) =>
        testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-parallel-${Date.now()}`,
          args: [baseInput],
        }),
    );

    expect(result.success).toBe(true);
    expect(startTimestamps).toHaveLength(2);
    expect(endTimestamps).toHaveLength(2);
    // Both started before either finished -> true parallelism
    const maxStart = Math.max(...startTimestamps);
    const minEnd = Math.min(...endTimestamps);
    expect(maxStart).toBeLessThan(minEnd);
  });

  it('supports concurrent hotel search workflows independently', async () => {
    const results = await runWithActivities(
      {
        fetchSupplierAHotels: async (input) =>
          makeSuccessResult('Supplier A', input.city === 'Mumbai' ? 4000 : 4500, 'Hotel', 'H1', input.city),
        fetchSupplierBHotels: async (input) =>
          makeSuccessResult('Supplier B', input.city === 'Mumbai' ? 4600 : 4100, 'Hotel', 'H1', input.city),
      },
      (taskQueue) =>
        Promise.all([
          testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
            taskQueue,
            workflowId: `wf-conc-1-${Date.now()}`,
            args: [{ city: 'Mumbai', checkIn: '2026-12-20', checkOut: '2026-12-23' }],
          }),
          testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
            taskQueue,
            workflowId: `wf-conc-2-${Date.now()}`,
            args: [{ city: 'Delhi', checkIn: '2026-12-21', checkOut: '2026-12-24' }],
          }),
        ]),
    );

    expect(results[0].bestHotel?.supplier).toBe('Supplier A');
    expect(results[1].bestHotel?.supplier).toBe('Supplier B');
  });
});

