import {
  ActivityCancellationType,
  ActivityFailure,
  ApplicationFailure,
  CancelledFailure,
  CancellationScope,
  TimeoutFailure,
  isCancellation,
  log,
  proxyActivities,
  sleep,
  workflowInfo,
} from '@temporalio/workflow';
import type {
  HotelComparisonResult,
  HotelSearchInput,
  SupplierExecutionResult,
  SupplierName,
} from '@hotel-rate-comparator/shared';
import { selectBestHotel } from '@hotel-rate-comparator/shared/comparison';
import { SUPPLIER_DEADLINE_MS, SUPPLIER_RETRY_POLICY } from '../constants';

export interface SupplierActivities {
  fetchSupplierAHotels(input: HotelSearchInput): Promise<SupplierExecutionResult>;
  fetchSupplierBHotels(input: HotelSearchInput): Promise<SupplierExecutionResult>;
}

const { fetchSupplierAHotels, fetchSupplierBHotels } = proxyActivities<SupplierActivities>({
  startToCloseTimeout: '5 seconds',
  scheduleToCloseTimeout: '5 seconds',
  cancellationType: ActivityCancellationType.TRY_CANCEL,
  retry: {
    initialInterval: SUPPLIER_RETRY_POLICY.initialInterval,
    backoffCoefficient: SUPPLIER_RETRY_POLICY.backoffCoefficient,
    maximumInterval: SUPPLIER_RETRY_POLICY.maximumInterval,
    maximumAttempts: SUPPLIER_RETRY_POLICY.maximumAttempts,
    nonRetryableErrorTypes: [...SUPPLIER_RETRY_POLICY.nonRetryableErrorTypes],
  },
});

function extractFailureDetails(err: unknown): {
  isTimeout: boolean;
  errorCode: string;
  errorMessage: string;
} {
  if (err instanceof ActivityFailure) {
    if (err.cause instanceof TimeoutFailure) {
      return {
        isTimeout: true,
        errorCode: 'SUPPLIER_TIMEOUT',
        errorMessage: 'Supplier request exceeded the execution timeout.',
      };
    }
    if (err.cause instanceof ApplicationFailure) {
      return {
        isTimeout: false,
        errorCode: err.cause.type ?? 'SUPPLIER_ERROR',
        errorMessage: err.cause.message || 'Supplier returned an error.',
      };
    }
    return {
      isTimeout: false,
      errorCode: 'SUPPLIER_ACTIVITY_FAILED',
      errorMessage: err.cause?.message || err.message || 'Supplier activity failed.',
    };
  }

  if (err instanceof Error) {
    return {
      isTimeout: false,
      errorCode: 'SUPPLIER_ERROR',
      errorMessage: err.message,
    };
  }

  return {
    isTimeout: false,
    errorCode: 'SUPPLIER_UNKNOWN_ERROR',
    errorMessage: 'Unknown supplier error.',
  };
}

