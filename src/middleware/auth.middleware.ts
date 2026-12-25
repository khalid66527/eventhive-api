import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';
import type { UserRole } from '../utils/express';
import { verifyToken } from '../utils/helpers';

function extractToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader) {
    return null;
  }

  const trimmed = authorizationHeader.trim();
  if (!trimmed) {
    return null;
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length === 2 && parts[0]?.toLowerCase() === 'bearer' && parts[1]) {
    return parts[1];
  }
  if (parts.length === 1 && parts[0]) {
    return parts[0];
  }
  return null;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req.headers.authorization);
  if (!token) {
    next(AppError.unauthorized('Authorization token is required'));
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    next(AppError.unauthorized('Invalid or expired authentication token'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(AppError.forbidden('You do not have permission to access this resource'));
      return;
    }

    next();
  };
}
