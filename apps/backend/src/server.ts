import { createApp } from './app';
import { getBackendEnv } from './config/env';
import { logger } from './services/logger';

const env = getBackendEnv();
const { app, workflowService } = createApp();

const server = app.listen(env.port, () => {
  logger.info('backend.started', {
    port: env.port,
    nodeEnv: env.nodeEnv,
    temporalAddress: env.temporalAddress,
    temporalNamespace: env.temporalNamespace,
    temporalTaskQueue: env.temporalTaskQueue,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info('backend.shutdown_signal', { signal });
  server.close(async () => {
    await workflowService.close();
    process.exit(0);
  });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

