import { randomUUID } from 'node:crypto';
import {
  Client,
  Connection,
  WorkflowExecutionAlreadyStartedError,
  WorkflowNotFoundError,
} from '@temporalio/client';
import {
  type CancelSearchResponse,
  type HotelComparisonResult,
  type HotelSearchInput,
  type SearchHotelsStartResponse,
  type SearchHotelsStatusResponse,
  type WorkflowRunStatus,
} from '@hotel-rate-comparator/shared';
import { hotelRateComparisonWorkflow } from '@hotel-rate-comparator/temporal';
import { getBackendEnv } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { logger } from './logger';

export interface HotelWorkflowService {
  startHotelSearch(input: HotelSearchInput): Promise<SearchHotelsStartResponse>;
  getHotelSearchStatus(workflowId: string): Promise<SearchHotelsStatusResponse>;
  cancelHotelSearch(workflowId: string): Promise<CancelSearchResponse>;
  checkHealth(): Promise<{ connected: boolean }>;
  close(): Promise<void>;
}

function slugifyCity(city: string): string {
  return city
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'city';
}

function isTemporalNotFoundError(err: unknown): boolean {
  if (err instanceof WorkflowNotFoundError) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return msg.includes('workflow not found') || msg.includes('not_found');
}

export class TemporalWorkflowService implements HotelWorkflowService {
  private connection: Connection | null = null;
  private client: Client | null = null;
  private connectingPromise: Promise<Client> | null = null;

  constructor(options?: { client?: Client }) {
    if (options?.client) {
      this.client = options.client;
    }
  }