async function executeSupplierWithDeadline(
  supplier: SupplierName,
  activityCall: (input: HotelSearchInput) => Promise<SupplierExecutionResult>,
  input: HotelSearchInput,
  workflowId: string,
  deadlineMs: number,
): Promise<SupplierExecutionResult> {
  const startTime = Date.now();
  const supplierScope = new CancellationScope();
  const timerScope = new CancellationScope();
  let timedOut = false;

  const activityPromise = supplierScope.run(() => activityCall(input));
  // Ensure cancelling supplierScope on deadline timeout never creates an unhandled rejection.
  activityPromise.catch(() => undefined);

  const timeoutPromise = timerScope
    .run(() => sleep(deadlineMs))
    .then(() => {
      timedOut = true;
      log.warn('Supplier exceeded response deadline; cancelling slow activity', {
        workflowId,
        supplier,
        deadlineMs,
      });
      supplierScope.cancel();
      return null;
    })
    .catch((err) => {
      if (isCancellation(err)) {
        return null;
      }
      throw err;
    });

  try {
    const winner = await Promise.race([activityPromise, timeoutPromise]);

    // Cancel the timer immediately when the activity wins the race.
    if (!timedOut) {
      timerScope.cancel();
    }

    if (CancellationScope.current().consideredCancelled) {
      throw new CancelledFailure('Hotel rate comparison workflow was cancelled.');
    }

    if (timedOut || winner === null) {
      return {
        supplier,
        status: 'TIMEOUT',
        hotels: [],
        cheapestHotel: null,
        durationMs: Date.now() - startTime,
        errorCode: 'SUPPLIER_TIMEOUT',
        errorMessage: `${supplier} exceeded the ${deadlineMs}ms response deadline and was cancelled.`,
      };
    }

    return winner;
  } catch (err) {
    timerScope.cancel();

    // Never swallow workflow-level cancellation (Requirement 6.G).
    if (CancellationScope.current().consideredCancelled || isCancellation(err)) {
      log.warn('Supplier activity interrupted due to workflow cancellation', {
        workflowId,
        supplier,
      });
      throw err;
    }

    const details = extractFailureDetails(err);
    if (details.isTimeout || timedOut) {
      log.warn('Supplier activity timed out', {
        workflowId,
        supplier,
        errorMessage: details.errorMessage,
      });
      return {
        supplier,
        status: 'TIMEOUT',
        hotels: [],
        cheapestHotel: null,
        durationMs: Date.now() - startTime,
        errorCode: 'SUPPLIER_TIMEOUT',
        errorMessage: details.errorMessage,
      };
    }

    log.error('Supplier activity failed', {
      workflowId,
      supplier,
      errorCode: details.errorCode,
      errorMessage: details.errorMessage,
    });

    return {
      supplier,
      status: 'FAILED',
      hotels: [],
      cheapestHotel: null,
      durationMs: Date.now() - startTime,
      errorCode: details.errorCode,
      errorMessage: details.errorMessage,
    };
  }
}

export async function hotelRateComparisonWorkflow(
  input: HotelSearchInput,
): Promise<HotelComparisonResult> {
  const { workflowId } = workflowInfo();

  log.info('Starting hotelRateComparisonWorkflow', {
    workflowId,
    city: input.city,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
  });

  // Execute both supplier activities concurrently without waiting for either first.
  const supplierResults = await Promise.all([
    executeSupplierWithDeadline(
      'Supplier A',
      fetchSupplierAHotels,
      input,
      workflowId,
      SUPPLIER_DEADLINE_MS,
    ),
    executeSupplierWithDeadline(
      'Supplier B',
      fetchSupplierBHotels,
      input,
      workflowId,
      SUPPLIER_DEADLINE_MS,
    ),
  ]);

  if (CancellationScope.current().consideredCancelled) {
    throw new CancelledFailure('Hotel rate comparison workflow was cancelled.');
  }

  const { bestHotel, tieBreakApplied } = selectBestHotel(supplierResults);
  const completedAt = new Date().toISOString();

  const anyFailedOrTimedOut = supplierResults.some(
    (res) => res.status === 'FAILED' || res.status === 'TIMEOUT',
  );
  const allFailedOrTimedOut = supplierResults.every(
    (res) => res.status === 'FAILED' || res.status === 'TIMEOUT',
  );

  if (bestHotel) {
    log.info('Hotel rate comparison completed with best rate', {
      workflowId,
      supplier: bestHotel.supplier,
      hotelId: bestHotel.hotelId,
      price: bestHotel.price,
      tieBreakApplied,
      partialSuccess: anyFailedOrTimedOut,
    });

    return {
      success: true,
      bestHotel,
      supplierResults,
      metadata: {
        workflowId,
        city: input.city,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        completedAt,
        partialSuccess: anyFailedOrTimedOut,
        tieBreakApplied,
      },
    };
  }

  if (allFailedOrTimedOut) {
    log.error('All hotel suppliers failed or timed out', { workflowId });
    return {
      success: false,
      bestHotel: null,
      supplierResults,
      errorCode: 'ALL_SUPPLIERS_FAILED',
      errorMessage: 'Both Supplier A and Supplier B failed to return hotel rates.',
      metadata: {
        workflowId,
        city: input.city,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        completedAt,
        partialSuccess: false,
        tieBreakApplied: false,
      },
    };
  }

  log.info('No hotels found across suppliers', { workflowId });
  return {
    success: false,
    bestHotel: null,
    supplierResults,
    errorCode: 'NO_HOTELS_FOUND',
    errorMessage: `No hotels found in ${input.city} for ${input.checkIn} to ${input.checkOut}.`,
    metadata: {
      workflowId,
      city: input.city,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      completedAt,
      partialSuccess: anyFailedOrTimedOut,
      tieBreakApplied: false,
    },
  };
}
