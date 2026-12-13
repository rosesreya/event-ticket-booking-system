
import request from 'supertest';

import { createApp } from '../../src/app.js';

import type { AuthService } from '../../src/domain/authService.js';
import type { EventService } from '../../src/domain/events/eventService.js';
import type { UserStore } from '../../src/domain/types.js';

import { createAuthorizeMiddleware } from '../../src/middleware/authorize.js';

describe('Application composition root', () => {
  const authService = {
    register: jest.fn(),
    login: jest.fn(),
  } as unknown as AuthService;

  const eventService = {
    createEvent: jest.fn(),
    listEvents: jest.fn().mockResolvedValue([]),
    getEventById: jest.fn(),
  } as unknown as EventService;

  const userStore = {
    findByEmail: jest.fn(),
    create: jest.fn(),
  } as unknown as UserStore;

  const authenticate = jest.fn((_req, _res, next) => next());

  const requireAdmin = createAuthorizeMiddleware(['ADMIN']);

  const db = {
    query: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
  };

  const app = createApp({
    authService,
    eventService,
    userStore,
    authenticate,
    requireAdmin,
    db,
  });

  it('should return a working Express application', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'success',
      message: 'Event Ticket Booking API is running',
    });
  });

  it('should confirm database readiness', async () => {
    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(db.query).toHaveBeenCalledWith('SELECT 1');
  });

  it('should return 401 when accessing /auth/me without authentication', async () => {
    const response = await request(app).get('/auth/me');

    expect(response.status).toBe(401);
  });
});
