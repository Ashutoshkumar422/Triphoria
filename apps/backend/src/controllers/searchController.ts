import type { NextFunction, Request, Response } from 'express';
import { searchHotelsSchema, workflowIdParamSchema } from '@hotel-rate-comparator/shared';
import type { HotelWorkflowService } from '../services/temporalService';

export function createSearchController(workflowService: HotelWorkflowService) {
  return {
    startSearch: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = searchHotelsSchema.parse(req.body);
        const result = await workflowService.startHotelSearch(parsed);
        res.status(202).json(result);
      } catch (err) {
        next(err);
      }
    },

    getSearchStatus: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { workflowId } = workflowIdParamSchema.parse(req.params);
        const statusResponse = await workflowService.getHotelSearchStatus(workflowId);
        res.status(200).json(statusResponse);
      } catch (err) {
        next(err);
      }
    },

    cancelSearch: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { workflowId } = workflowIdParamSchema.parse(req.params);
        const cancelResponse = await workflowService.cancelHotelSearch(workflowId);
        res.status(200).json(cancelResponse);
      } catch (err) {
        next(err);
      }
    },
  };
}

