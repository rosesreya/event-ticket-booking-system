
import {
  ConflictError,
  DuplicateEventCodeError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors.js';

import type {
  Event,
  EventRepository,
  UpdateEventInput,
} from '../../src/domain/events/event.js';

import { EventService } from '../../src/domain/events/eventService.js';

function createFakeEventRepository(initialEvents: Event[] = []) {
  const events: Event[] = initialEvents.map((event) => ({ ...event }));

  const createdRecords: Array<
    Omit<Event, 'id' | 'createdAt' | 'updatedAt'>
  > = [];

  const updatedRecords: Array<{
    id: string;
    input: UpdateEventInput;
  }> = [];

  const deletedIds: string[] = [];

  let seq = 1;

  const repository: EventRepository = {
    async findById(id: string) {
      const found = events.find(
        (event) => event.id === id && event.deletedAt === null
      );

      return found ? { ...found } : null;
    },

    async findByCode(eventCode: string) {
      const normalized = eventCode.trim().toUpperCase();

      const found = events.find(
        (event) =>
          event.eventCode.trim().toUpperCase() === normalized &&
          event.deletedAt === null
      );

      return found ? { ...found } : null;
    },

    async findAll() {
      return events.map((event) => ({ ...event }));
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

    async update(id, input) {
      const index = events.findIndex(
        (event) => event.id === id && event.deletedAt === null
      );

      if (index === -1) {
        throw new NotFoundError('Event not found');
      }

      const current = events[index]!;

      const updated: Event = {
        ...current,
        ...input,
        eventDate:
          input.eventDate !== undefined
            ? new Date(input.eventDate)
            : current.eventDate,
        updatedAt: new Date('2026-12-13T15:00:00.000Z'),
      };

      events[index] = updated;

      updatedRecords.push({
        id,
        input: { ...input },
      });

      return { ...updated };
    },

    async softDelete(id) {
      const index = events.findIndex(
        (event) => event.id === id && event.deletedAt === null
      );

      if (index === -1) {
        throw new NotFoundError('Event not found');
      }

      events[index] = {
        ...events[index]!,
        deletedAt: new Date('2026-12-13T15:00:00.000Z'),
      };

      deletedIds.push(id);
    },
  };

  return {
    repository,
    events,
    createdRecords,
    updatedRecords,
    deletedIds,
  };
}

describe('EventService', () => {
  const referenceNow = new Date('2026-12-13T14:30:00.000Z');

  const createSampleEvent = (overrides: Partial<Event> = {}): Event => ({
    id: 'evt-active',
    eventCode: 'EVT-ACTIVE',
    name: 'Active Event',
    description: null,
    category: 'Workshop',
    venue: 'Lab 1',
    eventDate: new Date('2027-01-15T10:00:00.000Z'),
    ticketPrice: 500,
    posterUrl: null,
    totalSeats: 40,
    availableSeats: 40,
    deletedAt: null,
    createdAt: new Date('2026-12-10T10:00:00.000Z'),
    updatedAt: new Date('2026-12-10T10:00:00.000Z'),
    ...overrides,
  });

  describe('createEvent', () => {
    it('creates and persists a valid event with normalized fields and availableSeats equal to totalSeats', async () => {
      const { repository, createdRecords } =
        createFakeEventRepository();

      const service = new EventService(
        repository,
        () => referenceNow
      );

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
      const existing = createSampleEvent({
        eventCode: 'VIT-RIVIERA-27',
      });

      const { repository, createdRecords } =
        createFakeEventRepository([existing]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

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
      const { repository, createdRecords } =
        createFakeEventRepository();

      const service = new EventService(
        repository,
        () => referenceNow
      );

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
  });

  describe('listEvents and getEventById', () => {
    it('lists non-deleted events and retrieves an active event by id', async () => {
      const activeEvent = createSampleEvent();

      const deletedEvent = createSampleEvent({
        id: 'evt-deleted',
        eventCode: 'EVT-DELETED',
        deletedAt: new Date('2026-12-12T10:00:00.000Z'),
      });

      const { repository } = createFakeEventRepository([
        activeEvent,
        deletedEvent,
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      const list = await service.listEvents();

      expect(list).toHaveLength(1);
      expect(list[0]?.id).toBe('evt-active');

      await expect(
        service.getEventById('evt-active')
      ).resolves.toEqual(activeEvent);

      await expect(
        service.getEventById('evt-deleted')
      ).rejects.toThrow(NotFoundError);

      await expect(
        service.getEventById('evt-missing')
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('updateEvent', () => {
    it('updates editable event fields', async () => {
      const existing = createSampleEvent();

      const {
        repository,
        updatedRecords,
      } = createFakeEventRepository([existing]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      const updated = await service.updateEvent('evt-active', {
        name: 'Updated Event Name',
        category: 'Technology',
        ticketPrice: 750,
      });

      expect(updated.name).toBe('Updated Event Name');
      expect(updated.category).toBe('Technology');
      expect(updated.ticketPrice).toBe(750);

      expect(updatedRecords).toHaveLength(1);

      expect(updatedRecords[0]).toEqual({
        id: 'evt-active',
        input: {
          name: 'Updated Event Name',
          category: 'Technology',
          ticketPrice: 750,
        },
      });
    });

    it('trims text fields and normalizes eventCode', async () => {
      const existing = createSampleEvent();

      const { repository } = createFakeEventRepository([existing]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      const updated = await service.updateEvent('evt-active', {
        eventCode: '  vit-tech-2027 ',
        name: '  New Event Name  ',
        category: '  Technology  ',
        venue: '  Main Auditorium  ',
      });

      expect(updated.eventCode).toBe('VIT-TECH-2027');
      expect(updated.name).toBe('New Event Name');
      expect(updated.category).toBe('Technology');
      expect(updated.venue).toBe('Main Auditorium');
    });

    it('allows ticket price to be updated to zero', async () => {
      const existing = createSampleEvent();

      const { repository } = createFakeEventRepository([existing]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      const updated = await service.updateEvent('evt-active', {
        ticketPrice: 0,
      });

      expect(updated.ticketPrice).toBe(0);
    });

    it('allows description and posterUrl to be set to null', async () => {
      const existing = createSampleEvent({
        description: 'Old description',
        posterUrl: 'https://cdn.example.com/old.jpg',
      });

      const { repository } = createFakeEventRepository([existing]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      const updated = await service.updateEvent('evt-active', {
        description: null,
        posterUrl: null,
      });

      expect(updated.description).toBeNull();
      expect(updated.posterUrl).toBeNull();
    });

    it('rejects an update with no fields', async () => {
      const { repository, updatedRecords } =
        createFakeEventRepository([createSampleEvent()]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {})
      ).rejects.toThrow(ValidationError);

      expect(updatedRecords).toHaveLength(0);
    });

    it('rejects an empty event id', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('  ', { name: 'Updated Name' })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a blank event name', async () => {
      const { repository, updatedRecords } =
        createFakeEventRepository([createSampleEvent()]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', { name: '   ' })
      ).rejects.toThrow(ValidationError);

      expect(updatedRecords).toHaveLength(0);
    });

    it('rejects a blank event code', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', { eventCode: '   ' })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a blank category', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', { category: '   ' })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a blank venue', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', { venue: '   ' })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a past event date', async () => {
      const { repository, updatedRecords } =
        createFakeEventRepository([createSampleEvent()]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          eventDate: '2026-12-01T10:00:00.000Z',
        })
      ).rejects.toThrow(ValidationError);

      expect(updatedRecords).toHaveLength(0);
    });

    it('rejects an invalid event date', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          eventDate: 'not-a-date',
        })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a negative ticket price', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          ticketPrice: -100,
        })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a non-numeric ticket price', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          ticketPrice: Number.NaN,
        })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a negative total seat count', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          totalSeats: -1,
        })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects a fractional total seat count', async () => {
      const { repository } = createFakeEventRepository([
        createSampleEvent(),
      ]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          totalSeats: 10.5,
        })
      ).rejects.toThrow(ValidationError);
    });

    it('rejects attempts to update system-managed fields', async () => {
      const { repository, updatedRecords } =
        createFakeEventRepository([createSampleEvent()]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          availableSeats: 10,
        } as unknown as UpdateEventInput)
      ).rejects.toThrow(ValidationError);

      expect(updatedRecords).toHaveLength(0);
    });

    it('rejects an update when the event does not exist', async () => {
      const { repository } = createFakeEventRepository();

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-missing', {
          name: 'Updated Event',
        })
      ).rejects.toThrow(NotFoundError);
    });

    it('propagates repository conflicts', async () => {
      const existing = createSampleEvent();

      const { repository } = createFakeEventRepository([existing]);

      jest
        .spyOn(repository, 'update')
        .mockRejectedValue(
          new ConflictError('Event has confirmed bookings')
        );

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          venue: 'New Venue',
        })
      ).rejects.toThrow(ConflictError);
    });

    it('propagates duplicate event code errors', async () => {
      const existing = createSampleEvent();

      const { repository } = createFakeEventRepository([existing]);

      jest
        .spyOn(repository, 'update')
        .mockRejectedValue(new DuplicateEventCodeError());

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.updateEvent('evt-active', {
          eventCode: 'EVT-ANOTHER',
        })
      ).rejects.toThrow(DuplicateEventCodeError);
    });
  });

  describe('deleteEvent', () => {
    it('soft-deletes an existing event', async () => {
      const existing = createSampleEvent();

      const { repository, events, deletedIds } =
        createFakeEventRepository([existing]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.deleteEvent('evt-active')
      ).resolves.toBeUndefined();

      expect(deletedIds).toEqual(['evt-active']);
      expect(events[0]?.deletedAt).toEqual(
        new Date('2026-12-13T15:00:00.000Z')
      );
    });

    it('rejects an empty event id', async () => {
      const { repository, deletedIds } =
        createFakeEventRepository([createSampleEvent()]);

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.deleteEvent('  ')
      ).rejects.toThrow(ValidationError);

      expect(deletedIds).toHaveLength(0);
    });

    it('rejects deletion when the event does not exist', async () => {
      const { repository, deletedIds } =
        createFakeEventRepository();

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.deleteEvent('evt-missing')
      ).rejects.toThrow(NotFoundError);

      expect(deletedIds).toHaveLength(0);
    });

    it('propagates repository conflicts when confirmed bookings exist', async () => {
      const existing = createSampleEvent();

      const { repository, deletedIds } =
        createFakeEventRepository([existing]);

      jest
        .spyOn(repository, 'softDelete')
        .mockRejectedValue(
          new ConflictError(
            'An event with confirmed bookings cannot be deleted'
          )
        );

      const service = new EventService(
        repository,
        () => referenceNow
      );

      await expect(
        service.deleteEvent('evt-active')
      ).rejects.toThrow(ConflictError);

      expect(deletedIds).toHaveLength(0);
    });
  });
});
