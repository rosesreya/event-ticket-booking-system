import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../domain/errors.js';
import type { UserRole } from '../domain/types.js';

export function createAuthorizeMiddleware(allowedRoles: readonly UserRole[]): RequestHandler {
  const allowedSet = new Set<UserRole>(allowedRoles);

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedSet.has(req.user.role)) {
      next(new ForbiddenError('Admin privileges required'));
      return;
    }

    next();
  };
}