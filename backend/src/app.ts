
import express, { type RequestHandler } from 'express';

import type { AuthService } from './domain/authService.js';
import type { EventService } from './domain/events/eventService.js';
import type { BookingService } from './domain/bookings/bookingService.js';
import type { UserStore } from './domain/types.js';
import type { Queryable } from './infrastructure/persistence/postgresUserStore.js';

import { createAuthRouter } from './routes/authRoutes.js';
import { createEventRouter } from './routes/eventRoutes.js';
import { createBookingRouter } from './routes/bookingRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

export interface AppDependencies {
  authService: AuthService;
  eventService: EventService;
  bookingService: BookingService;
  userStore: UserStore;
  authenticate: RequestHandler;
  requireAdmin: RequestHandler;
  db: Queryable;
}

export function createApp({
  authService,
  eventService,
  bookingService,
  userStore,
  authenticate,
  requireAdmin,
  db,
}: AppDependencies) {
  const app = express();

  app.use(express.json());

  // Basic health check
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'Event Ticket Booking API is running',
    });
  });

  // Database readiness check
  app.get('/health/ready', async (_req, res) => {
    try {
      await db.query('SELECT 1');

      res.status(200).json({
        status: 'success',
        message: 'Application and database are ready',
      });
    } catch (error) {
      console.error('Database readiness check failed:', error);

      res.status(503).json({
        status: 'error',
        message: 'Database is unavailable',
      });
    }
  });

  // Authentication routes
  app.use(
    '/auth',
    createAuthRouter({
      authService,
      userStore,
      authenticate,
    }),
  );

  // Event management routes
  app.use(
    '/api/events',
    createEventRouter({
      eventService,
      authenticate,
      requireAdmin,
    }),
  );

  // Booking routes
  app.use(
    '/api/bookings',
    createBookingRouter({
      bookingService,
      authenticate,
    }),
  );

  // Central error handler must be registered last
  app.use(errorHandler);

  return app;
}
