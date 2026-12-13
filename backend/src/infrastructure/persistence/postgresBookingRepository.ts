
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors.js';

import type {
  Booking,
  BookingRepository,
  BookingStatus,
  ReserveBookingParams,
} from '../../domain/bookings/booking.js';

import { calculateTotalAmount } from '../../domain/bookings/bookingRules.js';

import type { Queryable } from './postgresUserStore.js';

export interface PoolClientLike extends Queryable {
  release(): void;
}

export interface TransactionPool extends Queryable {
  connect(): Promise<PoolClientLike>;
}

interface PgBookingRow {
  id: string;
  booking_code: string;
  user_id: string;
  event_id: string;
  tickets_count: number | string;
  unit_price: number | string;
  total_price: number | string;
  status: 'confirmed' | 'cancelled';
  booked_at: Date | string;
  updated_at: Date | string;
}

interface PgEventRow {
  id: string;
  event_code: string;
  name: string;
  venue: string;
  event_date: Date | string;
  ticket_price?: number | string;
  available_seats?: number;
  deleted_at: Date | string | null;
}

const BOOKING_COLUMNS = `
  id,
  booking_code,
  user_id,
  event_id,
  tickets_count,
  unit_price,
  total_price,
  status,
  booked_at,
  updated_at
`;

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function mapRowToBooking(row: PgBookingRow): Booking {
  const status: BookingStatus =
    row.status === 'confirmed' ? 'CONFIRMED' : 'CANCELLED';

  return {
    id: row.id,
    bookingCode: row.booking_code,
    userId: row.user_id,
    eventId: row.event_id,
    seatsBooked: Number(row.tickets_count),
    totalAmount: Number(row.total_price),
    status,
    createdAt: toDate(row.booked_at),
    updatedAt: toDate(row.updated_at),
  };
}

export class PostgresBookingRepository implements BookingRepository {
  constructor(private readonly pool: TransactionPool) {}

  private async runInTransaction<T>(
    work: (client: PoolClientLike) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const result = await work(client);

      await client.query('COMMIT');

      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original transaction error.
      }

      throw error;
    } finally {
      client.release();
    }
  }

  async reserveSeatsAndCreate(
    params: ReserveBookingParams
  ): Promise<Booking> {
    return this.runInTransaction(async (client) => {
      // Lock the event to prevent concurrent bookings
      // from reserving the same available seats.
      const eventResult = await client.query(
                `SELECT
        id,
        event_code,
        name,
        venue,
        event_date,
        ticket_price,
        available_seats,
        deleted_at
        FROM events
         WHERE id = $1
           AND deleted_at IS NULL
         FOR UPDATE`,
        [params.eventId]
      );

      if (eventResult.rows.length === 0) {
        throw new NotFoundError('Event not found');
      }

      const event = eventResult.rows[0] as unknown as PgEventRow;

      if (toDate(event.event_date).getTime() <= params.now.getTime()) {
        throw new ValidationError(
          'Cannot book tickets for a past or started event'
        );
      }

      const availableSeats = Number(event.available_seats);

      if (availableSeats < params.seatsBooked) {
        throw new ConflictError('Not enough available seats');
      }

      const ticketPrice = Number(event.ticket_price);

      const totalAmount = calculateTotalAmount(
        ticketPrice,
        params.seatsBooked
      );

      // Deduct the requested seats.
      await client.query(
        `UPDATE events
         SET available_seats = available_seats - $1
         WHERE id = $2`,
        [params.seatsBooked, params.eventId]
      );

      // Save the booking with the actual database column names.
      // Snapshot fields preserve event details at booking time.
      const insertResult = await client.query(
        `INSERT INTO bookings (
           booking_code,
           user_id,
           event_id,
           tickets_count,
           unit_price,
           total_price,
           status,
           booked_at,
           updated_at,
           event_code_snapshot,
           event_name_snapshot,
           event_venue_snapshot,
           event_date_snapshot
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, 'confirmed',
           $7, $7, $8, $9, $10, $11
         )
         RETURNING ${BOOKING_COLUMNS}`,
        [
          params.bookingCode,
          params.userId,
          params.eventId,
          params.seatsBooked,
          ticketPrice,
          totalAmount,
          params.now,
          // These values are supplied by the event lookup.
          // The query below must return them as well.
          event.event_code,
          event.name,
          event.venue,
          event.event_date,
        ]
      );

      return mapRowToBooking(
        insertResult.rows[0] as unknown as PgBookingRow
      );
    });
  }

  async findById(id: string): Promise<Booking | null> {
    const result = await this.pool.query(
      `SELECT ${BOOKING_COLUMNS}
       FROM bookings
       WHERE id = $1
       LIMIT 1`,
      [id]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return mapRowToBooking(
      result.rows[0] as unknown as PgBookingRow
    );
  }

  async findByUserId(userId: string): Promise<Booking[]> {
    const result = await this.pool.query(
      `SELECT ${BOOKING_COLUMNS}
       FROM bookings
       WHERE user_id = $1
       ORDER BY booked_at DESC`,
      [userId]
    );

    return result.rows.map((row) =>
      mapRowToBooking(row as unknown as PgBookingRow)
    );
  }

  async cancelAndRestoreSeats(
    bookingId: string,
    now: Date
  ): Promise<Booking> {
    return this.runInTransaction(async (client) => {
      // First identify the event associated with this booking.
      // This is an unlocked lookup; the actual locks follow below.
      const initialBookingResult = await client.query(
        `SELECT event_id
         FROM bookings
         WHERE id = $1`,
        [bookingId]
      );

      const initialBookingRow = initialBookingResult.rows[0];

if (!initialBookingRow) {
  throw new NotFoundError('Booking not found');
}

const eventId = String(initialBookingRow.event_id);

      // Always lock the event first.
      const eventResult = await client.query(
        `SELECT id, event_date, deleted_at
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [eventId]
      );

      if (eventResult.rows.length === 0) {
        throw new NotFoundError('Event not found');
      }

      const event = eventResult.rows[0] as unknown as PgEventRow;

      if (toDate(event.event_date).getTime() <= now.getTime()) {
        throw new ValidationError(
          'Cannot cancel booking after event has started'
        );
      }

      // Then lock the booking.
      const bookingResult = await client.query(
        `SELECT ${BOOKING_COLUMNS}
         FROM bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        throw new NotFoundError('Booking not found');
      }

      const booking = mapRowToBooking(
        bookingResult.rows[0] as unknown as PgBookingRow
      );

      if (booking.eventId !== eventId) {
        throw new ConflictError(
          'Booking event association changed'
        );
      }

      if (booking.status === 'CANCELLED') {
        throw new ConflictError('Booking is already cancelled');
      }

      // Restore the seats.
      await client.query(
        `UPDATE events
         SET available_seats = available_seats + $1
         WHERE id = $2`,
        [booking.seatsBooked, eventId]
      );

      // Mark the booking as cancelled.
      const updatedResult = await client.query(
        `UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = $2
         WHERE id = $1
         RETURNING ${BOOKING_COLUMNS}`,
        [bookingId, now]
      );

      return mapRowToBooking(
        updatedResult.rows[0] as unknown as PgBookingRow
      );
    });
  }
}
