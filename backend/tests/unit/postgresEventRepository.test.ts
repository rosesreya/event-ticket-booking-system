
import type { Pool } from 'pg';

import {
  ConflictError,
  DuplicateEventCodeError,
  NotFoundError,
} from '../../src/domain/errors.js';

import type { Event } from '../../src/domain/events/event.js';

import { PostgresEventRepository } from '../../src/infrastructure/persistence/postgresEventRepository.js';

type QueryResult = {
  rows: Record<string, unknown>[];
};

type QueryHandler = (
  sql: string,
  params?: unknown[]
) => Promise<QueryResult>;

function createFakeDb(handler: QueryHandler) {
  const client = {
    query: jest.fn(handler),
    release: jest.fn(),
  };

  const pool = {
    query: jest.fn(handler),
    connect: jest.fn().mockResolvedValue(client),
  };

  return {
    db: pool as unknown as Pool,
    pool,
    client,
  };
}

describe('PostgresEventRepository', () => {
  const eventDate = new Date('2027-02-20T18:00:00.000Z');
  const createdAt = new Date('2026-12-13T15:10:00.000Z');
  const updatedAt = new Date('2026-12-13T15:10:00.000Z');

  const sampleRow = {
    id: 'evt-uuid-1',
    event_code: 'VIT-RIVIERA-27',
    name: 'Riviera Pro Show',
    description: 'Main stage concert',
    category: 'Music',
    venue: 'Outdoor Stadium',
    event_date: eventDate,
    ticket_price: '500.00',
    poster_url: 'https://cdn.example.com/riviera.jpg',
    total_seats: 300,
    available_seats: 300,
    deleted_at: null,
    created_at: createdAt,
    updated_at: updatedAt,
  };

  const expectedEvent: Event = {
    id: 'evt-uuid-1',
    eventCode: 'VIT-RIVIERA-27',
    name: 'Riviera Pro Show',
    description: 'Main stage concert',
    category: 'Music',
    venue: 'Outdoor Stadium',
    eventDate,
    ticketPrice: 500,
    posterUrl: 'https://cdn.example.com/riviera.jpg',
    totalSeats: 300,
    availableSeats: 300,
    deletedAt: null,
    createdAt,
    updatedAt,
  };

  describe('findById', () => {
    it('finds an active event by id and maps columns to Event', async () => {
      const { db } = createFakeDb(async (_sql, params) => {
        expect(params).toEqual(['evt-uuid-1']);
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.findById('evt-uuid-1')
      ).resolves.toEqual(expectedEvent);
    });

    it('returns null when the event does not exist', async () => {
      const { db } = createFakeDb(async () => ({ rows: [] }));

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.findById('missing-id')
      ).resolves.toBeNull();
    });
  });

  describe('findByCode', () => {
    it('finds an active event case-insensitively by eventCode', async () => {
      const { db } = createFakeDb(async (_sql, params) => {
        expect(params).toEqual(['VIT-RIVIERA-27']);
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.findByCode('  vit-riviera-27  ')
      ).resolves.toEqual(expectedEvent);
    });

    it('returns null when the event code does not exist', async () => {
      const { db } = createFakeDb(async () => ({ rows: [] }));

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.findByCode('MISSING-CODE')
      ).resolves.toBeNull();
    });
  });

  describe('findAll', () => {
    const referenceTime = new Date('2026-12-13T14:30:00.000Z');

    it('lists non-deleted upcoming events by default', async () => {
      let capturedSql = '';
      let capturedParams: unknown[] = [];

      const { db } = createFakeDb(async (sql, params) => {
        capturedSql = sql;
        capturedParams = params ?? [];
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.findAll(undefined, referenceTime)
      ).resolves.toEqual([expectedEvent]);

      expect(capturedSql).toContain('deleted_at IS NULL');
      expect(capturedSql).toContain('event_date > $1');
      expect(capturedSql).toContain('ORDER BY event_date ASC');
      expect(capturedParams).toEqual([referenceTime]);
    });

    it('includes past events when includePast is true', async () => {
      let capturedSql = '';
      let capturedParams: unknown[] = [];

      const { db } = createFakeDb(async (sql, params) => {
        capturedSql = sql;
        capturedParams = params ?? [];
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await repo.findAll({ includePast: true }, referenceTime);

      expect(capturedSql).toContain('deleted_at IS NULL');
      expect(capturedSql).not.toContain('event_date >');
      expect(capturedParams).toEqual([]);
    });

    it('filters by category using a case-insensitive exact match', async () => {
      let capturedSql = '';
      let capturedParams: unknown[] = [];

      const { db } = createFakeDb(async (sql, params) => {
        capturedSql = sql;
        capturedParams = params ?? [];
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await repo.findAll(
        { category: 'Music' },
        referenceTime
      );

      expect(capturedSql).toContain(
        'LOWER(TRIM(category)) = LOWER($2)'
      );
      expect(capturedParams).toEqual([
        referenceTime,
        'Music',
      ]);
    });

    it('searches event name, event code, venue and description', async () => {
      let capturedSql = '';
      let capturedParams: unknown[] = [];

      const { db } = createFakeDb(async (sql, params) => {
        capturedSql = sql;
        capturedParams = params ?? [];
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await repo.findAll(
        { search: 'Riviera' },
        referenceTime
      );

      expect(capturedSql).toContain('name ILIKE $2');
      expect(capturedSql).toContain('event_code ILIKE $2');
      expect(capturedSql).toContain('venue ILIKE $2');
      expect(capturedSql).toContain(
        "COALESCE(description, '') ILIKE $2"
      );
      expect(capturedParams).toEqual([
        referenceTime,
        '%Riviera%',
      ]);
    });

    it('applies date, price and availability filters together', async () => {
      let capturedSql = '';
      let capturedParams: unknown[] = [];

      const fromDate = new Date('2027-02-01T00:00:00.000Z');
      const toDate = new Date('2027-02-28T23:59:59.999Z');

      const { db } = createFakeDb(async (sql, params) => {
        capturedSql = sql;
        capturedParams = params ?? [];
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await repo.findAll(
        {
          fromDate,
          toDate,
          minPrice: 200,
          maxPrice: 700,
          onlyAvailable: true,
        },
        referenceTime
      );

      expect(capturedSql).toContain('event_date >= $2');
      expect(capturedSql).toContain('event_date <= $3');
      expect(capturedSql).toContain('ticket_price >= $4');
      expect(capturedSql).toContain('ticket_price <= $5');
      expect(capturedSql).toContain('available_seats > 0');

      expect(capturedParams).toEqual([
        referenceTime,
        fromDate,
        toDate,
        200,
        700,
      ]);
    });

    it('combines category, search, date, price and availability filters with AND', async () => {
      let capturedSql = '';
      let capturedParams: unknown[] = [];

      const fromDate = new Date('2027-02-01T00:00:00.000Z');
      const toDate = new Date('2027-02-28T23:59:59.999Z');

      const { db } = createFakeDb(async (sql, params) => {
        capturedSql = sql;
        capturedParams = params ?? [];
        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      await repo.findAll(
        {
          category: 'Music',
          search: 'Riviera',
          fromDate,
          toDate,
          minPrice: 200,
          maxPrice: 700,
          onlyAvailable: true,
        },
        referenceTime
      );

      expect(capturedSql).toContain('LOWER(TRIM(category))');
      expect(capturedSql).toContain('name ILIKE $3');
      expect(capturedSql).toContain('event_date >= $4');
      expect(capturedSql).toContain('event_date <= $5');
      expect(capturedSql).toContain('ticket_price >= $6');
      expect(capturedSql).toContain('ticket_price <= $7');
      expect(capturedSql).toContain('available_seats > 0');
      expect(capturedSql).toContain(' AND ');

      expect(capturedParams).toEqual([
        referenceTime,
        'Music',
        '%Riviera%',
        fromDate,
        toDate,
        200,
        700,
      ]);
    });

    it('always excludes soft-deleted events, including when includePast is true', async () => {
      let capturedSql = '';

      const { db } = createFakeDb(async (sql) => {
        capturedSql = sql;
        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      await repo.findAll({ includePast: true }, referenceTime);

      expect(capturedSql).toContain('deleted_at IS NULL');
    });
  });

  describe('create', () => {
    it('creates an event and returns the mapped Event record', async () => {
      const { db } = createFakeDb(async (_sql, params) => {
        expect(params).toEqual([
          'VIT-RIVIERA-27',
          'Riviera Pro Show',
          'Main stage concert',
          'Music',
          'Outdoor Stadium',
          eventDate,
          500,
          'https://cdn.example.com/riviera.jpg',
          300,
          300,
          null,
        ]);

        return { rows: [sampleRow] };
      });

      const repo = new PostgresEventRepository(db);

      const created = await repo.create({
        eventCode: 'VIT-RIVIERA-27',
        name: 'Riviera Pro Show',
        description: 'Main stage concert',
        category: 'Music',
        venue: 'Outdoor Stadium',
        eventDate,
        ticketPrice: 500,
        posterUrl: 'https://cdn.example.com/riviera.jpg',
        totalSeats: 300,
        availableSeats: 300,
        deletedAt: null,
      });

      expect(created).toEqual(expectedEvent);
    });

    it('translates PostgreSQL unique violation 23505 into DuplicateEventCodeError', async () => {
      const pgConflict = Object.assign(
        new Error('duplicate key value violates unique constraint'),
        {
          code: '23505',
          constraint: 'uq_events_code_lower_trim',
        }
      );

      const { db } = createFakeDb(async () => {
        throw pgConflict;
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.create({
          eventCode: 'VIT-RIVIERA-27',
          name: 'Duplicate Event',
          description: null,
          category: 'Music',
          venue: 'Outdoor Stadium',
          eventDate,
          ticketPrice: 500,
          posterUrl: null,
          totalSeats: 100,
          availableSeats: 100,
          deletedAt: null,
        })
      ).rejects.toThrow(DuplicateEventCodeError);
    });
  });

  describe('update', () => {
    it('updates an event inside a transaction and recalculates available seats', async () => {
      const updatedRow = {
        ...sampleRow,
        name: 'Updated Riviera Show',
        ticket_price: '750.00',
        total_seats: 350,
        available_seats: 345,
      };

      const { db, client } = createFakeDb(async (sql, params) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [sampleRow] };
        }

        if (sql.includes('SUM(tickets_count)')) {
          return {
            rows: [{ confirmed_tickets: 5 }],
          };
        }

        if (sql.includes('UPDATE events')) {
          expect(params).toEqual([
            'evt-uuid-1',
            'VIT-RIVIERA-27',
            'Updated Riviera Show',
            'Main stage concert',
            'Music',
            'Outdoor Stadium',
            eventDate,
            750,
            'https://cdn.example.com/riviera.jpg',
            350,
            345,
          ]);

          return { rows: [updatedRow] };
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      const updated = await repo.update('evt-uuid-1', {
        name: 'Updated Riviera Show',
        ticketPrice: 750,
        totalSeats: 350,
      });

      expect(updated.name).toBe('Updated Riviera Show');
      expect(updated.ticketPrice).toBe(750);
      expect(updated.totalSeats).toBe(350);
      expect(updated.availableSeats).toBe(345);

      expect(client.query).toHaveBeenCalledWith('BEGIN');
      expect(client.query).toHaveBeenCalledWith('COMMIT');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rejects event identity changes when confirmed bookings exist', async () => {
      const { db, client } = createFakeDb(async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [sampleRow] };
        }

        if (sql.includes('SUM(tickets_count)')) {
          return {
            rows: [{ confirmed_tickets: 5 }],
          };
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.update('evt-uuid-1', {
          venue: 'New Venue',
        })
      ).rejects.toThrow(ConflictError);

      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('allows ticket price changes when confirmed bookings exist', async () => {
      const updatedRow = {
        ...sampleRow,
        ticket_price: '800.00',
        available_seats: 295,
      };

      const { db } = createFakeDb(async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [sampleRow] };
        }

        if (sql.includes('SUM(tickets_count)')) {
          return {
            rows: [{ confirmed_tickets: 5 }],
          };
        }

        if (sql.includes('UPDATE events')) {
          return { rows: [updatedRow] };
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      const updated = await repo.update('evt-uuid-1', {
        ticketPrice: 800,
      });

      expect(updated.ticketPrice).toBe(800);
    });

    it('rejects reducing total seats below confirmed tickets', async () => {
      const { db, client } = createFakeDb(async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [sampleRow] };
        }

        if (sql.includes('SUM(tickets_count)')) {
          return {
            rows: [{ confirmed_tickets: 100 }],
          };
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.update('evt-uuid-1', {
          totalSeats: 50,
        })
      ).rejects.toThrow(ConflictError);

      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('throws NotFoundError when updating a missing or deleted event', async () => {
      const { db, client } = createFakeDb(async () => ({
        rows: [],
      }));

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.update('missing-id', {
          name: 'Updated Event',
        })
      ).rejects.toThrow(NotFoundError);

      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('translates duplicate event code violations into DuplicateEventCodeError', async () => {
      const pgConflict = Object.assign(
        new Error('duplicate key value violates unique constraint'),
        {
          code: '23505',
          constraint: 'uq_events_code_lower_trim',
        }
      );

      const { db } = createFakeDb(async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [sampleRow] };
        }

        if (sql.includes('SUM(tickets_count)')) {
          return {
            rows: [{ confirmed_tickets: 0 }],
          };
        }

        if (sql.includes('UPDATE events')) {
          throw pgConflict;
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.update('evt-uuid-1', {
          eventCode: 'VIT-NEW-CODE',
        })
      ).rejects.toThrow(DuplicateEventCodeError);
    });
  });

  describe('softDelete', () => {
    it('soft-deletes an event with no confirmed bookings', async () => {
      const { db, client } = createFakeDb(async (sql, params) => {
        if (sql.includes('SELECT id') && sql.includes('FOR UPDATE')) {
          expect(params).toEqual(['evt-uuid-1']);

          return {
            rows: [{ id: 'evt-uuid-1' }],
          };
        }

        if (sql.includes('COUNT(*)')) {
          return {
            rows: [{ confirmed_count: 0 }],
          };
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.softDelete('evt-uuid-1')
      ).resolves.toBeUndefined();

      expect(client.query).toHaveBeenCalledWith('BEGIN');
      expect(client.query).toHaveBeenCalledWith('COMMIT');

      expect(
        client.query.mock.calls.some(([sql]) =>
          sql.includes('SET deleted_at = NOW()')
        )
      ).toBe(true);

      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rejects soft deletion when confirmed bookings exist', async () => {
      const { db, client } = createFakeDb(async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return {
            rows: [{ id: 'evt-uuid-1' }],
          };
        }

        if (sql.includes('COUNT(*)')) {
          return {
            rows: [{ confirmed_count: 2 }],
          };
        }

        return { rows: [] };
      });

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.softDelete('evt-uuid-1')
      ).rejects.toThrow(ConflictError);

      expect(client.query).toHaveBeenCalledWith('ROLLBACK');

      expect(
        client.query.mock.calls.some(([sql]) =>
          sql.includes('SET deleted_at = NOW()')
        )
      ).toBe(false);

      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('throws NotFoundError when deleting a missing or already deleted event', async () => {
      const { db, client } = createFakeDb(async () => ({
        rows: [],
      }));

      const repo = new PostgresEventRepository(db);

      await expect(
        repo.softDelete('missing-id')
      ).rejects.toThrow(NotFoundError);

      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });
  });
});
