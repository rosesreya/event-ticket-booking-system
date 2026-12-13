
import request from 'supertest';

import { testPool } from '../../src/db/testPool.js';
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

import { createApp } from '../../src/app.js';

// Real application dependencies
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

// Test data
const TEST_EMAIL = 'auth.flow@example.com';
const TEST_PASSWORD = 'Password123!';

describe('Authentication Flow Integration', () => {
  // Remove previous test data before each test.
  beforeEach(async () => {
    await testPool.query(
      'DELETE FROM users WHERE LOWER(email) = LOWER($1)',
      [TEST_EMAIL],
    );
  });

  // Clean up test data after each test.
  afterEach(async () => {
    await testPool.query(
      `DELETE FROM bookings
       WHERE user_id IN (
         SELECT id FROM users
         WHERE LOWER(email) = LOWER($1)
       )`,
      [TEST_EMAIL],
    );

    await testPool.query(
      'DELETE FROM users WHERE LOWER(email) = LOWER($1)',
      [TEST_EMAIL],
    );
  });

  afterAll(async () => {
    await testPool.end();
  });

  it('registers a user and persists the hashed password in PostgreSQL', async () => {
    const response = await request(app)
      .post('/auth/register')
      .send({
        name: 'Integration Test User',
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(201);
    expect(response.body.email).toBe(TEST_EMAIL);
    expect(response.body.name).toBe('Integration Test User');
    expect(response.body.role).toBe('USER');
    expect(response.body.passwordHash).toBeUndefined();

    const result = await testPool.query(
      'SELECT * FROM users WHERE email = $1',
      [TEST_EMAIL],
    );

    expect(result.rows).toHaveLength(1);

    const storedUser = result.rows[0];

    expect(storedUser.password_hash).not.toBe(TEST_PASSWORD);

    const passwordMatches = await passwordHasher.compare(
      TEST_PASSWORD,
      storedUser.password_hash,
    );

    expect(passwordMatches).toBe(true);
  });

  it('rejects duplicate email registration', async () => {
    await request(app)
      .post('/auth/register')
      .send({
        name: 'Integration Test User',
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    const response = await request(app)
      .post('/auth/register')
      .send({
        name: 'Another User',
        email: TEST_EMAIL.toUpperCase(),
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(409);
  });

  it('logs in a registered user and returns a valid JWT', async () => {
    await request(app)
      .post('/auth/register')
      .send({
        name: 'Integration Test User',
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    const response = await request(app)
      .post('/auth/login')
      .send({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(200);
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.user.email).toBe(TEST_EMAIL);
    expect(response.body.user.role).toBe('USER');
    expect(response.body.user.passwordHash).toBeUndefined();

    // Verify that the returned token is a genuine JWT.
    const payload = tokenVerifier.verifyAccessToken(
      response.body.accessToken,
    );

    expect(payload.email).toBe(TEST_EMAIL);
    expect(payload.role).toBe('USER');
  });

  it('rejects login with an incorrect password', async () => {
    await request(app)
      .post('/auth/register')
      .send({
        name: 'Integration Test User',
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    const response = await request(app)
      .post('/auth/login')
      .send({
        email: TEST_EMAIL,
        password: 'WrongPassword123!',
      });

    expect(response.status).toBe(401);
  });

  it('rejects login for an unregistered email', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated access to GET /auth/me', async () => {
    const response = await request(app)
      .get('/auth/me');

    expect(response.status).toBe(401);
  });

  it('returns the authenticated user profile with a valid JWT', async () => {
    await request(app)
      .post('/auth/register')
      .send({
        name: 'Integration Test User',
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    const loginResponse = await request(app)
      .post('/auth/login')
      .send({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

    const accessToken = loginResponse.body.accessToken;

    const response = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.email).toBe(TEST_EMAIL);
    expect(response.body.name).toBe('Integration Test User');
    expect(response.body.role).toBe('USER');
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('rejects an invalid JWT', async () => {
    const response = await request(app)
      .get('/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');

    expect(response.status).toBe(401);
  });
});