  private async getClient(): Promise<Client> {
    if (this.client) {
      return this.client;
    }

    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    this.connectingPromise = (async () => {
      const env = getBackendEnv();
      try {
        logger.info('temporal.connecting', {
          temporalAddress: env.temporalAddress,
          namespace: env.temporalNamespace,
          tlsEnabled: env.temporalTls,
        });

        const connection = await Connection.connect({
          address: env.temporalAddress,
          tls: env.temporalTls ? true : undefined,
          apiKey: env.temporalApiKey,
          connectTimeout: '5 seconds',
        });

        this.connection = connection;
        this.client = new Client({
          connection,
          namespace: env.temporalNamespace,
        });

        logger.info('temporal.connected', {
          namespace: env.temporalNamespace,
        });

        return this.client;
      } catch (err) {
        this.connection = null;
        this.client = null;
        logger.error('temporal.connection_failed', {
          message: err instanceof Error ? err.message : 'Unable to connect to Temporal',
        });
        throw new AppError(
          503,
          'TEMPORAL_UNAVAILABLE',
          'Workflow orchestration service is currently unavailable. Please try again later.',
        );
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  public async startHotelSearch(input: HotelSearchInput): Promise<SearchHotelsStartResponse> {
    const client = await this.getClient();
    const env = getBackendEnv();

    const workflowId =
      input.workflowId ??
      `hotel-search-${slugifyCity(input.city)}-${Date.now()}-${randomUUID().slice(0, 8)}`;

    const searchParams = {
      city: input.city,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
    };

    try {
      await client.workflow.start(hotelRateComparisonWorkflow, {
        taskQueue: env.temporalTaskQueue,
        workflowId,
        args: [searchParams],
        workflowExecutionTimeout: '30 seconds',
      });

      logger.info('workflow.started', {
        workflowId,
        city: searchParams.city,
        checkIn: searchParams.checkIn,
        checkOut: searchParams.checkOut,
      });

      return {
        workflowId,
        status: 'RUNNING',
        searchParams,
      };
    } catch (err) {
      if (err instanceof WorkflowExecutionAlreadyStartedError) {
        logger.warn('workflow.duplicate_id', { workflowId });
        throw new AppError(
          409,
          'DUPLICATE_WORKFLOW_ID',
          `A hotel search with workflowId "${workflowId}" already exists.`,
        );
      }

      if (err instanceof AppError) {
        throw err;
      }

      logger.error('workflow.start_failed', {
        workflowId,
        message: err instanceof Error ? err.message : 'Failed to start workflow',
      });

      throw new AppError(
        503,
        'WORKFLOW_START_FAILED',
        'Unable to start hotel search workflow. Please try again.',
      );
    }
  }

  public async getHotelSearchStatus(workflowId: string): Promise<SearchHotelsStatusResponse> {
    const client = await this.getClient();
    const handle = client.workflow.getHandle(workflowId);

    let description;
    try {
      description = await handle.describe();
    } catch (err) {
      if (isTemporalNotFoundError(err)) {
        throw new AppError(
          404,
          'WORKFLOW_NOT_FOUND',
          `Hotel search workflow "${workflowId}" was not found.`,
        );
      }
      logger.error('workflow.describe_failed', {
        workflowId,
        message: err instanceof Error ? err.message : 'Failed to describe workflow',
      });
      throw new AppError(
        503,
        'TEMPORAL_UNAVAILABLE',
        'Unable to retrieve workflow status at this time.',
      );
    }

    const statusName = description.status.name as WorkflowRunStatus;

    if (statusName === 'RUNNING') {
      return {
        workflowId,
        status: 'RUNNING',
      };
    }

    if (statusName === 'COMPLETED') {
      const result = (await handle.result()) as HotelComparisonResult;
      return {
        workflowId,
        status: 'COMPLETED',
        result,
      };
    }

    if (statusName === 'CANCELLED') {
      return {
        workflowId,
        status: 'CANCELLED',
        error: {
          code: 'WORKFLOW_CANCELLED',
          message: 'Hotel search was cancelled by the user.',
        },
      };
    }

    if (statusName === 'TIMED_OUT') {
      return {
        workflowId,
        status: 'TIMED_OUT',
        error: {
          code: 'WORKFLOW_TIMEOUT',
          message: 'Hotel search workflow exceeded its execution timeout.',
        },
      };
    }

    if (statusName === 'TERMINATED') {
      return {
        workflowId,
        status: 'TERMINATED',
        error: {
          code: 'WORKFLOW_TERMINATED',
          message: 'Hotel search workflow was terminated.',
        },
      };
    }

    // FAILED status: capture safe failure reason without leaking internals.
    let errorMessage = 'Hotel search workflow failed unexpectedly.';
    try {
      await handle.result();
    } catch (err) {
      if (err instanceof Error && err.message) {
        errorMessage = 'Hotel search workflow failed while aggregating supplier rates.';
      }
    }

    return {
      workflowId,
      status: 'FAILED',
      error: {
        code: 'WORKFLOW_FAILED',
        message: errorMessage,
      },
    };
  }

  public async cancelHotelSearch(workflowId: string): Promise<CancelSearchResponse> {
    const client = await this.getClient();
    const handle = client.workflow.getHandle(workflowId);

    let description;
    try {
      description = await handle.describe();
    } catch (err) {
      if (isTemporalNotFoundError(err)) {
        throw new AppError(
          404,
          'WORKFLOW_NOT_FOUND',
          `Hotel search workflow "${workflowId}" was not found.`,
        );
      }
      throw new AppError(
        503,
        'TEMPORAL_UNAVAILABLE',
        'Unable to communicate with workflow engine.',
      );
    }

    if (description.status.name !== 'RUNNING') {
      logger.warn('workflow.cancel_rejected_not_running', {
        workflowId,
        currentStatus: description.status.name,
      });
      throw new AppError(
        409,
        'WORKFLOW_ALREADY_COMPLETED',
        `Workflow "${workflowId}" is already ${description.status.name.toLowerCase()} and cannot be cancelled.`,
      );
    }

    try {
      await handle.cancel();
      logger.info('workflow.cancellation_requested', { workflowId });
      return {
        workflowId,
        status: 'CANCELLING',
        message: 'Hotel search cancellation requested.',
      };
    } catch (err) {
      if (isTemporalNotFoundError(err)) {
        throw new AppError(
          404,
          'WORKFLOW_NOT_FOUND',
          `Hotel search workflow "${workflowId}" was not found.`,
        );
      }
      logger.error('workflow.cancel_failed', {
        workflowId,
        message: err instanceof Error ? err.message : 'Cancellation failed',
      });
      throw new AppError(
        500,
        'WORKFLOW_CANCEL_FAILED',
        'Failed to cancel hotel search workflow.',
      );
    }
  }

  public async checkHealth(): Promise<{ connected: boolean }> {
    try {
      const client = await this.getClient();
      await client.connection.workflowService.getSystemInfo({});
      return { connected: true };
    } catch {
      return { connected: false };
    }
  }

  public async close(): Promise<void> {
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
      this.client = null;
    }
  }
}
