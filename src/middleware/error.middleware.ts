import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError';

interface PgErrorShape {
  code?: string;
}

function mapDatabaseError(error: PgErrorShape): AppError | null {
  switch (error.code) {
    case '23505':
      return AppError.conflict('A record with this unique value already exists');
    case '22P02':
      return AppError.badRequest('Invalid input syntax');
    case '23503':
      return AppError.badRequest('Referenced resource does not exist');
    case '23514':
      return AppError.badRequest('Input violates database constraints');
    default:
      return null;
  }
}

export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const payload: {
      success: false;
      message: string;
      errors?: { field: string; message: string }[];
    } = {
      success: false,
      message: err.message,
    };

    if (err.errors && err.errors.length > 0) {
      payload.errors = err.errors;
    }

    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation Error',
      errors: err.issues.map((issue) => ({
        field: issue.path.join('.') || 'request',
        message: issue.message,
      })),
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400
  ) {
    res.status(400).json({
      success: false,
      message: 'Malformed JSON payload',
    });
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err) {
    const mapped = mapDatabaseError(err as PgErrorShape);
    if (mapped) {
      res.status(mapped.statusCode).json({
        success: false,
        message: mapped.message,
      });
      return;
    }
  }

  console.error('Unhandled error:', err instanceof Error ? err.message : 'Unknown error');

  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
  });
}

