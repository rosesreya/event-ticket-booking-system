import { DuplicateEventCodeError, NotFoundError } from '../errors.js';
import { createEventRecord } from './createEventRecord.js';
import type { CreateEventInput, Event, EventRepository } from './event.js';

export class EventService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly nowProvider: () => Date = () => new Date()
  ) {}

  async createEvent(input: CreateEventInput): Promise<Event> {
    const record = createEventRecord(input, this.nowProvider());

    const existing = await this.eventRepository.findByCode(record.eventCode);
    if (existing && existing.deletedAt === null) {
      throw new DuplicateEventCodeError();
    }

    return this.eventRepository.create(record);
  }

  async listEvents(): Promise<Event[]> {
    const events = await this.eventRepository.findAll();
    return events.filter((event) => event.deletedAt === null);
  }

  async getEventById(id: string): Promise<Event> {
    const event = await this.eventRepository.findById(id);
    if (!event || event.deletedAt !== null) {
      throw new NotFoundError('Event not found');
    }
    return event;
  }
}