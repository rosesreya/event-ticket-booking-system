import { DuplicateEmailError } from '../../src/domain/errors.js';
import type { UserRecord } from '../../src/domain/types.js';
import {
  PostgresUserStore,
  type Queryable,
} from '../../src/infrastructure/persistence/postgresUserStore.js';

function createFakeDb(
  handler: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
): Queryable {
  return {
    query: jest.fn(handler),
  };
}

describe('PostgresUserStore', () => {
  it('finds a user case-insensitively and maps snake_case columns to UserRecord', async () => {
    const createdAt = new Date('2026-12-12T20:30:00.000Z');
    const db = createFakeDb(async (_sql, params) => {
      expect(params).toEqual(['sreya.rose@example.com']);
      return {
        rows: [
          {
            id: '11111111-1111-1111-1111-111111111111',
            name: 'Sreya Rose',
            email: 'sreya.rose@example.com',
            password_hash: '$2b$10$hashedvalue',
            role: 'USER',
            phone_number: '+91-9876543210',
            address: 'Kochi, Kerala',
            created_at: createdAt,
          },
        ],
      };
    });

    const store = new PostgresUserStore(db);
    const user: UserRecord | null = await store.findByEmail('  SREYA.ROSE@EXAMPLE.COM  ');

    expect(user).toEqual({
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedvalue',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
      createdAt,
    });
  });

  it('returns null when no user matches the email', async () => {
    const db = createFakeDb(async () => ({ rows: [] }));
    const store = new PostgresUserStore(db);

    await expect(store.findByEmail('missing@example.com')).resolves.toBeNull();
  });

  it('creates a user and maps the inserted row to UserRecord', async () => {
    const createdAt = new Date('2026-12-12T20:35:00.000Z');
    const db = createFakeDb(async (_sql, params) => {
      expect(params).toEqual([
        'Sreya Rose',
        'sreya.rose@example.com',
        '$2b$10$hashedvalue',
        'USER',
        null,
        null,
      ]);
      return {
        rows: [
          {
            id: '22222222-2222-2222-2222-222222222222',
            name: 'Sreya Rose',
            email: 'sreya.rose@example.com',
            password_hash: '$2b$10$hashedvalue',
            role: 'USER',
            phone_number: null,
            address: null,
            created_at: createdAt,
          },
        ],
      };
    });

    const store = new PostgresUserStore(db);
    const created = await store.create({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedvalue',
      role: 'USER',
      phoneNumber: null,
      address: null,
    });

    expect(created).toEqual({
      id: '22222222-2222-2222-2222-222222222222',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedvalue',
      role: 'USER',
      phoneNumber: null,
      address: null,
      createdAt,
    });
  });

  it('throws DuplicateEmailError on PostgreSQL unique violation 23505', async () => {
    const pgConflict = Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
      constraint: 'uq_users_email_lower',
    });
    const db = createFakeDb(async () => {
      throw pgConflict;
    });

    const store = new PostgresUserStore(db);

    await expect(
      store.create({
        name: 'Sreya Rose',
        email: 'sreya.rose@example.com',
        passwordHash: '$2b$10$hashedvalue',
        role: 'USER',
        phoneNumber: null,
        address: null,
      })
    ).rejects.toThrow(DuplicateEmailError);
  });
});