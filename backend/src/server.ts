
import { env } from './config/env.js';
import { pool } from './db/pool.js';

import { AuthService } from './domain/authService.js';
import { EventService } from './domain/events/eventService.js';
import { BookingService } from './domain/bookings/bookingService.js';

import { PostgresUserStore } from './infrastructure/persistence/postgresUserStore.js';
import { PostgresEventRepository } from './infrastructure/persistence/postgresEventRepository.js';
import { PostgresBookingRepository } from './infrastructure/persistence/postgresBookingRepository.js';

import { BcryptPasswordHasher } from './infrastructure/security/bcryptPasswordHasher.js';
import { JwtTokenGenerator } from './infrastructure/security/jwtTokenGenerator.js';
import { JwtTokenVerifier } from './infrastructure/security/jwtTokenVerifier.js';

import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import { createAuthorizeMiddleware } from './middleware/authorize.js';

import { createApp } from './app.js';

// Persistence layer
const userStore = new PostgresUserStore(pool);
const eventRepository = new PostgresEventRepository(pool);
const bookingRepository = new PostgresBookingRepository(pool);

// Security dependencies
const passwordHasher = new BcryptPasswordHasher();

const tokenGenerator = new JwtTokenGenerator({
  secret: env.JWT_SECRET,
});

const tokenVerifier = new JwtTokenVerifier({
  secret: env.JWT_SECRET,
});

// Application services
const authService = new AuthService(
  userStore,
  passwordHasher,
  tokenGenerator,
);

const eventService = new EventService(eventRepository);

const bookingService = new BookingService(bookingRepository);

// Authentication and authorization middleware
const authenticate = createAuthenticateMiddleware(tokenVerifier);

const requireAdmin = createAuthorizeMiddleware(['ADMIN']);

// Application composition
const app = createApp({
  authService,
  eventService,
  bookingService,
  userStore,
  authenticate,
  requireAdmin,
  db: pool,
});

// Start server
const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down...`);

  server.close(async (error) => {
    if (error) {
      console.error('Error closing HTTP server:', error);
      process.exitCode = 1;
    }

    try {
      await pool.end();
      console.log('PostgreSQL connection pool closed');
    } catch (dbError) {
      console.error('Error closing PostgreSQL pool:', dbError);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
