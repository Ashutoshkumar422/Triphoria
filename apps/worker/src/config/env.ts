import path from 'node:path';
import dotenv from 'dotenv';
import { DEFAULT_TASK_QUEUE } from '@hotel-rate-comparator/temporal';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export interface WorkerEnvConfig {
  nodeEnv: string;
  temporalAddress: string;
  temporalNamespace: string;
  temporalTaskQueue: string;
  temporalApiKey?: string;
  temporalTls: boolean;
  apiBaseUrl: string;
}

export function getWorkerEnv(): WorkerEnvConfig {
  const apiKey = process.env.TEMPORAL_API_KEY?.trim() || undefined;
  const tlsExplicit = process.env.TEMPORAL_TLS?.trim().toLowerCase() === 'true';

  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    temporalAddress: process.env.TEMPORAL_ADDRESS?.trim() || 'localhost:7233',
    temporalNamespace: process.env.TEMPORAL_NAMESPACE?.trim() || 'default',
    temporalTaskQueue: process.env.TEMPORAL_TASK_QUEUE?.trim() || DEFAULT_TASK_QUEUE,
    temporalApiKey: apiKey,
    temporalTls: Boolean(apiKey) || tlsExplicit,
    apiBaseUrl: (process.env.API_BASE_URL?.trim() || 'http://localhost:4000').replace(/\/+$/, ''),
  };
}

