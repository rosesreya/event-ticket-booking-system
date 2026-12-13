
import { DuplicateEmailError } from '../../src/domain/errors.js';
import { PostgresUserStore } from '../../src/infrastructure/persistence/postgresUserStore.js';
import { testPool } from '../../src/db/testPool.js';

const TEST_EMAILS = [
  'sreya.rose@example.com',
  'sreya.create@example.com',
  'sreya.minimal@example.com',
  'sreya.dup@example.com',
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('PostgresUserStore Integration (PostgreSQL)', () => {
  const store = new PostgresUserStore(testPool);

  async function cleanTestUsers(): Promise<void> {
    await testPool.query(
      `DELETE FROM bookings
       WHERE user_id IN (
         SELECT id FROM users
         WHERE LOWER(email) = ANY($1::text[])
       )`,
      [TEST_EMAILS],
    );

    await testPool.query(
      'DELETE FROM users WHERE LOWER(email) = ANY($1::text[])',
      [TEST_EMAILS],
    );
  }

  beforeEach(async () => {
    await cleanTestUsers();
  });

  afterEach(async () => {
    await cleanTestUsers();
  });

  afterAll(async () => {
    await testPool.end();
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
      }),
    ).rejects.toThrow(DuplicateEmailError);

    const countResult = await testPool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM users WHERE LOWER(email) = $1',
      ['sreya.dup@example.com'],
    );

    expect(countResult.rows[0]?.count).toBe('1');
  });
});
