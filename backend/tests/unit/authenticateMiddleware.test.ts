import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../../src/domain/errors.js';
import type { AccessTokenPayload, TokenVerifier } from '../../src/domain/types.js';
import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';

function createFakeTokenVerifier(): TokenVerifier & {
  verifyAccessToken: jest.Mock<Promise<AccessTokenPayload> | AccessTokenPayload, [string]>;
} {
  return {
    verifyAccessToken: jest.fn(),
  };
}

function createMockRequest(authorizationHeader?: string): Partial<Request> {
  return {
    headers: authorizationHeader !== undefined ? { authorization: authorizationHeader } : {},
  };
}

describe('authenticate middleware (TDD RED)', () => {
  it('attaches verified user payload to req.user and calls next() for a valid Bearer token', async () => {
    const verifier = createFakeTokenVerifier();
    const payload: AccessTokenPayload = {
      sub: 'usr-123',
      role: 'USER',
      email: 'sreya.rose@example.com',
    };
    verifier.verifyAccessToken.mockResolvedValue(payload);

    const authenticate = createAuthenticateMiddleware(verifier);
    const req = createMockRequest('Bearer valid.jwt.token') as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(verifier.verifyAccessToken).toHaveBeenCalledTimes(1);
    expect(verifier.verifyAccessToken).toHaveBeenCalledWith('valid.jwt.token');
    expect(req.user).toEqual(payload);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it.each([undefined, '', '   ', 'Basic abc123', 'Bearer', 'Bearer   '])(
    'passes UnauthorizedError to next() when Authorization header is %j',
    async (authHeader) => {
      const verifier = createFakeTokenVerifier();
      const authenticate = createAuthenticateMiddleware(verifier);
      const req = createMockRequest(authHeader) as Request;
      const res = {} as Response;
      const next = jest.fn() as NextFunction;

      await authenticate(req, res, next);

      expect(verifier.verifyAccessToken).not.toHaveBeenCalled();
      expect(req.user).toBeUndefined();
      expect(next).toHaveBeenCalledTimes(1);
      expect((next as jest.Mock).mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    }
  );

  it('passes UnauthorizedError to next() when token verification fails', async () => {
    const verifier = createFakeTokenVerifier();
    verifier.verifyAccessToken.mockImplementation(() => {
      throw new UnauthorizedError('Invalid or expired token');
    });

    const authenticate = createAuthenticateMiddleware(verifier);
    const req = createMockRequest('Bearer expired.or.invalid.token') as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(verifier.verifyAccessToken).toHaveBeenCalledWith('expired.or.invalid.token');
    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect((next as jest.Mock).mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });
});