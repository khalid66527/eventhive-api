import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/AppError';

type RequestSource = 'body' | 'params' | 'query';

export function validate(schema: ZodType, source: RequestSource = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : source,
        message: issue.message,
      }));
      next(AppError.badRequest('Validation Error', errors));
      return;
    }

    if (source === 'body') {
      req.body = result.data;
    } else if (source === 'params') {
      res.locals['validatedParams'] = result.data;
    } else {
      res.locals['validatedQuery'] = result.data;
    }

    next();
  };
}

