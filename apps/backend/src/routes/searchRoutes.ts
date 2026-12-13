import { Router } from 'express';
import type { HotelWorkflowService } from '../services/temporalService';
import { createSearchController } from '../controllers/searchController';

export function createSearchRouter(workflowService: HotelWorkflowService): Router {
  const router = Router();
  const controller = createSearchController(workflowService);

  router.post('/', controller.startSearch);
  router.get('/:workflowId', controller.getSearchStatus);
  router.post('/:workflowId/cancel', controller.cancelSearch);

  return router;
}

