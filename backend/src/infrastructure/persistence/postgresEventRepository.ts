import { DuplicateEventCodeError } from '../../domain/errors.js';
import type { Event, EventRepository } from '../../domain/events/event.js';
import type { Queryable } from './postgresUserStore.js';

interface PgEventRow {
  id: string;
  event_code: string;
  name: string;
  description: string | null;
  category: string;
  venue: string;
  event_date: Date | string;
  ticket_price: number | string;
  poster_url: string | null;
  total_seats: number;
  available_seats: number;
  deleted_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const EVENT_COLUMNS = `
  id,
  event_code,
  name,
  description,
  category,
  venue,
  event_date,
  ticket_price,
  poster_url,
  total_seats,
  available_seats,
  deleted_at,
  created_at,
  updated_at
`;

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function mapRowToEvent(row: PgEventRow): Event {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    description: row.description ?? null,
    category: row.category,
    venue: row.venue,
    eventDate: toDate(row.event_date),
    ticketPrice: typeof row.ticket_price === 'number' ? row.ticket_price : Number(row.ticket_price),
    posterUrl: row.poster_url ?? null,
    totalSeats: row.total_seats,
    availableSeats: row.available_seats,
    deletedAt: row.deleted_at ? toDate(row.deleted_at) : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

function isPgUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505';
}

export class PostgresEventRepository implements EventRepository {
  constructor(private readonly db: Queryable) {}

  async findById(id: string): Promise<Event | null> {
    const result = await this.db.query(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE id = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [id]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return mapRowToEvent(result.rows[0] as unknown as PgEventRow);
  }

  async findByCode(eventCode: string): Promise<Event | null> {
    const normalizedCode = eventCode.trim().toUpperCase();
    const result = await this.db.query(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE UPPER(TRIM(event_code)) = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [normalizedCode]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return mapRowToEvent(result.rows[0] as unknown as PgEventRow);
  }

  async findAll(): Promise<Event[]> {
    const result = await this.db.query(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE deleted_at IS NULL
       ORDER BY event_date ASC, created_at ASC`
    );

    return result.rows.map((row) => mapRowToEvent(row as unknown as PgEventRow));
  }

  async create(event: Omit<Event, 'id' | 'createdAt' | 'updatedAt'>): Promise<Event> {
    try {
      const result = await this.db.query(
        `INSERT INTO events (
          event_code,
          name,
          description,
          category,
          venue,
          event_date,
          ticket_price,
          poster_url,
          total_seats,
          available_seats,
          deleted_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING ${EVENT_COLUMNS}`,
        [
          event.eventCode,
          event.name,
          event.description ?? null,
          event.category,
          event.venue,
          event.eventDate,
          event.ticketPrice,
          event.posterUrl ?? null,
          event.totalSeats,
          event.availableSeats,
          event.deletedAt ?? null,
        ]
      );

      return mapRowToEvent(result.rows[0] as unknown as PgEventRow);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateEventCodeError();
      }
      throw error;
    }
  }
}