import express from 'express';
import request from 'supertest';

import { AuthService } from '../../src/domain/authService.js';
import {
  DuplicateEmailError,
  UnauthorizedError,
  ValidationError,
} from '../../src/domain/errors.js';

import type {
  AccessTokenPayload,
  PasswordHasher,
  TokenGenerator,
  TokenVerifier,
  UserProfile,
  UserRecord,
  UserStore,
} from '../../src/domain/types.js';
import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { createAuthRouter } from '../../src/routes/authRoutes.js';

function createTestApp() {
  const users: UserRecord[] = [];
  let seq = 1;

  const userStore: UserStore = {
    async findByEmail(email) {
      const normalized = email.trim().toLowerCase();
      return users.find((u) => u.email.toLowerCase() === normalized) ?? null;
    },
    async create(data) {
      const record: UserRecord = {
        ...data,
        id: `usr-${seq++}`,
        createdAt: new Date('2026-12-13T08:00:00.000Z'),
      };
      users.push(record);
      return record;
    },
  };

  const passwordHasher: PasswordHasher = {
    async hash(plainText) {
      return `hashed:${plainText}`;
    },
    async compare(plainText, hash) {
      return hash === `hashed:${plainText}`;
    },
  };

  const tokenGenerator: TokenGenerator = {
    generateAccessToken(payload: AccessTokenPayload) {
      return `jwt:${payload.sub}:${payload.role}:${payload.email}`;
    },
  };

  const tokenVerifier: TokenVerifier = {
    verifyAccessToken(token: string): AccessTokenPayload {
      const parts = token.split(':');
      if (parts[0] !== 'jwt' || parts.length !== 4) {
        throw new UnauthorizedError('Invalid token');
      }
      return {
        sub: parts[1],
        role: parts[2] as UserProfile['role'],
        email: parts[3],
      };
    },
  };

  const authService = new AuthService(userStore, passwordHasher, tokenGenerator);
  const authenticate = createAuthenticateMiddleware(tokenVerifier);

  const app = express();
  app.use(express.json());
  app.use('/auth', createAuthRouter({ authService, userStore, authenticate }));
  app.use(errorHandler);

  return { app };
}

describe('Auth & Protected Routes (TDD RED)', () => {
  it('registers a new user on POST /auth/register and returns 201 without passwordHash', async () => {
    const { app } = createTestApp();

    const res = await request(app).post('/auth/register').send({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.email).toBe('sreya.rose@example.com');
    expect(res.body.name).toBe('Sreya Rose');
    expect(res.body.role).toBe('USER');
    expect(res.body.passwordHash).toBeUndefined();
  });

  it('returns 409 on duplicate email registration', async () => {
    const { app } = createTestApp();

    await request(app).post('/auth/register').send({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      password: 'Password123!',
    });

    const dupRes = await request(app).post('/auth/register').send({
      name: 'Sreya Rose',
      email: 'SREYA.ROSE@EXAMPLE.COM',
      password: 'Password123!',
    });

    expect(dupRes.status).toBe(409);
  });

  it('logs in a valid user on POST /auth/login and returns user profile + accessToken', async () => {
    const { app } = createTestApp();

    await request(app).post('/auth/register').send({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      password: 'Password123!',
    });

    const loginRes = await request(app).post('/auth/login').send({
      email: 'sreya.rose@example.com',
      password: 'Password123!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.accessToken).toEqual(expect.any(String));
    expect(loginRes.body.user.email).toBe('sreya.rose@example.com');
    expect(loginRes.body.user.passwordHash).toBeUndefined();
  });

  it('rejects unauthenticated requests to protected GET /auth/me with 401', async () => {
    const { app } = createTestApp();

    const res = await request(app).get('/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns current user profile on protected GET /auth/me with valid Bearer token', async () => {
    const { app } = createTestApp();

    await request(app).post('/auth/register').send({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      password: 'Password123!',
    });

    const loginRes = await request(app).post('/auth/login').send({
      email: 'sreya.rose@example.com',
      password: 'Password123!',
    });

    const meRes = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe('sreya.rose@example.com');
    expect(meRes.body.passwordHash).toBeUndefined();
  });
});