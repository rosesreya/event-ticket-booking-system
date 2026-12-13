
import { randomUUID } from 'node:crypto';

import {
  ConflictError,
  DuplicateEventCodeError,
} from '../../src/domain/errors.js';

import type { Event } from '../../src/domain/events/event.js';

import { PostgresEventRepository } from '../../src/infrastructure/persistence/postgresEventRepository.js';

import { testPool } from '../../src/db/testPool.js';

describe('PostgresEventRepository Integration (PostgreSQL)', () => {
  const repository = new PostgresEventRepository(testPool);

  const eventCodes: string[] = [];
  const userIds: string[] = [];

  const createEventInput = (
    overrides: Partial<Omit<Event, 'id' | 'createdAt' | 'updatedAt'>> = {}
  ) => {
    const eventCode = `TEST-${randomUUID()}`;
    eventCodes.push(eventCode);

    return {
      eventCode,
      name: 'Integration Test Event',
      description: 'Event created during integration testing',
      category: 'Technology',
      venue: 'Test Convention Center',
      eventDate: new Date('2027-06-15T10:00:00.000Z'),
      ticketPrice: 500,
      posterUrl: null,
      totalSeats: 100,
      availableSeats: 100,
      deletedAt: null,
      ...overrides,
    };
  };

  async function createConfirmedBooking(
    event: Event,
    ticketsCount = 5
  ): Promise<void> {
    const userId = randomUUID();
    userIds.push(userId);

    await testPool.query(
      `INSERT INTO users (
        id,
        name,
        email,
        password_hash,
        role
      )
      VALUES ($1, $2, $3, $4, $5)`,
      [
        userId,
        'Integration Test User',
        `test-${userId}@example.com`,
        'integration-test-password-hash',
        'USER',
      ]
    );

    const bookingCode = `BKG-${randomUUID().replace(/-/g, '').toUpperCase()}`;

    await testPool.query(
      `INSERT INTO bookings (
        user_id,
        event_id,
        tickets_count,
        unit_price,
        total_price,
        status,
        event_code_snapshot,
        event_name_snapshot,
        event_venue_snapshot,
        event_date_snapshot,
        booking_code
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        userId,
        event.id,
        ticketsCount,
        event.ticketPrice,
        ticketsCount * event.ticketPrice,
        'confirmed',
        event.eventCode,
        event.name,
        event.venue,
        event.eventDate,
        bookingCode,
      ]
    );

    // Keep event inventory consistent with the inserted booking.
    await testPool.query(
      `UPDATE events
       SET available_seats = available_seats - $1
       WHERE id = $2`,
      [ticketsCount, event.id]
    );
  }

  async function cleanTestEvents(): Promise<void> {
    if (eventCodes.length === 0) {
      return;
    }

    await testPool.query(
      `DELETE FROM bookings
       WHERE event_id IN (
         SELECT id
         FROM events
         WHERE event_code = ANY($1::text[])
       )`,
      [eventCodes]
    );

    if (userIds.length > 0) {
      await testPool.query(
        `DELETE FROM users
         WHERE id = ANY($1::uuid[])`,
        [userIds]
      );
    }

    await testPool.query(
      'DELETE FROM events WHERE event_code = ANY($1::text[])',
      [eventCodes]
    );

    eventCodes.length = 0;
    userIds.length = 0;
  }

  beforeEach(async () => {
    await cleanTestEvents();
  });

  afterEach(async () => {
    await cleanTestEvents();
  });

  afterAll(async () => {
    await testPool.end();
  });

  describe('create', () => {
    it('creates an event and returns its generated UUID and timestamps', async () => {
      const input = createEventInput();

      const created = await repository.create(input);

      expect(created.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );

      expect(created.createdAt).toBeInstanceOf(Date);
      expect(created.updatedAt).toBeInstanceOf(Date);
      expect(created.eventCode).toBe(input.eventCode);
      expect(created.ticketPrice).toBe(500);
      expect(created.availableSeats).toBe(100);
      expect(created.deletedAt).toBeNull();
    });

    it('rejects duplicate event codes through the PostgreSQL unique constraint', async () => {
      const input = createEventInput();

      await repository.create(input);

      await expect(
        repository.create({
          ...input,
          name: 'Duplicate Integration Test Event',
        })
      ).rejects.toThrow(DuplicateEventCodeError);

      const result = await testPool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM events
         WHERE LOWER(TRIM(event_code)) = LOWER(TRIM($1))`,
        [input.eventCode]
      );

      expect(result.rows[0]?.count).toBe('1');
    });
  });

  describe('findById', () => {
    it('retrieves an existing event by ID', async () => {
      const created = await repository.create(createEventInput());

      const found = await repository.findById(created.id);

      expect(found).toEqual(created);
    });

    it('returns null when an event does not exist', async () => {
      const missingId = randomUUID();

      await expect(
        repository.findById(missingId)
      ).resolves.toBeNull();
    });
  });

  describe('findByCode', () => {
    it('retrieves an event case-insensitively by event code', async () => {
      const input = createEventInput();
      const created = await repository.create(input);

      const found = await repository.findByCode(
        `  ${input.eventCode.toLowerCase()}  `
      );

      expect(found).toEqual(created);
    });

    it('returns null when an event code does not exist', async () => {
      const missingCode = `MISSING-${randomUUID()}`;

      await expect(
        repository.findByCode(missingCode)
      ).resolves.toBeNull();
    });
  });

  describe('findAll', () => {
    it('lists active events in chronological order', async () => {
      const laterEvent = await repository.create(
        createEventInput({
          eventDate: new Date('2027-08-15T10:00:00.000Z'),
        })
      );

      const earlierEvent = await repository.create(
        createEventInput({
          eventDate: new Date('2027-04-15T10:00:00.000Z'),
        })
      );

      const events = await repository.findAll();

      const testEvents = events.filter((event) =>
        eventCodes.includes(event.eventCode)
      );

      expect(testEvents.map((event) => event.id)).toEqual([
        earlierEvent.id,
        laterEvent.id,
      ]);
    });

    it('excludes soft-deleted events from findAll', async () => {
      const created = await repository.create(createEventInput());

      await testPool.query(
        `UPDATE events
         SET deleted_at = NOW()
         WHERE id = $1`,
        [created.id]
      );

      const events = await repository.findAll();

      expect(events.some((event) => event.id === created.id)).toBe(false);
    });
  });

  describe('update', () => {
    it('updates event details and returns the updated event', async () => {
      const created = await repository.create(createEventInput());

      const updated = await repository.update(created.id, {
        name: 'Updated Integration Event',
        category: 'Music',
        ticketPrice: 750,
      });

      expect(updated.name).toBe('Updated Integration Event');
      expect(updated.category).toBe('Music');
      expect(updated.ticketPrice).toBe(750);
      expect(updated.totalSeats).toBe(100);
      expect(updated.availableSeats).toBe(100);
    });

    it('updates total seats and recalculates available seats', async () => {
      const created = await repository.create(createEventInput());

      await createConfirmedBooking(created, 5);

      const updated = await repository.update(created.id, {
        totalSeats: 150,
      });

      expect(updated.totalSeats).toBe(150);
      expect(updated.availableSeats).toBe(145);
    });

    it('allows ticket price changes when confirmed bookings exist', async () => {
      const created = await repository.create(createEventInput());

      await createConfirmedBooking(created, 5);

      const updated = await repository.update(created.id, {
        ticketPrice: 800,
      });

      expect(updated.ticketPrice).toBe(800);

      const bookingResult = await testPool.query(
        `SELECT unit_price, total_price
         FROM bookings
         WHERE event_id = $1
           AND status = 'confirmed'`,
        [created.id]
      );

      // Existing bookings retain their original price snapshot.
      expect(Number(bookingResult.rows[0]?.unit_price)).toBe(500);
      expect(Number(bookingResult.rows[0]?.total_price)).toBe(2500);
    });

    it.each([
      ['event code', { eventCode: 'UPDATED-EVENT-CODE' }],
      ['venue', { venue: 'New Test Venue' }],
      [
        'event date',
        { eventDate: new Date('2027-07-15T10:00:00.000Z') },
      ],
    ])(
      'rejects changing the %s when confirmed bookings exist',
      async (_field, input) => {
        const created = await repository.create(createEventInput());

        await createConfirmedBooking(created, 5);

        await expect(
          repository.update(created.id, input)
        ).rejects.toThrow(ConflictError);
      }
    );

    it('rejects reducing total seats below confirmed tickets', async () => {
      const created = await repository.create(createEventInput());

      await createConfirmedBooking(created, 5);

      await expect(
        repository.update(created.id, {
          totalSeats: 4,
        })
      ).rejects.toThrow(ConflictError);
    });

    it('throws an error when updating a missing event', async () => {
      await expect(
        repository.update(randomUUID(), {
          name: 'Missing Event',
        })
      ).rejects.toThrow('Event not found');
    });
  });

  describe('softDelete', () => {
    it('soft-deletes an event without confirmed bookings', async () => {
      const created = await repository.create(createEventInput());

      await repository.softDelete(created.id);

      await expect(
        repository.findById(created.id)
      ).resolves.toBeNull();

      const result = await testPool.query(
        `SELECT deleted_at
         FROM events
         WHERE id = $1`,
        [created.id]
      );

      expect(result.rows[0]?.deleted_at).not.toBeNull();
    });

    it('rejects soft deletion when confirmed bookings exist', async () => {
      const created = await repository.create(createEventInput());

      await createConfirmedBooking(created, 5);

      await expect(
        repository.softDelete(created.id)
      ).rejects.toThrow(ConflictError);

      // The event must remain active after the rejected deletion.
      await expect(
        repository.findById(created.id)
      ).resolves.not.toBeNull();
    });

    it('throws an error when deleting a missing event', async () => {
      await expect(
        repository.softDelete(randomUUID())
      ).rejects.toThrow('Event not found');
    });
  });

  describe('soft-deleted event visibility', () => {
    it('excludes soft-deleted events from findById and findByCode', async () => {
      const input = createEventInput();
      const created = await repository.create(input);

      await testPool.query(
        `UPDATE events
         SET deleted_at = NOW()
         WHERE id = $1`,
        [created.id]
      );

      await expect(
        repository.findById(created.id)
      ).resolves.toBeNull();

      await expect(
        repository.findByCode(input.eventCode)
      ).resolves.toBeNull();

      const events = await repository.findAll();

      expect(events.some((event) => event.id === created.id)).toBe(false);
    });
  });
});
