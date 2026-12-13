
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors.js';

import type { Booking } from '../../src/domain/bookings/booking.js';

import {
  PostgresBookingRepository,
  type PoolClientLike,
  type TransactionPool,
} from '../../src/infrastructure/persistence/postgresBookingRepository.js';

function createMockClient(
  responder: (
    sql: string,
    params?: unknown[]
  ) => Promise<{ rows: Record<string, unknown>[] }>
) {
  const executedSql: string[] = [];

  const client: PoolClientLike = {
    query: jest.fn(async (sql: string, params?: unknown[]) => {
      executedSql.push(sql.trim());
      return responder(sql, params);
    }),
    release: jest.fn(),
  };

  const pool: TransactionPool = {
    query: jest.fn(async (sql: string, params?: unknown[]) => {
      return responder(sql, params);
    }),
    connect: jest.fn(async () => client),
  };

  return { pool, client, executedSql };
}

describe('PostgresBookingRepository (TDD RED)', () => {
  const now = new Date('2026-12-13T16:15:00.000Z');

  const futureEventDate = new Date('2027-02-20T18:00:00.000Z');

  // Represents the actual PostgreSQL bookings table structure.
  const bookingRow = {
    id: 'bkg-uuid-1',
    booking_code: 'BKG-20261213-A1B2C3',
    user_id: 'usr-uuid-1',
    event_id: 'evt-uuid-1',
    tickets_count: 2,
    unit_price: '450.00',
    total_price: '900.00',
    status: 'confirmed',
    booked_at: now,
    updated_at: now,
  };

  // Represents the Booking domain model.
  const expectedBooking: Booking = {
    id: 'bkg-uuid-1',
    bookingCode: 'BKG-20261213-A1B2C3',
    userId: 'usr-uuid-1',
    eventId: 'evt-uuid-1',
    seatsBooked: 2,
    totalAmount: 900,
    status: 'CONFIRMED',
    createdAt: now,
    updatedAt: now,
  };

  describe('reserveSeatsAndCreate', () => {
    it('reserves seats inside a transaction with FOR UPDATE and commits', async () => {
      const { pool, client, executedSql } = createMockClient(
        async (sql) => {
          if (sql.includes('FROM events') && sql.includes('FOR UPDATE')) {
            return {
              rows: [
                {
                  id: 'evt-uuid-1',
                  event_date: futureEventDate,
                  ticket_price: '450.00',
                  available_seats: 10,
                  deleted_at: null,
                },
              ],
            };
          }

          if (sql.startsWith('INSERT INTO bookings')) {
            return { rows: [bookingRow] };
          }

          return { rows: [] };
        }
      );

      const repo = new PostgresBookingRepository(pool);

      const result = await repo.reserveSeatsAndCreate({
        bookingCode: 'BKG-20261213-A1B2C3',
        userId: 'usr-uuid-1',
        eventId: 'evt-uuid-1',
        seatsBooked: 2,
        now,
      });

      expect(result).toEqual(expectedBooking);

      expect(executedSql[0]).toBe('BEGIN');
      expect(executedSql).toContain('COMMIT');

      expect(
        executedSql.some(
          (sql) =>
            sql.includes('FROM events') && sql.includes('FOR UPDATE')
        )
      ).toBe(true);

      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rolls back and throws ConflictError when available seats are insufficient', async () => {
      const { pool, client, executedSql } = createMockClient(
        async (sql) => {
          if (sql.includes('FROM events') && sql.includes('FOR UPDATE')) {
            return {
              rows: [
                {
                  id: 'evt-uuid-1',
                  event_date: futureEventDate,
                  ticket_price: '450.00',
                  available_seats: 1,
                  deleted_at: null,
                },
              ],
            };
          }

          return { rows: [] };
        }
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.reserveSeatsAndCreate({
          bookingCode: 'BKG-20261213-A1B2C3',
          userId: 'usr-uuid-1',
          eventId: 'evt-uuid-1',
          seatsBooked: 2,
          now,
        })
      ).rejects.toThrow(ConflictError);

      expect(executedSql).toContain('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rolls back and throws NotFoundError when the event does not exist', async () => {
      const { pool, client, executedSql } = createMockClient(
        async () => ({ rows: [] })
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.reserveSeatsAndCreate({
          bookingCode: 'BKG-1',
          userId: 'usr-1',
          eventId: 'missing-evt',
          seatsBooked: 1,
          now,
        })
      ).rejects.toThrow(NotFoundError);

      expect(executedSql).toContain('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rolls back and throws ValidationError when the event is in the past', async () => {
      const { pool, client, executedSql } = createMockClient(
        async (sql) => {
          if (sql.includes('FROM events') && sql.includes('FOR UPDATE')) {
            return {
              rows: [
                {
                  id: 'evt-past',
                  event_date: new Date('2026-12-01T10:00:00.000Z'),
                  ticket_price: '200.00',
                  available_seats: 20,
                  deleted_at: null,
                },
              ],
            };
          }

          return { rows: [] };
        }
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.reserveSeatsAndCreate({
          bookingCode: 'BKG-2',
          userId: 'usr-1',
          eventId: 'evt-past',
          seatsBooked: 1,
          now,
        })
      ).rejects.toThrow(ValidationError);

      expect(executedSql).toContain('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });
  });

  describe('findById and findByUserId', () => {
    it('finds a booking by its id', async () => {
      const { pool } = createMockClient(
        async () => ({ rows: [bookingRow] })
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.findById('bkg-uuid-1')
      ).resolves.toEqual(expectedBooking);
    });

    it('finds all bookings belonging to a user', async () => {
      const { pool } = createMockClient(
        async () => ({ rows: [bookingRow] })
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.findByUserId('usr-uuid-1')
      ).resolves.toEqual([expectedBooking]);
    });

    it('returns null when a booking does not exist', async () => {
      const { pool } = createMockClient(
        async () => ({ rows: [] })
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.findById('missing-booking')
      ).resolves.toBeNull();
    });

    it('returns an empty array when a user has no bookings', async () => {
      const { pool } = createMockClient(
        async () => ({ rows: [] })
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.findByUserId('usr-uuid-1')
      ).resolves.toEqual([]);
    });
  });

  describe('cancelAndRestoreSeats', () => {
    it('cancels a booking and restores seats inside a transaction', async () => {
      const cancelledRow = {
        ...bookingRow,
        status: 'cancelled',
      };

      const { pool, client, executedSql } = createMockClient(
        async (sql) => {
          // Initial lookup to identify the event associated with the booking.
          if (
            sql.includes('FROM bookings') &&
            !sql.includes('FOR UPDATE') &&
            !sql.startsWith('UPDATE')
          ) {
            return {
              rows: [{ event_id: 'evt-uuid-1' }],
            };
          }

          // Lock the event first.
          if (
            sql.includes('FROM events') &&
            sql.includes('FOR UPDATE')
          ) {
            return {
              rows: [
                {
                  id: 'evt-uuid-1',
                  event_date: futureEventDate,
                  deleted_at: null,
                },
              ],
            };
          }

          // Then lock and retrieve the booking.
          if (
            sql.includes('FROM bookings') &&
            sql.includes('FOR UPDATE')
          ) {
            return { rows: [bookingRow] };
          }

          if (sql.startsWith('UPDATE bookings')) {
            return { rows: [cancelledRow] };
          }

          return { rows: [] };
        }
      );

      const repo = new PostgresBookingRepository(pool);

      const cancelled = await repo.cancelAndRestoreSeats(
        'bkg-uuid-1',
        now
      );

      expect(cancelled.status).toBe('CANCELLED');

      expect(executedSql[0]).toBe('BEGIN');
      expect(executedSql).toContain('COMMIT');

      const eventLockIndex = executedSql.findIndex(
        (sql) =>
          sql.includes('FROM events') && sql.includes('FOR UPDATE')
      );

      const bookingLockIndex = executedSql.findIndex(
        (sql) =>
          sql.includes('FROM bookings') && sql.includes('FOR UPDATE')
      );

      expect(eventLockIndex).toBeGreaterThan(-1);
      expect(bookingLockIndex).toBeGreaterThan(-1);

      // Event must be locked before booking.
      expect(eventLockIndex).toBeLessThan(bookingLockIndex);

      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rolls back when the booking does not exist', async () => {
      const { pool, client, executedSql } = createMockClient(
        async () => ({ rows: [] })
      );

      const repo = new PostgresBookingRepository(pool);

      await expect(
        repo.cancelAndRestoreSeats('missing-booking', now)
      ).rejects.toThrow(NotFoundError);

      expect(executedSql).toContain('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });
  });
});
