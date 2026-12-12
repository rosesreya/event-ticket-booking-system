import { DuplicateEmailError } from '../../domain/errors.js';
import type { UserRecord, UserRole, UserStore } from '../../domain/types.js';

export interface QueryResultRow {
  [column: string]: unknown;
}

export interface QueryResultLike {
  rows: QueryResultRow[];
}

export interface Queryable {
  query(queryText: string, values?: unknown[]): Promise<QueryResultLike>;
}

interface PgUserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  phone_number: string | null;
  address: string | null;
  created_at: Date | string;
}

function mapRowToUserRecord(row: PgUserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    phoneNumber: row.phone_number ?? null,
    address: row.address ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
  };
}

function isPgUniqueViolation(error: unknown): error is { code?: string; constraint?: string } {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505';
}

export class PostgresUserStore implements UserStore {
  constructor(private readonly db: Queryable) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await this.db.query(
      `SELECT id, name, email, password_hash, role, phone_number, address, created_at
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return mapRowToUserRecord(result.rows[0] as unknown as PgUserRow);
  }

  async create(user: Omit<UserRecord, 'id' | 'createdAt'>): Promise<UserRecord> {
    try {
      const result = await this.db.query(
        `INSERT INTO users (name, email, password_hash, role, phone_number, address)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, email, password_hash, role, phone_number, address, created_at`,
        [
          user.name,
          user.email,
          user.passwordHash,
          user.role,
          user.phoneNumber ?? null,
          user.address ?? null,
        ]
      );

      return mapRowToUserRecord(result.rows[0] as unknown as PgUserRow);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateEmailError();
      }
      throw error;
    }
  }
}