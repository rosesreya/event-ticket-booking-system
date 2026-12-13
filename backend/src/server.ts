
import { env } from './config/env.js';
import { pool } from './db/pool.js';

import { AuthService } from './domain/authService.js';

import { PostgresUserStore } from './infrastructure/persistence/postgresUserStore.js';

import { BcryptPasswordHasher } from './infrastructure/security/bcryptPasswordHasher.js';
import { JwtTokenGenerator } from './infrastructure/security/jwtTokenGenerator.js';
import { JwtTokenVerifier } from './infrastructure/security/jwtTokenVerifier.js';

import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import { createApp } from './app.js';

const userStore = new PostgresUserStore(pool);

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

const authenticate = createAuthenticateMiddleware(tokenVerifier);

const app = createApp({
  authService,
  userStore,
  authenticate,
  db: pool,
});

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
