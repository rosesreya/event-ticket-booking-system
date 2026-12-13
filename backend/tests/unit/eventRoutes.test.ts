import express from 'express';
import request from 'supertest';
import { UnauthorizedError } from '../../src/domain/errors.js';
import type { Event, EventRepository } from '../../src/domain/events/event.js';
import { EventService } from '../../src/domain/events/eventService.js';
import type { AccessTokenPayload, TokenVerifier, UserRole } from '../../src/domain/types.js';
import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { createAuthorizeMiddleware } from '../../src/middleware/authorize.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { createEventRouter } from '../../src/routes/eventRoutes.js';

function createEventTestApp(initialEvents: Event[] = []) {
  const events: Event[] = initialEvents.map((e) => ({ ...e }));
  let seq = 1;

  const eventRepository: EventRepository = {
    async findById(id) {
      const found = events.find((e) => e.id === id);
      return found ? { ...found } : null;
    },
    async findByCode(eventCode) {
      const normalized = eventCode.trim().toUpperCase();
      const found = events.find((e) => e.eventCode.trim().toUpperCase() === normalized);
      return found ? { ...found } : null;
    },
    async findAll() {
      return events.map((e) => ({ ...e }));
    },
    async create(data) {
      const now = new Date('2026-12-13T15:30:00.000Z');
      const created: Event = {
        ...data,
        id: `evt-${seq++}`,
        createdAt: now,
        updatedAt: now,
      };
      events.push({ ...created });
      return created;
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

  const eventService = new EventService(eventRepository);
  const authenticate = createAuthenticateMiddleware(tokenVerifier);
  const requireAdmin = createAuthorizeMiddleware(['ADMIN']);

  const app = express();
  app.use(express.json());
  app.use('/events', createEventRouter({ eventService, authenticate, requireAdmin }));
  app.use(errorHandler);

  return { app };
}

describe('Event Routes (TDD RED)', () => {
  const validPayload = {
    eventCode: 'vit-fest-2027',
    name: 'Riviera Cultural Night',
    description: 'Flagship live music concert',
    category: 'Music',
    venue: 'Outdoor Stadium',
    eventDate: '2027-02-20T18:00:00.000Z',
    ticketPrice: 500,
    posterUrl: 'https://cdn.example.com/riviera.jpg',
    totalSeats: 250,
  };

  it('rejects unauthenticated POST /events with 401', async () => {
    const { app } = createEventTestApp();

    const res = await request(app).post('/events').send(validPayload);
    expect(res.status).toBe(401);
  });

  it('rejects non-admin USER on POST /events with 403', async () => {
    const { app } = createEventTestApp();

    const res = await request(app)
      .post('/events')
      .set('Authorization', 'Bearer jwt:usr-1:USER:sreya@example.com')
      .send(validPayload);

    expect(res.status).toBe(403);
  });

  it('allows ADMIN to create an event on POST /events and returns 201', async () => {
    const { app } = createEventTestApp();

    const res = await request(app)
      .post('/events')
      .set('Authorization', 'Bearer jwt:admin-1:ADMIN:admin@example.com')
      .send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('evt-1');
    expect(res.body.eventCode).toBe('VIT-FEST-2027');
    expect(res.body.availableSeats).toBe(250);
    expect(res.body.deletedAt).toBeNull();
  });

  it('returns 400 on invalid payload and 409 on duplicate eventCode for ADMIN', async () => {
    const { app } = createEventTestApp();

    const badRes = await request(app)
      .post('/events')
      .set('Authorization', 'Bearer jwt:admin-1:ADMIN:admin@example.com')
      .send({ ...validPayload, totalSeats: -5 });
    expect(badRes.status).toBe(400);

    await request(app)
      .post('/events')
      .set('Authorization', 'Bearer jwt:admin-1:ADMIN:admin@example.com')
      .send(validPayload);

    const dupRes = await request(app)
      .post('/events')
      .set('Authorization', 'Bearer jwt:admin-1:ADMIN:admin@example.com')
      .send({ ...validPayload, eventCode: 'VIT-FEST-2027' });
    expect(dupRes.status).toBe(409);
  });

  it('allows public GET /events and GET /events/:id without authentication', async () => {
    const { app } = createEventTestApp();

    const created = await request(app)
      .post('/events')
      .set('Authorization', 'Bearer jwt:admin-1:ADMIN:admin@example.com')
      .send(validPayload);

    const listRes = await request(app).get('/events');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].eventCode).toBe('VIT-FEST-2027');

    const detailRes = await request(app).get(`/events/${created.body.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.id).toBe(created.body.id);

    const missingRes = await request(app).get('/events/non-existent-id');
    expect(missingRes.status).toBe(404);
  });
});