import {
  DuplicateEventCodeError,
  NotFoundError,
  ValidationError,
} from '../errors.js';

import type {
  CreateEventInput,
  Event,
  EventRepository,
  UpdateEventInput,
} from './event.js';

import { createEventRecord } from './createEventRecord.js';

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

  async updateEvent(
    id: string,
    input: UpdateEventInput
  ): Promise<Event> {
    if (!id || !id.trim()) {
      throw new ValidationError('Event id is required');
    }

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new ValidationError('Invalid event update data');
    }

    const allowedFields = new Set([
      'eventCode',
      'name',
      'description',
      'category',
      'venue',
      'eventDate',
      'ticketPrice',
      'posterUrl',
      'totalSeats',
    ]);

    const suppliedFields = Object.keys(input);

    if (suppliedFields.length === 0) {
      throw new ValidationError('At least one field must be provided');
    }

    for (const field of suppliedFields) {
      if (!allowedFields.has(field)) {
        throw new ValidationError(`Field '${field}' cannot be updated`);
      }
    }

    const normalized: UpdateEventInput = {};

    if (input.eventCode !== undefined) {
      if (typeof input.eventCode !== 'string' || !input.eventCode.trim()) {
        throw new ValidationError('Event code is required');
      }

      normalized.eventCode = input.eventCode.trim().toUpperCase();
    }

    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || !input.name.trim()) {
        throw new ValidationError('Event name is required');
      }

      normalized.name = input.name.trim();
    }

    if (input.description !== undefined) {
      normalized.description =
        input.description === null ? null : input.description.trim();
    }

    if (input.category !== undefined) {
      if (typeof input.category !== 'string' || !input.category.trim()) {
        throw new ValidationError('Event category is required');
      }

      normalized.category = input.category.trim();
    }

    if (input.venue !== undefined) {
      if (typeof input.venue !== 'string' || !input.venue.trim()) {
        throw new ValidationError('Event venue is required');
      }

      normalized.venue = input.venue.trim();
    }

    if (input.eventDate !== undefined) {
      const eventDate = new Date(input.eventDate);

      if (Number.isNaN(eventDate.getTime())) {
        throw new ValidationError('Invalid event date');
      }

      if (eventDate <= this.nowProvider()) {
        throw new ValidationError('Event date must be in the future');
      }

      normalized.eventDate = eventDate;
    }

    if (input.ticketPrice !== undefined) {
      if (
        typeof input.ticketPrice !== 'number' ||
        !Number.isFinite(input.ticketPrice) ||
        input.ticketPrice < 0
      ) {
        throw new ValidationError('Ticket price must be a non-negative number');
      }

      normalized.ticketPrice = input.ticketPrice;
    }

    if (input.totalSeats !== undefined) {
      if (
        !Number.isInteger(input.totalSeats) ||
        input.totalSeats < 0
      ) {
        throw new ValidationError('Total seats must be a non-negative integer');
      }

      normalized.totalSeats = input.totalSeats;
    }

    if (input.posterUrl !== undefined) {
      if (input.posterUrl !== null && typeof input.posterUrl !== 'string') {
        throw new ValidationError('Invalid poster URL');
      }

      normalized.posterUrl =
        input.posterUrl === null ? null : input.posterUrl.trim();
    }

    return this.eventRepository.update(id, normalized);
  }

  async deleteEvent(id: string): Promise<void> {
    if (!id || !id.trim()) {
      throw new ValidationError('Event id is required');
    }

    await this.eventRepository.softDelete(id);
  }
}