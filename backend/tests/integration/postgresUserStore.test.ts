import dotenv from 'dotenv';
dotenv.config();
import { Pool } from 'pg';
import { DuplicateEmailError } from '../../src/domain/errors.js';
import { PostgresUserStore } from '../../src/infrastructure/persistence/postgresUserStore.js';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.DB_USER}:${encodeURIComponent(
    process.env.DB_PASSWORD ?? ''
  )}@${process.env.DB_HOST}:${process.env.DB_PORT}/event_ticket_booking_test`;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('PostgresUserStore Integration (PostgreSQL)', () => {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  const store = new PostgresUserStore(pool);

  afterEach(async () => {
    await pool.query('DELETE FROM users');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('retrieves an existing user case-insensitively by email', async () => {
    const inserted = await store.create({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$seededhashvalue',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
    });

    const found = await store.findByEmail('  SREYA.ROSE@EXAMPLE.COM  ');

    expect(found).not.toBeNull();
    expect(found).toEqual({
      id: inserted.id,
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$seededhashvalue',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
      createdAt: inserted.createdAt,
    });
  });

  it('creates a user and returns a valid UUID, timestamp, and optional fields', async () => {
    const created = await store.create({
      name: 'Sreya Rose',
      email: 'sreya.create@example.com',
      passwordHash: '$2b$10$createdhashvalue',
      role: 'USER',
      phoneNumber: '+91-9123456789',
      address: 'MG Road, Kochi',
    });

    expect(created.id).toMatch(UUID_REGEX);
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(Number.isNaN(created.createdAt.getTime())).toBe(false);
    expect(created.name).toBe('Sreya Rose');
    expect(created.email).toBe('sreya.create@example.com');
    expect(created.role).toBe('USER');
    expect(created.phoneNumber).toBe('+91-9123456789');
    expect(created.address).toBe('MG Road, Kochi');

    const defaulted = await store.create({
      name: 'Sreya Minimal',
      email: 'sreya.minimal@example.com',
      passwordHash: '$2b$10$minimalhashvalue',
      role: 'USER',
      phoneNumber: null,
      address: null,
    });

    expect(defaulted.id).toMatch(UUID_REGEX);
    expect(defaulted.createdAt).toBeInstanceOf(Date);
    expect(defaulted.phoneNumber).toBeNull();
    expect(defaulted.address).toBeNull();
  });

  it('rejects duplicate email via PostgreSQL unique constraint and throws DuplicateEmailError', async () => {
    await store.create({
      name: 'Sreya Rose',
      email: 'sreya.dup@example.com',
      passwordHash: '$2b$10$firsthashvalue',
      role: 'USER',
      phoneNumber: null,
      address: null,
    });

    await expect(
      store.create({
        name: 'Sreya Rose Duplicate',
        email: 'SREYA.DUP@EXAMPLE.COM',
        passwordHash: '$2b$10$secondhashvalue',
        role: 'USER',
        phoneNumber: null,
        address: null,
      })
    ).rejects.toThrow(DuplicateEmailError);

    const countResult = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM users WHERE LOWER(email) = $1',
      ['sreya.dup@example.com']
    );
    expect(countResult.rows[0]?.count).toBe('1');
  });
});