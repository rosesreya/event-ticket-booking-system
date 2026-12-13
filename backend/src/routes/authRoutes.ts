import { Router, type RequestHandler } from 'express';
import type { AuthService } from '../domain/authService.js';
import { UnauthorizedError, ValidationError } from '../domain/errors.js';
import type { UserStore } from '../domain/types.js';

export interface AuthRouterDependencies {
  authService: AuthService;
  userStore: UserStore;
  authenticate: RequestHandler;
}

export function createAuthRouter({
  authService,
  userStore,
  authenticate,
}: AuthRouterDependencies): Router {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const { name, email, password, phoneNumber, address } = req.body ?? {};
      if (
        typeof name !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string'
      ) {
        throw new ValidationError('name, email, and password are required');
      }

      const profile = await authService.register({
        name,
        email,
        password,
        phoneNumber,
        address,
      });

      res.status(201).json(profile);
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = req.body ?? {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        throw new ValidationError('email and password are required');
      }

      const result = await authService.login({ email, password });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }

      const user = await userStore.findByEmail(req.user.email);
      if (!user) {
        throw new UnauthorizedError();
      }

      const { passwordHash: _omitted, ...profile } = user;
      res.status(200).json(profile);
    } catch (error) {
      next(error);
    }
  });

  return router;
}