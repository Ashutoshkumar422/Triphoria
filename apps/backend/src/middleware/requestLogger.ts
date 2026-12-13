import type { NextFunction, Request, Response } from 'express';
import { logger } from '../services/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const headerWorkflowId = req.header('x-workflow-id');

  res.on('finish', () => {
    const workflowId = req.params?.workflowId ?? headerWorkflowId;
    logger.info('http.request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Date.now() - startTime,
      ...(workflowId ? { workflowId } : {}),
    });
  });

  next();
}

