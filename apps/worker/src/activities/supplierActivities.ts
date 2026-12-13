import { ApplicationFailure, CancelledFailure, Context, log } from '@temporalio/activity';
import {
  filterValidHotels,
  supplierApiResponseSchema,
  type HotelSearchInput,
  type SupplierExecutionResult,
  type SupplierName,
} from '@hotel-rate-comparator/shared';
import { selectCheapestFromSupplier } from '@hotel-rate-comparator/shared/comparison';
import { getWorkerEnv } from '../config/env';

export interface ActivityDependencies {
  apiBaseUrl?: string;
  fetchFn?: typeof fetch;
}

async function fetchSupplierHotels(
  supplier: SupplierName,
  endpointPath: '/supplierA/hotels' | '/supplierB/hotels',
  input: HotelSearchInput,
  deps: ActivityDependencies = {},
): Promise<SupplierExecutionResult> {
  const ctx = Context.current();
  const { workflowExecution, attempt } = ctx.info;
  const workflowId = workflowExecution?.workflowId ?? 'unknown-workflow';
  const startTime = Date.now();

  const apiBaseUrl = (deps.apiBaseUrl ?? getWorkerEnv().apiBaseUrl).replace(/\/+$/, '');
  const fetchFn = deps.fetchFn ?? fetch;

  const url = new URL(`${apiBaseUrl}${endpointPath}`);
  url.searchParams.set('city', input.city);
  url.searchParams.set('checkIn', input.checkIn);
  url.searchParams.set('checkOut', input.checkOut);

  log.info('Fetching hotel rates from supplier', {
    workflowId,
    supplier,
    attempt,
    city: input.city,
  });

  let response: Response;
  try {
    response = await fetchFn(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-Workflow-Id': workflowId,
      },
      signal: ctx.cancellationSignal,
    });
  } catch (err) {
    if (ctx.cancellationSignal.aborted) {
      log.warn('Supplier HTTP fetch aborted due to cancellation', {
        workflowId,
        supplier,
        attempt,
      });
      throw new CancelledFailure(`${supplier} request cancelled.`);
    }

    const message = err instanceof Error ? err.message : 'Network error calling supplier.';
    log.error('Supplier network error', {
      workflowId,
      supplier,
      attempt,
      errorMessage: message,
    });
    throw ApplicationFailure.retryable(
      `${supplier} network failure: ${message}`,
      'RetryableSupplierError',
    );
  }

  if (!response.ok) {
    const isClientError = response.status >= 400 && response.status < 500;
    const errorText = await response.text().catch(() => '');
    const message = `${supplier} responded with HTTP ${response.status}${errorText ? `: ${errorText.slice(0, 200)}` : ''}`;

    log.error('Supplier returned non-OK status', {
      workflowId,
      supplier,
      attempt,
      statusCode: response.status,
      retryable: !isClientError,
    });

    if (isClientError) {
      throw ApplicationFailure.nonRetryable(message, 'NonRetryableSupplierError');
    }

    throw ApplicationFailure.retryable(message, 'RetryableSupplierError');
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    log.error('Supplier returned malformed JSON', {
      workflowId,
      supplier,
      attempt,
    });
    throw ApplicationFailure.nonRetryable(
      `${supplier} returned invalid JSON payload.`,
      'NonRetryableSupplierError',
    );
  }

  const rawRecord = payload as { supplier?: unknown; hotels?: unknown };
  if (!rawRecord || typeof rawRecord !== 'object' || !Array.isArray(rawRecord.hotels)) {
    log.error('Supplier response missing hotels array', {
      workflowId,
      supplier,
      attempt,
    });
    throw ApplicationFailure.nonRetryable(
      `${supplier} returned an invalid response structure.`,
      'NonRetryableSupplierError',
    );
  }

  if (rawRecord.hotels.length === 0) {
    const durationMs = Date.now() - startTime;
    log.info('Supplier returned zero hotels', {
      workflowId,
      supplier,
      attempt,
      durationMs,
    });
    return {
      supplier,
      status: 'EMPTY',
      hotels: [],
      cheapestHotel: null,
      durationMs,
      attempts: attempt,
    };
  }

  const validHotels = filterValidHotels(rawRecord.hotels);
  if (validHotels.length === 0) {
    log.error('Supplier returned only invalid or negative hotel prices', {
      workflowId,
      supplier,
      attempt,
    });
    throw ApplicationFailure.nonRetryable(
      `${supplier} returned invalid or negative hotel prices.`,
      'NonRetryableSupplierError',
    );
  }

  // Validate normalized structure against shared schema.
  const schemaCheck = supplierApiResponseSchema.safeParse({
    supplier,
    hotels: validHotels,
  });

  if (!schemaCheck.success) {
    throw ApplicationFailure.nonRetryable(
      `${supplier} response failed validation.`,
      'NonRetryableSupplierError',
    );
  }

  const cheapestHotel = selectCheapestFromSupplier(supplier, schemaCheck.data.hotels);
  const durationMs = Date.now() - startTime;

  log.info('Supplier fetch succeeded', {
    workflowId,
    supplier,
    attempt,
    durationMs,
    hotelCount: schemaCheck.data.hotels.length,
    cheapestPrice: cheapestHotel?.price,
  });

  return {
    supplier,
    status: 'SUCCESS',
    hotels: schemaCheck.data.hotels,
    cheapestHotel,
    durationMs,
    attempts: attempt,
  };
}

export function createSupplierActivities(deps: ActivityDependencies = {}) {
  return {
    async fetchSupplierAHotels(input: HotelSearchInput): Promise<SupplierExecutionResult> {
      return fetchSupplierHotels('Supplier A', '/supplierA/hotels', input, deps);
    },
    async fetchSupplierBHotels(input: HotelSearchInput): Promise<SupplierExecutionResult> {
      return fetchSupplierHotels('Supplier B', '/supplierB/hotels', input, deps);
    },
  };
}

export const { fetchSupplierAHotels, fetchSupplierBHotels } = createSupplierActivities();
