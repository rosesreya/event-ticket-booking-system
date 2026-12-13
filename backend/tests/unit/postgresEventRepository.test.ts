import { DuplicateEventCodeError } from '../../src/domain/errors.js';
import type { Event } from '../../src/domain/events/event.js';
import { PostgresEventRepository } from '../../src/infrastructure/persistence/postgresEventRepository.js';
import type { Queryable } from '../../src/infrastructure/persistence/postgresUserStore.js';

function createFakeDb(
  handler: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
): Queryable {
  return {
    query: jest.fn(handler),
  };
}

describe('PostgresEventRepository (TDD RED)', () => {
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

  it('finds an active event by id and maps columns to Event', async () => {
    const db = createFakeDb(async (_sql, params) => {
      expect(params).toEqual(['evt-uuid-1']);
      return { rows: [sampleRow] };
    });

    const repo = new PostgresEventRepository(db);
    await expect(repo.findById('evt-uuid-1')).resolves.toEqual(expectedEvent);
  });

  it('finds an active event case-insensitively by eventCode', async () => {
    const db = createFakeDb(async (_sql, params) => {
      expect(params).toEqual(['VIT-RIVIERA-27']);
      return { rows: [sampleRow] };
    });

    const repo = new PostgresEventRepository(db);
    await expect(repo.findByCode('  vit-riviera-27  ')).resolves.toEqual(expectedEvent);
  });

  it('returns null when findById or findByCode finds no matching row', async () => {
    const db = createFakeDb(async () => ({ rows: [] }));
    const repo = new PostgresEventRepository(db);

    await expect(repo.findById('missing-id')).resolves.toBeNull();
    await expect(repo.findByCode('MISSING-CODE')).resolves.toBeNull();
  });

  it('lists all non-deleted events via findAll', async () => {
    const db = createFakeDb(async () => ({ rows: [sampleRow] }));
    const repo = new PostgresEventRepository(db);

    await expect(repo.findAll()).resolves.toEqual([expectedEvent]);
  });

  it('creates an event and returns the mapped Event record', async () => {
    const db = createFakeDb(async (_sql, params) => {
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
    const pgConflict = Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
      constraint: 'uq_events_code_lower_trim',
    });
    const db = createFakeDb(async () => {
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