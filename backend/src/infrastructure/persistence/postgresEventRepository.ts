import { Pool, type PoolClient } from 'pg';

import {
  ConflictError,
  DuplicateEventCodeError,
  NotFoundError,
} from '../../domain/errors.js';

import type {
  Event,
  EventRepository,
  EventSearchFilter,
  NewEvent,
  UpdateEventInput,
} from '../../domain/events/event.js';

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
    ticketPrice:
      typeof row.ticket_price === 'number'
        ? row.ticket_price
        : Number(row.ticket_price),
    posterUrl: row.poster_url ?? null,
    totalSeats: row.total_seats,
    availableSeats: row.available_seats,
    deletedAt: row.deleted_at ? toDate(row.deleted_at) : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

function isPgUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === '23505'
  );
}

export class PostgresEventRepository implements EventRepository {
  constructor(private readonly db: Pool) {}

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
       WHERE UPPER(TRIM(event_code)) = $1
         AND deleted_at IS NULL
       LIMIT 1`,
      [normalizedCode]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return mapRowToEvent(result.rows[0] as unknown as PgEventRow);
  }

  
async findAll(
  filter?: EventSearchFilter,
  referenceTime: Date = new Date()
): Promise<Event[]> {
  const conditions: string[] = [
    'deleted_at IS NULL',
  ];

  const params: unknown[] = [];

  // Exclude past events unless includePast is true.
  if (!filter?.includePast) {
    params.push(referenceTime);
    conditions.push(`event_date > $${params.length}`);
  }

  // Exact, case-insensitive category matching.
  if (filter?.category) {
    params.push(filter.category.trim());

    conditions.push(
      `LOWER(TRIM(category)) = LOWER($${params.length})`
    );
  }

  // Partial search across event name, code, venue and description.
  if (filter?.search) {
    params.push(`%${filter.search.trim()}%`);

    const index = params.length;

    conditions.push(`
      (
        name ILIKE $${index}
        OR event_code ILIKE $${index}
        OR venue ILIKE $${index}
        OR COALESCE(description, '') ILIKE $${index}
      )
    `);
  }

  // Events on or after the specified start date.
  if (filter?.fromDate) {
    params.push(filter.fromDate);

    conditions.push(
      `event_date >= $${params.length}`
    );
  }

  // Events on or before the specified end timestamp.
  if (filter?.toDate) {
    params.push(filter.toDate);

    conditions.push(
      `event_date <= $${params.length}`
    );
  }

  // Minimum ticket price.
  if (filter?.minPrice !== undefined) {
    params.push(filter.minPrice);

    conditions.push(
      `ticket_price >= $${params.length}`
    );
  }

  // Maximum ticket price.
  if (filter?.maxPrice !== undefined) {
    params.push(filter.maxPrice);

    conditions.push(
      `ticket_price <= $${params.length}`
    );
  }

  // Exclude sold-out events when requested.
  if (filter?.onlyAvailable) {
    conditions.push('available_seats > 0');
  }

  const result = await this.db.query(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE ${conditions.join(' AND ')}
     ORDER BY event_date ASC, created_at ASC`,
    params
  );

  return result.rows.map((row) =>
    mapRowToEvent(row as unknown as PgEventRow)
  );
}


  async create(event: NewEvent): Promise<Event> {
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

  async update(
    id: string,
    input: UpdateEventInput
  ): Promise<Event> {
    const client = await this.db.connect();

    try {
      await client.query('BEGIN');

      const eventResult = await client.query(
        `SELECT ${EVENT_COLUMNS}
         FROM events
         WHERE id = $1 AND deleted_at IS NULL
         FOR UPDATE`,
        [id]
      );

      if (eventResult.rows.length === 0) {
        throw new NotFoundError('Event not found');
      }

      const currentEvent = mapRowToEvent(
        eventResult.rows[0] as unknown as PgEventRow
      );

      const bookingsResult = await client.query(
        `SELECT COALESCE(SUM(tickets_count), 0)::INTEGER AS confirmed_tickets
         FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'`,
        [id]
      );

      const confirmedTickets = Number(
        bookingsResult.rows[0]?.confirmed_tickets ?? 0
      );

      const changesBookingIdentity =
        (input.eventCode !== undefined &&
          input.eventCode !== currentEvent.eventCode) ||
        (input.venue !== undefined && input.venue !== currentEvent.venue) ||
        (input.eventDate !== undefined &&
          new Date(input.eventDate).getTime() !==
            currentEvent.eventDate.getTime());

      if (changesBookingIdentity && confirmedTickets > 0) {
        throw new ConflictError(
          'Event code, venue and date cannot be changed while confirmed bookings exist'
        );
      }

      const newTotalSeats = input.totalSeats ?? currentEvent.totalSeats;

      if (newTotalSeats < confirmedTickets) {
        throw new ConflictError(
          'Total seats cannot be lower than the number of confirmed tickets'
        );
      }

      const newAvailableSeats = newTotalSeats - confirmedTickets;

      const result = await client.query(
        `UPDATE events
         SET
           event_code = $2,
           name = $3,
           description = $4,
           category = $5,
           venue = $6,
           event_date = $7,
           ticket_price = $8,
           poster_url = $9,
           total_seats = $10,
           available_seats = $11
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING ${EVENT_COLUMNS}`,
        [
          id,
          input.eventCode ?? currentEvent.eventCode,
          input.name ?? currentEvent.name,
          input.description !== undefined
            ? input.description
            : currentEvent.description,
          input.category ?? currentEvent.category,
          input.venue ?? currentEvent.venue,
          input.eventDate !== undefined
            ? new Date(input.eventDate)
            : currentEvent.eventDate,
          input.ticketPrice ?? currentEvent.ticketPrice,
          input.posterUrl !== undefined
            ? input.posterUrl
            : currentEvent.posterUrl,
          newTotalSeats,
          newAvailableSeats,
        ]
      );

      await client.query('COMMIT');

      return mapRowToEvent(result.rows[0] as unknown as PgEventRow);
    } catch (error) {
      await client.query('ROLLBACK');

      if (isPgUniqueViolation(error)) {
        throw new DuplicateEventCodeError();
      }

      throw error;
    } finally {
      client.release();
    }
  }

  async softDelete(id: string): Promise<void> {
    const client: PoolClient = await this.db.connect();

    try {
      await client.query('BEGIN');

      const eventResult = await client.query(
        `SELECT id
         FROM events
         WHERE id = $1 AND deleted_at IS NULL
         FOR UPDATE`,
        [id]
      );

      if (eventResult.rows.length === 0) {
        throw new NotFoundError('Event not found');
      }

      const bookingsResult = await client.query(
        `SELECT COUNT(*)::INTEGER AS confirmed_count
         FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'`,
        [id]
      );

      const confirmedCount = Number(
        bookingsResult.rows[0]?.confirmed_count ?? 0
      );

      if (confirmedCount > 0) {
        throw new ConflictError(
          'An event with confirmed bookings cannot be deleted'
        );
      }

      await client.query(
        `UPDATE events
         SET deleted_at = NOW()
         WHERE id = $1 AND deleted_at IS NULL`,
        [id]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}