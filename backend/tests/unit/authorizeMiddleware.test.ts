import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../src/domain/errors.js';
import { createAuthorizeMiddleware } from '../../src/middleware/authorize.js';

function createMockRequest(user?: Request['user']): Partial<Request> {
  return user !== undefined ? { user } : {};
}

describe('requireRole / createAuthorizeMiddleware (TDD RED)', () => {
  it('calls next() without error when req.user has an allowed role', () => {
    const requireAdmin = createAuthorizeMiddleware(['ADMIN']);
    const req = createMockRequest({
      sub: 'usr-admin-1',
      role: 'ADMIN',
      email: 'admin@example.com',
    }) as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('passes ForbiddenError (403) to next() when req.user role is not allowed', () => {
    const requireAdmin = createAuthorizeMiddleware(['ADMIN']);
    const req = createMockRequest({
      sub: 'usr-1',
      role: 'USER',
      email: 'sreya.rose@example.com',
    }) as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = (next as jest.Mock).mock.calls[0][0];
    expect(err).toBeInstanceOf(ForbiddenError);
    expect(err.statusCode).toBe(403);
  });

  it('passes UnauthorizedError (401) to next() when req.user is missing', () => {
    const requireAdmin = createAuthorizeMiddleware(['ADMIN']);
    const req = createMockRequest() as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = (next as jest.Mock).mock.calls[0][0];
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect(err.statusCode).toBe(401);
  });
});