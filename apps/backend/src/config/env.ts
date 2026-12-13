import path from 'node:path';
import dotenv from 'dotenv';
import { DEFAULT_TASK_QUEUE } from '@hotel-rate-comparator/temporal';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export interface BackendEnvConfig {
  nodeEnv: string;
  port: number;
  frontendOrigins: string[];
  temporalAddress: string;
  temporalNamespace: string;
  temporalTaskQueue: string;
  temporalApiKey?: string;
  temporalTls: boolean;
}

export function getBackendEnv(): BackendEnvConfig {
  const apiKey = process.env.TEMPORAL_API_KEY?.trim() || undefined;
  const tlsExplicit = process.env.TEMPORAL_TLS?.trim().toLowerCase() === 'true';
  const rawFrontendUrl = process.env.FRONTEND_URL?.trim() || 'http://localhost:3000';
  const frontendOrigins = rawFrontendUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const parsedPort = Number(process.env.PORT ?? 4000);

  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000,
    frontendOrigins,
    temporalAddress: process.env.TEMPORAL_ADDRESS?.trim() || 'localhost:7233',
    temporalNamespace: process.env.TEMPORAL_NAMESPACE?.trim() || 'default',
    temporalTaskQueue: process.env.TEMPORAL_TASK_QUEUE?.trim() || DEFAULT_TASK_QUEUE,
    temporalApiKey: apiKey,
    temporalTls: Boolean(apiKey) || tlsExplicit,
  };
}

