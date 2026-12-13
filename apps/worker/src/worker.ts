import { NativeConnection, Worker } from '@temporalio/worker';
import { getWorkerEnv } from './config/env';
import * as activities from './activities/supplierActivities';

async function runWorker(): Promise<void> {
  const env = getWorkerEnv();

  console.log(
    JSON.stringify({
      level: 'info',
      event: 'worker.connecting',
      temporalAddress: env.temporalAddress,
      namespace: env.temporalNamespace,
      taskQueue: env.temporalTaskQueue,
      tlsEnabled: env.temporalTls,
      apiBaseUrl: env.apiBaseUrl,
      timestamp: new Date().toISOString(),
    }),
  );

  const connection = await NativeConnection.connect({
    address: env.temporalAddress,
    tls: env.temporalTls ? true : undefined,
    apiKey: env.temporalApiKey,
  });

  try {
    const worker = await Worker.create({
      connection,
      namespace: env.temporalNamespace,
      taskQueue: env.temporalTaskQueue,
      workflowsPath: require.resolve('./workflows'),
      activities,
    });

    const shutdown = async (signal: string) => {
      console.log(
        JSON.stringify({
          level: 'info',
          event: 'worker.shutdown_signal',
          signal,
          timestamp: new Date().toISOString(),
        }),
      );
      worker.shutdown();
    };

    process.once('SIGINT', () => void shutdown('SIGINT'));
    process.once('SIGTERM', () => void shutdown('SIGTERM'));

    console.log(
      JSON.stringify({
        level: 'info',
        event: 'worker.started',
        namespace: env.temporalNamespace,
        taskQueue: env.temporalTaskQueue,
        timestamp: new Date().toISOString(),
      }),
    );

    await worker.run();
  } finally {
    await connection.close();
  }
}

runWorker().catch((err) => {
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'worker.fatal',
      message: err instanceof Error ? err.message : 'Worker crashed unexpectedly',
      timestamp: new Date().toISOString(),
    }),
  );
  process.exit(1);
});

