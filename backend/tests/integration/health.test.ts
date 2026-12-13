
import request from 'supertest';

import { testPool } from '../../src/db/testPool.js';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';

import { AuthService } from '../../src/domain/authService.js';
import { EventService } from '../../src/domain/events/eventService.js';

import { PostgresUserStore } from '../../src/infrastructure/persistence/postgresUserStore.js';
import { PostgresEventRepository } from '../../src/infrastructure/persistence/postgresEventRepository.js';

import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcryptPasswordHasher.js';
import { JwtTokenGenerator } from '../../src/infrastructure/security/jwtTokenGenerator.js';
import { JwtTokenVerifier } from '../../src/infrastructure/security/jwtTokenVerifier.js';

import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { createAuthorizeMiddleware } from '../../src/middleware/authorize.js';

describe('Health endpoints', () => {
  const userStore = new PostgresUserStore(testPool);
  const eventRepository = new PostgresEventRepository(testPool);

  const passwordHasher = new BcryptPasswordHasher();

  const tokenGenerator = new JwtTokenGenerator({
    secret: env.JWT_SECRET,
  });

  const tokenVerifier = new JwtTokenVerifier({
    secret: env.JWT_SECRET,
  });

  const authService = new AuthService(
    userStore,
    passwordHasher,
    tokenGenerator,
  );

  const eventService = new EventService(eventRepository);

  const authenticate = createAuthenticateMiddleware(tokenVerifier);
  const requireAdmin = createAuthorizeMiddleware(['ADMIN']);

  const app = createApp({
    authService,
    eventService,
    userStore,
    authenticate,
    requireAdmin,
    db: testPool,
  });

  afterAll(async () => {
    await testPool.end();
  });

  it('should confirm that the API is running', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('success');
  });

  it('should confirm that the database is available', async () => {
    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('success');
  });
});
