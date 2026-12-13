import type { NextFunction, Request, Response } from 'express';
import { supplierQuerySchema, type SupplierName } from '@hotel-rate-comparator/shared';
import { logger } from '../services/logger';
import {
  readSupplierConfigFromEnv,
  simulateSupplierResponse,
  SupplierSimulationError,
  type SupplierBehaviorConfig,
} from '../suppliers/supplierSimulator';
import { AppError } from '../middleware/errorHandler';

export type SupplierConfigResolver = (supplier: SupplierName) => SupplierBehaviorConfig;

export function createSupplierController(
  supplier: SupplierName,
  resolveConfig: SupplierConfigResolver = readSupplierConfigFromEnv,
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const startTime = Date.now();
    const workflowId = req.header('x-workflow-id');
    const abortController = new AbortController();

    const onClose = () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    };
    res.on('close', onClose);

    try {
      const query = supplierQuerySchema.parse(req.query);
      const config = resolveConfig(supplier);

      const response = await simulateSupplierResponse({
        supplier,
        city: query.city,
        checkIn: query.checkIn,
        checkOut: query.checkOut,
        config,
        signal: abortController.signal,
      });

      logger.info('supplier.responded', {
        workflowId,
        supplier,
        mode: config.mode,
        hotelCount: response.hotels.length,
        durationMs: Date.now() - startTime,
      });

      res.status(200).json(response);
    } catch (err) {
      if (err instanceof SupplierSimulationError) {
        if (err.statusCode === 499) {
          logger.warn('supplier.request_aborted', {
            workflowId,
            supplier,
            durationMs: Date.now() - startTime,
          });
          return;
        }

        logger.warn('supplier.simulated_error', {
          workflowId,
          supplier,
          statusCode: err.statusCode,
          errorCode: err.code,
          message: err.message,
          durationMs: Date.now() - startTime,
        });
        next(new AppError(err.statusCode, err.code, err.message));
        return;
      }

      next(err);
    } finally {
      res.off('close', onClose);
    }
  };
}

