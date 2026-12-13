
import request from 'supertest';
import { randomUUID } from 'node:crypto';

import { createApp } from '../../src/app.js';

import { AuthService } from '../../src/domain/authService.js';
import { BookingService } from '../../src/domain/bookings/bookingService.js';
import { EventService } from '../../src/domain/events/eventService.js';

import { PostgresBookingRepository } from '../../src/infrastructure/persistence/postgresBookingRepository.js';
import { PostgresEventRepository } from '../../src/infrastructure/persistence/postgresEventRepository.js';
import { PostgresUserStore } from '../../src/infrastructure/persistence/postgresUserStore.js';

import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcryptPasswordHasher.js';
import { JwtTokenGenerator } from '../../src/infrastructure/security/jwtTokenGenerator.js';
import { JwtTokenVerifier } from '../../src/infrastructure/security/jwtTokenVerifier.js';

import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { createAuthorizeMiddleware } from '../../src/middleware/authorize.js';

import { testPool } from '../../src/db/testPool.js';

describe('Booking HTTP Integration Tests', () => {
  const JWT_SECRET = 'booking-integration-test-secret-key';

  const userStore = new PostgresUserStore(testPool);
  const eventRepository = new PostgresEventRepository(testPool);
  const bookingRepository = new PostgresBookingRepository(testPool);

  const passwordHasher = new BcryptPasswordHasher();

  const tokenGenerator = new JwtTokenGenerator({
    secret: JWT_SECRET,
  });

  const tokenVerifier = new JwtTokenVerifier({
    secret: JWT_SECRET,
  });

  const authService = new AuthService(
    userStore,
    passwordHasher,
    tokenGenerator,
  );

  const eventService = new EventService(eventRepository);
  const bookingService = new BookingService(bookingRepository);

  const authenticate = createAuthenticateMiddleware(tokenVerifier);
  const requireAdmin = createAuthorizeMiddleware(['ADMIN']);

  const app = createApp({
    authService,
    eventService,
    bookingService,
    userStore,
    authenticate,
    requireAdmin,
    db: testPool,
  });

  const createdUserIds: string[] = [];
  const createdEventIds: string[] = [];

  async function createUser(name: string) {
    const email = `booking-test-${randomUUID()}@example.com`;

    const result = await testPool.query<{ id: string }>(
      `INSERT INTO users (
        name,
        email,
        password_hash,
        role
      )
      VALUES ($1, $2, $3, 'USER')
      RETURNING id`,
      [name, email, 'integration-test-hash'],
    );

    const userId = result.rows[0].id;

    createdUserIds.push(userId);

    const token = await tokenGenerator.generateAccessToken({
      sub: userId,
      role: 'USER',
      email,
    });

    return {
      userId,
      token,
    };
  }

  async function createEvent(totalSeats: number) {
    const eventCode = `HTTP-TEST-${randomUUID()}`;

    const eventDate = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    );

    const result = await testPool.query<{ id: string }>(
      `INSERT INTO events (
        event_code,
        name,
        description,
        venue,
        category,
        event_date,
        ticket_price,
        total_seats,
        available_seats
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
      RETURNING id`,
      [
        eventCode,
        'Booking HTTP Test Event',
        'Event created for HTTP integration testing',
        'Test Arena',
        'Music',
        eventDate,
        250,
        totalSeats,
      ],
    );

    const eventId = result.rows[0].id;

    createdEventIds.push(eventId);

    return eventId;
  }

  afterEach(async () => {
    // Remove only records created by this test suite.
    await testPool.query(
      `DELETE FROM bookings
       WHERE event_id = ANY($1::uuid[])
          OR user_id = ANY($2::uuid[])`,
      [createdEventIds, createdUserIds],
    );

    await testPool.query(
      `DELETE FROM events
       WHERE id = ANY($1::uuid[])`,
      [createdEventIds],
    );

    await testPool.query(
      `DELETE FROM users
       WHERE id = ANY($1::uuid[])`,
      [createdUserIds],
    );

    createdEventIds.length = 0;
    createdUserIds.length = 0;
  });

  afterAll(async () => {
    await testPool.end();
  });

  it('rejects booking requests from unauthenticated users', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send({
        eventId: randomUUID(),
        seatsBooked: 1,
      });

    expect(response.status).toBe(401);
  });

  it('creates a booking and returns the booking details', async () => {
    const user = await createUser('Booking Owner');
    const eventId = await createEvent(10);

    const response = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        seatsBooked: 4,
      });

    expect(response.status).toBe(201);
    expect(response.body.userId).toBe(user.userId);
    expect(response.body.eventId).toBe(eventId);
    expect(response.body.seatsBooked).toBe(4);
    expect(response.body.totalAmount).toBe(1000);
    expect(response.body.status).toBe('CONFIRMED');
    expect(response.body.bookingCode).toBeDefined();

    const eventResult = await testPool.query<{
      available_seats: number;
    }>(
      `SELECT available_seats
       FROM events
       WHERE id = $1`,
      [eventId],
    );

    expect(Number(eventResult.rows[0].available_seats)).toBe(6);
  });

  it('returns only the authenticated user bookings', async () => {
    const user = await createUser('Booking List Owner');
    const eventId = await createEvent(10);

    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        seatsBooked: 2,
      });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].userId).toBe(user.userId);
  });

  it('allows the booking owner to retrieve their booking', async () => {
    const user = await createUser('Booking Retrieval Owner');
    const eventId = await createEvent(10);

    const bookingResponse = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        seatsBooked: 2,
      });

    const bookingId = bookingResponse.body.id;

    const response = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${user.token}`);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(bookingId);
  });

  it('prevents another user from retrieving someone else booking', async () => {
    const owner = await createUser('Booking Owner');
    const otherUser = await createUser('Other User');

    const eventId = await createEvent(10);

    const bookingResponse = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        eventId,
        seatsBooked: 2,
      });

    const response = await request(app)
      .get(`/api/bookings/${bookingResponse.body.id}`)
      .set('Authorization', `Bearer ${otherUser.token}`);

    expect(response.status).toBe(403);
  });

  it('allows the owner to cancel a booking and restores available seats', async () => {
    const user = await createUser('Cancellation Owner');
    const eventId = await createEvent(10);

    const bookingResponse = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        eventId,
        seatsBooked: 4,
      });

    const bookingId = bookingResponse.body.id;

    const cancelResponse = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.token}`);

    expect(cancelResponse.status).toBe(200);
    expect(cancelResponse.body.status).toBe('CANCELLED');

    const eventResult = await testPool.query<{
      available_seats: number;
    }>(
      `SELECT available_seats
       FROM events
       WHERE id = $1`,
      [eventId],
    );

    expect(Number(eventResult.rows[0].available_seats)).toBe(10);
  });

  it('prevents another user from cancelling someone else booking', async () => {
    const owner = await createUser('Cancellation Owner');
    const otherUser = await createUser('Other Cancellation User');

    const eventId = await createEvent(10);

    const bookingResponse = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        eventId,
        seatsBooked: 3,
      });

    const response = await request(app)
      .patch(`/api/bookings/${bookingResponse.body.id}/cancel`)
      .set('Authorization', `Bearer ${otherUser.token}`);

    expect(response.status).toBe(403);

    const eventResult = await testPool.query<{
      available_seats: number;
    }>(
      `SELECT available_seats
       FROM events
       WHERE id = $1`,
      [eventId],
    );

    // The other user must not restore the owner's seats.
    expect(Number(eventResult.rows[0].available_seats)).toBe(7);
  });
});
