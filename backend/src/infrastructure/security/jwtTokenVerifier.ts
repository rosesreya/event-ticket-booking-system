import jwt, { type JwtPayload } from 'jsonwebtoken';
import { UnauthorizedError } from '../../domain/errors.js';
import type { AccessTokenPayload, TokenVerifier, UserRole } from '../../domain/types.js';

export interface JwtTokenVerifierOptions {
  secret: string;
}

function isValidRole(role: unknown): role is UserRole {
  return role === 'USER' || role === 'ADMIN';
}

export class JwtTokenVerifier implements TokenVerifier {
  private readonly secret: string;

  constructor(options: JwtTokenVerifierOptions) {
    const trimmedSecret = options.secret.trim();
    if (!trimmedSecret) {
      throw new Error('JWT secret must not be empty');
    }
    this.secret = trimmedSecret;
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Invalid or expired token');
    }

    try {
      const decoded = jwt.verify(token, this.secret);
      if (typeof decoded !== 'object' || decoded === null) {
        throw new UnauthorizedError('Invalid or expired token');
      }

      const payload = decoded as JwtPayload & { role?: unknown; email?: unknown };
      if (
        typeof payload.sub !== 'string' ||
        payload.sub.length === 0 ||
        !isValidRole(payload.role) ||
        typeof payload.email !== 'string' ||
        payload.email.length === 0
      ) {
        throw new UnauthorizedError('Invalid token payload');
      }

      return {
        sub: payload.sub,
        role: payload.role,
        email: payload.email,
      };
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}