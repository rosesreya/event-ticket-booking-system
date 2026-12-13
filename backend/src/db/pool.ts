
import { Pool } from 'pg';
import { env } from '../config/env';

export const pool = env.DATABASE_URL
  ? new Pool({
      connectionString: env.DATABASE_URL,
    })
  : new Pool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
    });

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});
