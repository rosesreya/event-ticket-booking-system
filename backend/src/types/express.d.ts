import type { AccessTokenPayload } from '../domain/types.js';

declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}