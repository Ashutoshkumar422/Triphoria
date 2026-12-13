import cors from 'cors';
import express, { type Express } from 'express';
import { getBackendEnv } from './config/env';
import type { SupplierConfigResolver } from './controllers/supplierController';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { createHealthRouter } from './routes/healthRoutes';
import { createSearchRouter } from './routes/searchRoutes';
import { createSupplierRouter } from './routes/supplierRoutes';
import { TemporalWorkflowService, type HotelWorkflowService } from './services/temporalService';

export interface AppDependencies {
  workflowService?: HotelWorkflowService;
  resolveSupplierConfig?: SupplierConfigResolver;
  allowedOrigins?: string[];
}

export function createApp(deps: AppDependencies = {}): {
  app: Express;
  workflowService: HotelWorkflowService;
} {
  const env = getBackendEnv();
  const workflowService = deps.workflowService ?? new TemporalWorkflowService();
  const allowedOrigins = deps.allowedOrigins ?? env.frontendOrigins;

  const app = express();

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Workflow-Id'],
    }),
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(requestLogger);

  app.use('/', createHealthRouter(workflowService));
  app.use('/', createSupplierRouter(deps.resolveSupplierConfig));
  app.use('/api/search-hotels', createSearchRouter(workflowService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, workflowService };
}

