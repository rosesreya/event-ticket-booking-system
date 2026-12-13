
import express from 'express';
import request from 'supertest';

import {
  NotFoundError,
  UnauthorizedError,
} from '../../src/domain/errors.js';

import type {
  Event,
  EventRepository,
} from '../../src/domain/events/event.js';

import type { UpdateEventInput } from '../../src/domain/events/event.js';

import { EventService } from '../../src/domain/events/eventService.js';

import type {
  AccessTokenPayload,
  TokenVerifier,
  UserRole,
} from '../../src/domain/types.js';

import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { createAuthorizeMiddleware } from '../../src/middleware/authorize.js';
import { errorHandler } from '../../src/middleware/errorHandler';
import { createEventRouter } from '../../src/routes/eventRoutes.js';

function createEventTestApp(initialEvents: Event[] = []) {
  const events: Event[] = initialEvents.map((event) => ({ ...event }));

  let seq = 1;

  const eventRepository: EventRepository = {
    async findById(id) {
      const found = events.find(
        (event) => event.id === id && event.deletedAt === null
      );

      return found ? { ...found } : null;
    },

    async findByCode(eventCode) {
      const normalized = eventCode.trim().toUpperCase();

      const found = events.find(
        (event) =>
          event.eventCode.trim().toUpperCase() === normalized &&
          event.deletedAt === null
      );

      return found ? { ...found } : null;
    },

    async findAll(filter, referenceTime = new Date()) {
      // Always exclude soft-deleted events.
      let filteredEvents = events.filter(
        (event) => event.deletedAt === null
      );

      // Return upcoming events by default.
      if (!filter?.includePast) {
        filteredEvents = filteredEvents.filter(
          (event) => event.eventDate > referenceTime
        );
      }

      // Category: exact, case-insensitive match.
      if (filter?.category) {
        const category = filter.category.trim().toLowerCase();

        filteredEvents = filteredEvents.filter(
          (event) =>
            event.category.trim().toLowerCase() === category
        );
      }

      // Search across name, event code, venue and description.
      if (filter?.search) {
        const search = filter.search.trim().toLowerCase();

        filteredEvents = filteredEvents.filter((event) => {
          return (
            event.name.toLowerCase().includes(search) ||
            event.eventCode.toLowerCase().includes(search) ||
            event.venue.toLowerCase().includes(search) ||
            (event.description ?? '').toLowerCase().includes(search)
          );
        });
      }

      // Date range.
      if (filter?.fromDate) {
        filteredEvents = filteredEvents.filter(
          (event) => event.eventDate >= filter.fromDate!
        );
      }

      if (filter?.toDate) {
        filteredEvents = filteredEvents.filter(
          (event) => event.eventDate <= filter.toDate!
        );
      }

      // Price range.
      if (filter?.minPrice !== undefined) {
        filteredEvents = filteredEvents.filter(
          (event) => event.ticketPrice >= filter.minPrice!
        );
      }

      if (filter?.maxPrice !== undefined) {
        filteredEvents = filteredEvents.filter(
          (event) => event.ticketPrice <= filter.maxPrice!
        );
      }

      // Availability.
      if (filter?.onlyAvailable) {
        filteredEvents = filteredEvents.filter(
          (event) => event.availableSeats > 0
        );
      }

      return filteredEvents.map((event) => ({ ...event }));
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

    async update(id, input: UpdateEventInput) {
      const index = events.findIndex(
        (event) => event.id === id && event.deletedAt === null
      );

      if (index === -1) {
        throw new NotFoundError('Event not found');
      }

      const current = events[index]!;

      const updated: Event = {
        ...current,
        ...input,
        eventDate:
          input.eventDate !== undefined
            ? new Date(input.eventDate)
            : current.eventDate,
        updatedAt: new Date('2026-12-13T15:30:00.000Z'),
      };

      events[index] = updated;

      return { ...updated };
    },

    async softDelete(id) {
      const index = events.findIndex(
        (event) => event.id === id && event.deletedAt === null
      );

      if (index === -1) {
        throw new NotFoundError('Event not found');
      }

      events[index] = {
        ...events[index]!,
        deletedAt: new Date('2026-12-13T15:30:00.000Z'),
      };
    },
  };

  const tokenVerifier: TokenVerifier = {
    verifyAccessToken(token: string): AccessTokenPayload {
      const parts = token.split(':');

      if (parts[0] !== 'jwt' || parts.length !== 4) {
        throw new UnauthorizedError('Invalid or expired token');
      }

      return {
        sub: parts[1]!,
        role: parts[2] as UserRole,
        email: parts[3]!,
      };
    },
  };

  const eventService = new EventService(eventRepository);

  const authenticate = createAuthenticateMiddleware(tokenVerifier);
  const requireAdmin = createAuthorizeMiddleware(['ADMIN']);

  const app = express();

  app.use(express.json());

  app.use(
    '/events',
    createEventRouter({
      eventService,
      authenticate,
      requireAdmin,
    })
  );

  app.use(errorHandler);

  return { app, events };
}

describe('Event Routes', () => {
  const adminToken = 'Bearer jwt:admin-1:ADMIN:admin@example.com';
  const userToken = 'Bearer jwt:usr-1:USER:user@example.com';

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

  async function createEvent(app: express.Express) {
    return request(app)
      .post('/events')
      .set('Authorization', adminToken)
      .send(validPayload);
  }

  describe('POST /events', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .post('/events')
        .send(validPayload);

      expect(res.status).toBe(401);
    });

    it('rejects non-admin USER with 403', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .post('/events')
        .set('Authorization', userToken)
        .send(validPayload);

      expect(res.status).toBe(403);
    });

    it('allows ADMIN to create an event and returns 201', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .post('/events')
        .set('Authorization', adminToken)
        .send(validPayload);

      expect(res.status).toBe(201);
      expect(res.body.id).toBe('evt-1');
      expect(res.body.eventCode).toBe('VIT-FEST-2027');
      expect(res.body.availableSeats).toBe(250);
      expect(res.body.deletedAt).toBeNull();
    });

    it('returns 400 for invalid payload and 409 for duplicate eventCode', async () => {
      const { app } = createEventTestApp();

      const badRes = await request(app)
        .post('/events')
        .set('Authorization', adminToken)
        .send({
          ...validPayload,
          totalSeats: -5,
        });

      expect(badRes.status).toBe(400);

      await createEvent(app);

      const duplicateRes = await request(app)
        .post('/events')
        .set('Authorization', adminToken)
        .send({
          ...validPayload,
          eventCode: 'VIT-FEST-2027',
        });

      expect(duplicateRes.status).toBe(409);
    });
  });

  describe('GET /events', () => {
    it('allows public access to event listing and event details', async () => {
      const { app } = createEventTestApp();

      const created = await createEvent(app);

      const listRes = await request(app).get('/events');

      expect(listRes.status).toBe(200);
      expect(listRes.body).toHaveLength(1);
      expect(listRes.body[0].eventCode).toBe('VIT-FEST-2027');

      const detailRes = await request(app).get(
        `/events/${created.body.id}`
      );

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.id).toBe(created.body.id);

      const missingRes = await request(app).get(
        '/events/non-existent-id'
      );

      expect(missingRes.status).toBe(404);
    });
  });

  describe('PUT /events/:id', () => {
    it('rejects unauthenticated update requests with 401', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .put('/events/evt-1')
        .send({ name: 'Updated Event' });

      expect(res.status).toBe(401);
    });

    it('rejects non-admin update requests with 403', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .put('/events/evt-1')
        .set('Authorization', userToken)
        .send({ name: 'Updated Event' });

      expect(res.status).toBe(403);
    });

    it('allows ADMIN to update an event and returns 200', async () => {
      const { app } = createEventTestApp();

      const created = await createEvent(app);

      const res = await request(app)
        .put(`/events/${created.body.id}`)
        .set('Authorization', adminToken)
        .send({
          name: 'Updated Riviera Night',
          category: 'Cultural',
          ticketPrice: 750,
        });

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(created.body.id);
      expect(res.body.name).toBe('Updated Riviera Night');
      expect(res.body.category).toBe('Cultural');
      expect(res.body.ticketPrice).toBe(750);
    });

    it('returns 400 when update data is invalid', async () => {
      const { app } = createEventTestApp();

      const created = await createEvent(app);

      const res = await request(app)
        .put(`/events/${created.body.id}`)
        .set('Authorization', adminToken)
        .send({
          name: '   ',
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 when no update fields are provided', async () => {
      const { app } = createEventTestApp();

      const created = await createEvent(app);

      const res = await request(app)
        .put(`/events/${created.body.id}`)
        .set('Authorization', adminToken)
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 404 when updating a missing event', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .put('/events/missing-event')
        .set('Authorization', adminToken)
        .send({
          name: 'Updated Event',
        });

      expect(res.status).toBe(404);
    });

    it('rejects attempts to update system-managed fields', async () => {
      const { app } = createEventTestApp();

      const created = await createEvent(app);

      const res = await request(app)
        .put(`/events/${created.body.id}`)
        .set('Authorization', adminToken)
        .send({
          availableSeats: 10,
        });

      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /events/:id', () => {
    it('rejects unauthenticated delete requests with 401', async () => {
      const { app } = createEventTestApp();

      const res = await request(app).delete('/events/evt-1');

      expect(res.status).toBe(401);
    });

    it('rejects non-admin delete requests with 403', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .delete('/events/evt-1')
        .set('Authorization', userToken);

      expect(res.status).toBe(403);
    });

    it('allows ADMIN to soft-delete an event and returns 204', async () => {
      const { app, events } = createEventTestApp();

      const created = await createEvent(app);

      const res = await request(app)
        .delete(`/events/${created.body.id}`)
        .set('Authorization', adminToken);

      expect(res.status).toBe(204);

      const deletedEvent = events.find(
        (event) => event.id === created.body.id
      );

      expect(deletedEvent?.deletedAt).not.toBeNull();
    });

    it('returns 404 when deleting a missing event', async () => {
      const { app } = createEventTestApp();

      const res = await request(app)
        .delete('/events/missing-event')
        .set('Authorization', adminToken);

      expect(res.status).toBe(404);
    });

    it('does not return a soft-deleted event through public GET endpoints', async () => {
      const { app } = createEventTestApp();

      const created = await createEvent(app);

      await request(app)
        .delete(`/events/${created.body.id}`)
        .set('Authorization', adminToken);

      const detailRes = await request(app).get(
        `/events/${created.body.id}`
      );

      expect(detailRes.status).toBe(404);

      const listRes = await request(app).get('/events');

      expect(listRes.status).toBe(200);
      expect(listRes.body).toHaveLength(0);
    });
  });
});
