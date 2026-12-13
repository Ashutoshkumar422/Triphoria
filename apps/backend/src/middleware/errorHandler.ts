import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../services/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function formatZodErrors(error: ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.join('.') : 'request';
    if (!details[field]) {
      details[field] = [];
    }
    details[field].push(issue.message);
  }
  return details;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} does not exist.`,
    },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const workflowId = req.params?.workflowId;

  if (err instanceof AppError) {
    logger.warn('http.app_error', {
      workflowId,
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      path: req.originalUrl,
    });
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const details = formatZodErrors(err);
    logger.warn('http.validation_error', {
      workflowId,
      statusCode: 400,
      path: req.originalUrl,
      details,
    });
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request parameters.',
        details,
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    });
    return;
  }

  const safeMessage = err instanceof Error ? err.message : 'Unexpected server error';
  logger.error('http.unhandled_error', {
    workflowId,
    statusCode: 500,
    path: req.originalUrl,
    message: safeMessage,
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred.',
    },
  });
}

