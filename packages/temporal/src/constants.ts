export const DEFAULT_TASK_QUEUE = 'hotel-rate-comparison-queue';

export const SUPPLIER_DEADLINE_MS = 5000;

export const SUPPLIER_RETRY_POLICY = {
  initialInterval: '500ms',
  backoffCoefficient: 2,
  maximumInterval: '2s',
  maximumAttempts: 3,
  nonRetryableErrorTypes: ['NonRetryableSupplierError'],
} as const;

