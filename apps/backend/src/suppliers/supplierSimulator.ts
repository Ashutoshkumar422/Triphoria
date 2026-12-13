import type {
  SupplierApiResponse,
  SupplierMode,
  SupplierName,
} from '@hotel-rate-comparator/shared';
import { getMockHotelsForSupplier } from './mockDatasets';

export interface SupplierBehaviorConfig {
  mode: SupplierMode;
  delayMs: number;
  timeoutMs: number;
  failAttempts: number;
}

export interface SupplierSimulationRequest {
  supplier: SupplierName;
  city: string;
  checkIn?: string;
  checkOut?: string;
  config: SupplierBehaviorConfig;
  signal?: AbortSignal;
}

export class SupplierSimulationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'SUPPLIER_SERVER_ERROR') {
    super(message);
    this.name = 'SupplierSimulationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const attemptCounters = new Map<string, number>();

export function resetSupplierFailureCounters(): void {
  attemptCounters.clear();
}

export function getSupplierAttemptCount(key: string): number {
  return attemptCounters.get(key) ?? 0;
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new SupplierSimulationError('Request aborted by caller.', 499, 'REQUEST_ABORTED'));
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(new SupplierSimulationError('Request aborted by caller.', 499, 'REQUEST_ABORTED'));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function readSupplierConfigFromEnv(supplier: SupplierName): SupplierBehaviorConfig {
  const prefix = supplier === 'Supplier A' ? 'SUPPLIER_A' : 'SUPPLIER_B';
  const rawMode = (process.env[`${prefix}_MODE`] ?? 'normal').trim().toLowerCase();
  const validModes: SupplierMode[] = ['normal', 'delay', 'timeout', 'empty', 'error', 'fail-n'];
  const mode: SupplierMode = validModes.includes(rawMode as SupplierMode)
    ? (rawMode as SupplierMode)
    : 'normal';

  const parsedDelay = Number(process.env[`${prefix}_DELAY_MS`] ?? (supplier === 'Supplier A' ? 120 : 160));
  const parsedTimeout = Number(process.env[`${prefix}_TIMEOUT_MS`] ?? 8000);
  const parsedFailAttempts = Number(process.env[`${prefix}_FAIL_ATTEMPTS`] ?? 2);

  return {
    mode,
    delayMs: Number.isFinite(parsedDelay) && parsedDelay >= 0 ? parsedDelay : 0,
    timeoutMs: Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 8000,
    failAttempts:
      Number.isFinite(parsedFailAttempts) && parsedFailAttempts >= 0
        ? Math.floor(parsedFailAttempts)
        : 2,
  };
}

export async function simulateSupplierResponse(
  req: SupplierSimulationRequest,
): Promise<SupplierApiResponse> {
  const { supplier, city, checkIn = '', checkOut = '', config, signal } = req;

  if (config.mode === 'delay') {
    await sleepAbortable(config.delayMs, signal);
  } else if (config.mode === 'timeout') {
    await sleepAbortable(config.timeoutMs, signal);
  } else if (config.delayMs > 0) {
    await sleepAbortable(config.delayMs, signal);
  }

  if (config.mode === 'error') {
    throw new SupplierSimulationError(
      `${supplier} encountered an internal server error.`,
      500,
      'SUPPLIER_SERVER_ERROR',
    );
  }

  if (config.mode === 'fail-n') {
    const attemptKey = `${supplier}:${city.trim().toLowerCase()}:${checkIn}:${checkOut}`;
    const currentAttempt = (attemptCounters.get(attemptKey) ?? 0) + 1;
    attemptCounters.set(attemptKey, currentAttempt);

    if (currentAttempt <= config.failAttempts) {
      throw new SupplierSimulationError(
        `${supplier} transient failure on attempt ${currentAttempt} of ${config.failAttempts}.`,
        503,
        'SUPPLIER_TRANSIENT_ERROR',
      );
    }
    // Reset after succeeding so subsequent searches in the same session remain testable
    attemptCounters.delete(attemptKey);
  }

  if (config.mode === 'empty') {
    return {
      supplier,
      hotels: [],
    };
  }

  return {
    supplier,
    hotels: getMockHotelsForSupplier(supplier, city),
  };
}

