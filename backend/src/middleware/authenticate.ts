
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { UnauthorizedError } from '../domain/errors.js';
import type { TokenVerifier } from '../domain/types.js';

function extractBearerToken(
  authorizationHeader: string | undefined
): string | null {
  if (!authorizationHeader) {
    return null;
  }

  const trimmed = authorizationHeader.trim();
  const [scheme, token, ...rest] = trimmed.split(/\s+/);

  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
    return null;
  }

  return token;
}

export function createAuthenticateMiddleware(
  tokenVerifier: TokenVerifier
): RequestHandler {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }

    try {
      req.user = await tokenVerifier.verifyAccessToken(token);
      next();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        next(error);
        return;
      }

      next(new UnauthorizedError('Invalid or expired token'));
    }
  };
}
