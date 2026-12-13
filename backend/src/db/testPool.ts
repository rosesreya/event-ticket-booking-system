
import { Pool } from 'pg';
import { env } from '../config/env.js';

const testDatabaseName = process.env.TEST_DB_NAME;

if (testDatabaseName !== 'event_ticket_booking_test') {
  throw new Error(
    'Integration tests must use event_ticket_booking_test'
  );
}

export const testPool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: testDatabaseName,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
});

testPool.on('error', (error) => {
  console.error('Unexpected test PostgreSQL pool error:', error);
});
