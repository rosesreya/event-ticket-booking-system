import express from 'express';
import request from 'supertest';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/domain/errors.js';
import type {
  Booking,
  BookingRepository,
  ReserveBookingParams,
} from '../../src/domain/bookings/booking.js';
import { BookingService } from '../../src/domain/bookings/bookingService.js';
import type { Event } from '../../src/domain/events/event.js';
import type { AccessTokenPayload, TokenVerifier, UserRole } from '../../src/domain/types.js';
import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { createBookingRouter } from '../../src/routes/bookingRoutes.js';

function createBookingTestApp() {
  const referenceNow = new Date('2026-12-13T16:30:00.000Z');
  const events = new Map<string, Event>([
    [
      'evt-1',
      {
        id: 'evt-1',
        eventCode: 'VIT-RIVIERA-27',
        name: 'Riviera Pro Show',
        description: null,
        category: 'Music',
        venue: 'Outdoor Stadium',
        eventDate: new Date('2027-02-20T18:00:00.000Z'),
        ticketPrice: 400,
        posterUrl: null,
        totalSeats: 50,
        availableSeats: 5,
        deletedAt: null,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      },
    ],
  ]);
  const bookings = new Map<string, Booking>();
  let seq = 1;

  const bookingRepository: BookingRepository = {
    async reserveSeatsAndCreate(params: ReserveBookingParams): Promise<Booking> {
      const event = events.get(params.eventId);
      if (!event || event.deletedAt !== null) {
        throw new NotFoundError('Event not found');
      }
      if (event.availableSeats < params.seatsBooked) {
        throw new ConflictError('Not enough available seats');
      }

      event.availableSeats -= params.seatsBooked;
      const booking: Booking = {
        id: `bkg-${seq++}`,
        bookingCode: params.bookingCode,
        userId: params.userId,
        eventId: params.eventId,
        seatsBooked: params.seatsBooked,
        totalAmount: event.ticketPrice * params.seatsBooked,
        status: 'CONFIRMED',
        createdAt: params.now,
        updatedAt: params.now,
      };
      bookings.set(booking.id, { ...booking });
      return booking;
    },

    async findById(id: string): Promise<Booking | null> {
      const found = bookings.get(id);
      return found ? { ...found } : null;
    },

    async findByUserId(userId: string): Promise<Booking[]> {
      return Array.from(bookings.values())
        .filter((b) => b.userId === userId)
        .map((b) => ({ ...b }));
    },

    async cancelAndRestoreSeats(bookingId: string, now: Date): Promise<Booking> {
      const booking = bookings.get(bookingId);
      if (!booking) {
        throw new NotFoundError('Booking not found');
      }
      if (booking.status === 'CANCELLED') {
        throw new ConflictError('Booking is already cancelled');
      }
      const event = events.get(booking.eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }

      event.availableSeats += booking.seatsBooked;
      booking.status = 'CANCELLED';
      booking.updatedAt = now;
      return { ...booking };
    },
  };

  const tokenVerifier: TokenVerifier = {
    verifyAccessToken(token: string): AccessTokenPayload {
      const parts = token.split(':');
      if (parts[0] !== 'jwt' || parts.length !== 4) {
        throw new UnauthorizedError('Invalid or expired token');
      }
      return {
        sub: parts[1],
        role: parts[2] as UserRole,
        email: parts[3],
      };
    },
  };

  const bookingService = new BookingService(
    bookingRepository,
    () => referenceNow,
    () => `BKG-20261213-000${seq}`
  );
  const authenticate = createAuthenticateMiddleware(tokenVerifier);

  const app = express();
  app.use(express.json());
  app.use('/bookings', createBookingRouter({ bookingService, authenticate }));
  app.use(errorHandler);

  return { app, events };
}

describe('Booking Routes (TDD RED)', () => {
  const user1Token = 'Bearer jwt:usr-1:USER:sreya@example.com';
  const user2Token = 'Bearer jwt:usr-2:USER:arjun@example.com';

  it('rejects unauthenticated requests across all booking endpoints with 401', async () => {
    const { app } = createBookingTestApp();

    expect((await request(app).post('/bookings').send({ eventId: 'evt-1', seatsBooked: 1 })).status).toBe(401);
    expect((await request(app).get('/bookings/me')).status).toBe(401);
    expect((await request(app).get('/bookings/bkg-1')).status).toBe(401);
    expect((await request(app).patch('/bookings/bkg-1/cancel')).status).toBe(401);
  });

  it('creates a booking on POST /bookings and returns 201', async () => {
    const { app, events } = createBookingTestApp();

    const res = await request(app)
      .post('/bookings')
      .set('Authorization', user1Token)
      .send({ eventId: 'evt-1', seatsBooked: 2 });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('bkg-1');
    expect(res.body.bookingCode).toBe('BKG-20261213-0001');
    expect(res.body.totalAmount).toBe(800);
    expect(res.body.status).toBe('CONFIRMED');
    expect(events.get('evt-1')?.availableSeats).toBe(3);
  });

  it('returns 400 for invalid input and 409 when seats exceed availability', async () => {
    const { app } = createBookingTestApp();

    const badRes = await request(app)
      .post('/bookings')
      .set('Authorization', user1Token)
      .send({ eventId: 'evt-1', seatsBooked: 0 });
    expect(badRes.status).toBe(400);

    const conflictRes = await request(app)
      .post('/bookings')
      .set('Authorization', user1Token)
      .send({ eventId: 'evt-1', seatsBooked: 6 });
    expect(conflictRes.status).toBe(409);
  });

  it('lists current user bookings on GET /bookings/me and enforces ownership on GET /bookings/:id', async () => {
    const { app } = createBookingTestApp();

    const created = await request(app)
      .post('/bookings')
      .set('Authorization', user1Token)
      .send({ eventId: 'evt-1', seatsBooked: 2 });

    const meRes = await request(app).get('/bookings/me').set('Authorization', user1Token);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toHaveLength(1);
    expect(meRes.body[0].id).toBe(created.body.id);

    const forbiddenRes = await request(app)
      .get(`/bookings/${created.body.id}`)
      .set('Authorization', user2Token);
    expect(forbiddenRes.status).toBe(403);

    const notFoundRes = await request(app)
      .get('/bookings/bkg-missing')
      .set('Authorization', user1Token);
    expect(notFoundRes.status).toBe(404);
  });

  it('cancels a booking on PATCH /bookings/:id/cancel and restores event seats', async () => {
    const { app, events } = createBookingTestApp();

    const created = await request(app)
      .post('/bookings')
      .set('Authorization', user1Token)
      .send({ eventId: 'evt-1', seatsBooked: 3 });
    expect(events.get('evt-1')?.availableSeats).toBe(2);

    const forbiddenCancel = await request(app)
      .patch(`/bookings/${created.body.id}/cancel`)
      .set('Authorization', user2Token);
    expect(forbiddenCancel.status).toBe(403);

    const cancelRes = await request(app)
      .patch(`/bookings/${created.body.id}/cancel`)
      .set('Authorization', user1Token);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('CANCELLED');
    expect(events.get('evt-1')?.availableSeats).toBe(5);

    const duplicateCancel = await request(app)
      .patch(`/bookings/${created.body.id}/cancel`)
      .set('Authorization', user1Token);
    expect(duplicateCancel.status).toBe(409);
  });
});