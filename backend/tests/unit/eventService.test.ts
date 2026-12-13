import { DuplicateEventCodeError, NotFoundError, ValidationError } from '../../src/domain/errors.js';
import type { Event, EventRepository } from '../../src/domain/events/event.js';
import { EventService } from '../../src/domain/events/eventService.js';

function createFakeEventRepository(initialEvents: Event[] = []) {
  const events: Event[] = initialEvents.map((e) => ({ ...e }));
  const createdRecords: Array<Omit<Event, 'id' | 'createdAt' | 'updatedAt'>> = [];
  let seq = 1;

  const repository: EventRepository = {
    async findById(id: string) {
      const found = events.find((e) => e.id === id);
      return found ? { ...found } : null;
    },
    async findByCode(eventCode: string) {
      const normalized = eventCode.trim().toUpperCase();
      const found = events.find((e) => e.eventCode.trim().toUpperCase() === normalized);
      return found ? { ...found } : null;
    },
    async findAll() {
      return events.map((e) => ({ ...e }));
    },
    async create(data) {
      const now = new Date('2026-12-13T15:00:00.000Z');
      const created: Event = {
        ...data,
        id: `evt-${seq++}`,
        createdAt: now,
        updatedAt: now,
      };
      events.push({ ...created });
      createdRecords.push({ ...data });
      return created;
    },
  };

  return { repository, events, createdRecords };
}

describe('EventService (TDD RED)', () => {
  const referenceNow = new Date('2026-12-13T14:30:00.000Z');

  it('creates and persists a valid event with normalized fields and availableSeats = totalSeats', async () => {
    const { repository, createdRecords } = createFakeEventRepository();
    const service = new EventService(repository, () => referenceNow);

    const created = await service.createEvent({
      eventCode: '  vit-riviera-27  ',
      name: '  Riviera Pro Show  ',
      description: '  Main stage concert  ',
      category: '  Music  ',
      venue: '  Outdoor Stadium  ',
      eventDate: new Date('2027-02-20T18:00:00.000Z'),
      ticketPrice: 500,
      posterUrl: '  https://cdn.example.com/riviera.jpg  ',
      totalSeats: 300,
    });

    expect(createdRecords).toHaveLength(1);
    expect(createdRecords[0]).toEqual({
      eventCode: 'VIT-RIVIERA-27',
      name: 'Riviera Pro Show',
      description: 'Main stage concert',
      category: 'Music',
      venue: 'Outdoor Stadium',
      eventDate: new Date('2027-02-20T18:00:00.000Z'),
      ticketPrice: 500,
      posterUrl: 'https://cdn.example.com/riviera.jpg',
      totalSeats: 300,
      availableSeats: 300,
      deletedAt: null,
    });
    expect(created.id).toBe('evt-1');
  });

  it('throws DuplicateEventCodeError when normalized eventCode already exists', async () => {
    const existing: Event = {
      id: 'evt-existing',
      eventCode: 'VIT-RIVIERA-27',
      name: 'Existing Show',
      description: null,
      category: 'Music',
      venue: 'Outdoor Stadium',
      eventDate: new Date('2027-02-20T18:00:00.000Z'),
      ticketPrice: 500,
      posterUrl: null,
      totalSeats: 300,
      availableSeats: 300,
      deletedAt: null,
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
      updatedAt: new Date('2026-12-10T10:00:00.000Z'),
    };
    const { repository, createdRecords } = createFakeEventRepository([existing]);
    const service = new EventService(repository, () => referenceNow);

    await expect(
      service.createEvent({
        eventCode: '  vit-riviera-27 ',
        name: 'Duplicate Event',
        category: 'Music',
        venue: 'Outdoor Stadium',
        eventDate: new Date('2027-03-01T18:00:00.000Z'),
        ticketPrice: 400,
        totalSeats: 150,
      })
    ).rejects.toThrow(DuplicateEventCodeError);

    expect(createdRecords).toHaveLength(0);
  });

  it('propagates ValidationError when event input violates domain invariants', async () => {
    const { repository, createdRecords } = createFakeEventRepository();
    const service = new EventService(repository, () => referenceNow);

    await expect(
      service.createEvent({
        eventCode: 'EVT-PAST',
        name: 'Past Event',
        category: 'Tech',
        venue: 'Auditorium',
        eventDate: new Date('2026-12-01T10:00:00.000Z'),
        ticketPrice: 100,
        totalSeats: 50,
      })
    ).rejects.toThrow(ValidationError);

    expect(createdRecords).toHaveLength(0);
  });

  it('lists non-deleted events and retrieves an active event by id', async () => {
    const activeEvent: Event = {
      id: 'evt-active',
      eventCode: 'EVT-ACTIVE',
      name: 'Active Event',
      description: null,
      category: 'Workshop',
      venue: 'Lab 1',
      eventDate: new Date('2027-01-15T10:00:00.000Z'),
      ticketPrice: 0,
      posterUrl: null,
      totalSeats: 40,
      availableSeats: 40,
      deletedAt: null,
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
      updatedAt: new Date('2026-12-10T10:00:00.000Z'),
    };
    const deletedEvent: Event = {
      ...activeEvent,
      id: 'evt-deleted',
      eventCode: 'EVT-DELETED',
      deletedAt: new Date('2026-12-12T10:00:00.000Z'),
    };
    const { repository } = createFakeEventRepository([activeEvent, deletedEvent]);
    const service = new EventService(repository, () => referenceNow);

    const list = await service.listEvents();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe('evt-active');

    await expect(service.getEventById('evt-active')).resolves.toEqual(activeEvent);
    await expect(service.getEventById('evt-deleted')).rejects.toThrow(NotFoundError);
    await expect(service.getEventById('evt-missing')).rejects.toThrow(NotFoundError);
  });
});