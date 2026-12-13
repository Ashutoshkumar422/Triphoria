import { Router } from 'express';
import type { HotelWorkflowService } from '../services/temporalService';

export function createHealthRouter(workflowService: HotelWorkflowService): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const temporal = await workflowService.checkHealth();
    res.status(200).json({
      status: 'ok',
      service: 'hotel-rate-comparator-backend',
      temporal,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}

