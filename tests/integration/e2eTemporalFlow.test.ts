import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { bundleWorkflowCode, Worker, type WorkflowBundleWithSourceMap } from '@temporalio/worker';
import { createApp } from '../../apps/backend/src/app';
import { TemporalWorkflowService } from '../../apps/backend/src/services/temporalService';
import { resetSupplierFailureCounters } from '../../apps/backend/src/suppliers/supplierSimulator';
import { createSupplierActivities } from '../../apps/worker/src/activities/supplierActivities';
import { DEFAULT_TASK_QUEUE } from '@hotel-rate-comparator/temporal';

describe('End-to-End Backend -> Temporal -> Worker -> Mock Suppliers Flow', () => {
  let testEnv: TestWorkflowEnvironment;
  let workflowBundle: WorkflowBundleWithSourceMap;
  let server: http.Server;
  let baseUrl: string;
  let worker: Worker;
  let workerPromise: Promise<void>;

  let modeA: 'normal' | 'fail-n' | 'timeout' = 'normal';
  let modeB: 'normal' | 'fail-n' | 'timeout' = 'normal';

  beforeAll(async () => {
    resetSupplierFailureCounters();
    testEnv = await TestWorkflowEnvironment.createLocal();
    workflowBundle = await bundleWorkflowCode({
      workflowsPath: path.resolve(
        __dirname,
        '../../packages/temporal/src/workflows/hotelRateComparisonWorkflow.ts',
      ),
    });

    const workflowService = new TemporalWorkflowService({ client: testEnv.client });
    const { app } = createApp({
      workflowService,
      resolveSupplierConfig: (supplier) => ({
        mode: supplier === 'Supplier A' ? modeA : modeB,
        delayMs: 30,
        timeoutMs: 8000,
        failAttempts: 2,
      }),
    });

    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const activities = createSupplierActivities({ apiBaseUrl: baseUrl });
    worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue: DEFAULT_TASK_QUEUE,
      workflowBundle,
      activities,
    });
    workerPromise = worker.run();
  }, 60000);

  afterAll(async () => {
    worker?.shutdown();
    await workerPromise?.catch(() => undefined);
    await new Promise<void>((resolve) => {
      if (!server) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
    await testEnv?.teardown();
  });

  async function pollUntilTerminal(workflowId: string) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const statusRes = await fetch(`${baseUrl}/api/search-hotels/${workflowId}`);
      expect(statusRes.status).toBe(200);
      const body = (await statusRes.json()) as {
        status: string;
        result?: {
          success: boolean;
          bestHotel?: { supplier: string; price: number; name: string };
          supplierResults: Array<{ supplier: string; status: string; attempts?: number }>;
          metadata: { tieBreakApplied: boolean };
        };
      };
      if (body.status !== 'RUNNING') {
        return body;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Timed out waiting for workflow ${workflowId}`);
  }

  it('completes full HTTP -> Temporal -> Worker -> Supplier A/B flow for Delhi and Bengaluru tie-break', async () => {
    modeA = 'normal';
    modeB = 'normal';

    const delhiStart = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Delhi',
        checkIn: '2026-12-20',
        checkOut: '2026-12-23',
      }),
    });
    expect(delhiStart.status).toBe(202);
    const delhiPayload = (await delhiStart.json()) as { workflowId: string };
    const delhiResult = await pollUntilTerminal(delhiPayload.workflowId);

    expect(delhiResult.status).toBe('COMPLETED');
    expect(delhiResult.result?.success).toBe(true);
    expect(delhiResult.result?.bestHotel?.supplier).toBe('Supplier B');
    expect(delhiResult.result?.bestHotel?.price).toBe(4200);

    // Verify deterministic tie-break on Bengaluru (both suppliers return 3800)
    const blrStart = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Bengaluru',
        checkIn: '2026-12-20',
        checkOut: '2026-12-23',
      }),
    });
    expect(blrStart.status).toBe(202);
    const blrPayload = (await blrStart.json()) as { workflowId: string };
    const blrResult = await pollUntilTerminal(blrPayload.workflowId);

    expect(blrResult.status).toBe('COMPLETED');
    expect(blrResult.result?.bestHotel?.supplier).toBe('Supplier A');
    expect(blrResult.result?.metadata.tieBreakApplied).toBe(true);
  });

  it('recovers via Temporal retries over HTTP when Supplier A fails twice first', async () => {
    modeA = 'fail-n';
    modeB = 'normal';

    const startRes = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Mumbai',
        checkIn: '2026-12-21',
        checkOut: '2026-12-24',
      }),
    });
    expect(startRes.status).toBe(202);
    const { workflowId } = (await startRes.json()) as { workflowId: string };

    const terminal = await pollUntilTerminal(workflowId);
    expect(terminal.status).toBe('COMPLETED');
    expect(terminal.result?.success).toBe(true);
    expect(terminal.result?.bestHotel?.supplier).toBe('Supplier A');
    const supA = terminal.result?.supplierResults.find((s) => s.supplier === 'Supplier A');
    expect(supA?.attempts).toBe(3);
  });

  it('cancels an active search via POST /api/search-hotels/:workflowId/cancel', async () => {
    modeA = 'timeout';
    modeB = 'timeout';

    const startRes = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Goa',
        checkIn: '2026-12-22',
        checkOut: '2026-12-25',
      }),
    });
    expect(startRes.status).toBe(202);
    const { workflowId } = (await startRes.json()) as { workflowId: string };

    await new Promise((r) => setTimeout(r, 250));
    const cancelRes = await fetch(`${baseUrl}/api/search-hotels/${workflowId}/cancel`, {
      method: 'POST',
    });
    expect(cancelRes.status).toBe(200);

    const terminal = await pollUntilTerminal(workflowId);
    expect(terminal.status).toBe('CANCELLED');
  });
});

