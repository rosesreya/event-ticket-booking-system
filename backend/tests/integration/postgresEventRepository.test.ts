
import { randomUUID } from 'node:crypto';
import { DuplicateEventCodeError } from '../../src/domain/errors.js';
import type { Event } from '../../src/domain/events/event.js';
import { PostgresEventRepository } from '../../src/infrastructure/persistence/postgresEventRepository.js';
import { testPool } from '../../src/db/testPool.js';

describe('PostgresEventRepository Integration (PostgreSQL)', () => {
  const repository = new PostgresEventRepository(testPool);

  const eventCodes: string[] = [];

  const createEventInput = (overrides: Partial<Omit<Event, 'id' | 'createdAt' | 'updatedAt'>> = {}) => {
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

  async function cleanTestEvents(): Promise<void> {
    await testPool.query(
      'DELETE FROM events WHERE event_code = ANY($1::text[])',
      [eventCodes],
    );
    eventCodes.length = 0;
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

  it('creates an event and returns its generated UUID and timestamps', async () => {
    const input = createEventInput();

    const created = await repository.create(input);

    expect(created.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);
    expect(created.eventCode).toBe(input.eventCode);
    expect(created.ticketPrice).toBe(500);
    expect(created.availableSeats).toBe(100);
    expect(created.deletedAt).toBeNull();
  });

  it('retrieves an existing event by ID', async () => {
    const created = await repository.create(createEventInput());

    const found = await repository.findById(created.id);

    expect(found).toEqual(created);
  });

  it('retrieves an event case-insensitively by event code', async () => {
    const input = createEventInput();
    const created = await repository.create(input);

    const found = await repository.findByCode(
      `  ${input.eventCode.toLowerCase()}  `,
    );

    expect(found).toEqual(created);
  });

  it('returns null when an event does not exist', async () => {
    const missingId = randomUUID();
    const missingCode = `MISSING-${randomUUID()}`;

    await expect(repository.findById(missingId)).resolves.toBeNull();
    await expect(repository.findByCode(missingCode)).resolves.toBeNull();
  });

  it('lists active events in chronological order', async () => {
    const laterEvent = await repository.create(
      createEventInput({
        eventDate: new Date('2027-08-15T10:00:00.000Z'),
      }),
    );

    const earlierEvent = await repository.create(
      createEventInput({
        eventDate: new Date('2027-04-15T10:00:00.000Z'),
      }),
    );

    const events = await repository.findAll();

    const testEvents = events.filter((event) =>
      eventCodes.includes(event.eventCode),
    );

    expect(testEvents.map((event) => event.id)).toEqual([
      earlierEvent.id,
      laterEvent.id,
    ]);
  });

  it('excludes soft-deleted events from findById, findByCode and findAll', async () => {
    const input = createEventInput();
    const created = await repository.create(input);

    await testPool.query(
      `UPDATE events
       SET deleted_at = NOW()
       WHERE id = $1`,
      [created.id],
    );

    await expect(repository.findById(created.id)).resolves.toBeNull();
    await expect(repository.findByCode(input.eventCode)).resolves.toBeNull();

    const events = await repository.findAll();

    expect(events.some((event) => event.id === created.id)).toBe(false);
  });

  it('rejects duplicate event codes through the PostgreSQL unique constraint', async () => {
    const input = createEventInput();

    await repository.create(input);

    await expect(
      repository.create({
        ...input,
        name: 'Duplicate Integration Test Event',
      }),
    ).rejects.toThrow(DuplicateEventCodeError);

    const result = await testPool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM events
       WHERE LOWER(TRIM(event_code)) = LOWER(TRIM($1))`,
      [input.eventCode],
    );

    expect(result.rows[0]?.count).toBe('1');
  });
});
