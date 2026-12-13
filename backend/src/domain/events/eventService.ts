
import {
  DuplicateEventCodeError,
  NotFoundError,
  ValidationError,
} from '../errors.js';

import type {
  CreateEventInput,
  Event,
  EventRepository,
  EventSearchFilter,
  UpdateEventInput,
} from './event.js';

import { createEventRecord } from './createEventRecord.js';

/**
 * Validates and normalizes event search filters.
 *
 * Defaults:
 * - includePast: false
 * - onlyAvailable: false
 */
function normalizeFilter(
  filter?: EventSearchFilter
): EventSearchFilter {
  if (!filter) {
    return {
      includePast: false,
      onlyAvailable: false,
    };
  }

  if (
    filter.category !== undefined &&
    typeof filter.category !== 'string'
  ) {
    throw new ValidationError('Category must be a string');
  }

  if (
    filter.search !== undefined &&
    typeof filter.search !== 'string'
  ) {
    throw new ValidationError('Search must be a string');
  }

  if (
    filter.fromDate !== undefined &&
    (
      !(filter.fromDate instanceof Date) ||
      Number.isNaN(filter.fromDate.getTime())
    )
  ) {
    throw new ValidationError('Invalid fromDate');
  }

  if (
    filter.toDate !== undefined &&
    (
      !(filter.toDate instanceof Date) ||
      Number.isNaN(filter.toDate.getTime())
    )
  ) {
    throw new ValidationError('Invalid toDate');
  }

  if (
    filter.fromDate &&
    filter.toDate &&
    filter.fromDate.getTime() > filter.toDate.getTime()
  ) {
    throw new ValidationError(
      'fromDate cannot be after toDate'
    );
  }

  if (
    filter.minPrice !== undefined &&
    (
      !Number.isFinite(filter.minPrice) ||
      filter.minPrice < 0
    )
  ) {
    throw new ValidationError(
      'minPrice must be a non-negative number'
    );
  }

  if (
    filter.maxPrice !== undefined &&
    (
      !Number.isFinite(filter.maxPrice) ||
      filter.maxPrice < 0
    )
  ) {
    throw new ValidationError(
      'maxPrice must be a non-negative number'
    );
  }

  if (
    filter.minPrice !== undefined &&
    filter.maxPrice !== undefined &&
    filter.minPrice > filter.maxPrice
  ) {
    throw new ValidationError(
      'minPrice cannot be greater than maxPrice'
    );
  }

  if (
    filter.onlyAvailable !== undefined &&
    typeof filter.onlyAvailable !== 'boolean'
  ) {
    throw new ValidationError(
      'onlyAvailable must be a boolean'
    );
  }

  if (
    filter.includePast !== undefined &&
    typeof filter.includePast !== 'boolean'
  ) {
    throw new ValidationError(
      'includePast must be a boolean'
    );
  }

  const category = filter.category?.trim();
  const search = filter.search?.trim();

  return {
    ...(category ? { category } : {}),
    ...(search ? { search } : {}),

    ...(filter.fromDate !== undefined
      ? { fromDate: filter.fromDate }
      : {}),

    ...(filter.toDate !== undefined
      ? { toDate: filter.toDate }
      : {}),

    ...(filter.minPrice !== undefined
      ? { minPrice: filter.minPrice }
      : {}),

    ...(filter.maxPrice !== undefined
      ? { maxPrice: filter.maxPrice }
      : {}),

    onlyAvailable: filter.onlyAvailable ?? false,
    includePast: filter.includePast ?? false,
  };
}

export class EventService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly nowProvider: () => Date = () => new Date()
  ) {}

  /**
   * Creates a new event.
   */
  async createEvent(input: CreateEventInput): Promise<Event> {
    const record = createEventRecord(
      input,
      this.nowProvider()
    );

    const existing = await this.eventRepository.findByCode(
      record.eventCode
    );

    if (existing && existing.deletedAt === null) {
      throw new DuplicateEventCodeError();
    }

    return this.eventRepository.create(record);
  }

  /**
   * Lists events using optional search filters.
   *
   * By default, only upcoming events are returned.
   * Past events are included when includePast is true.
   */
  async listEvents(
    filter?: EventSearchFilter
  ): Promise<Event[]> {
    const normalizedFilter = normalizeFilter(filter);

    const referenceTime = this.nowProvider();

    return this.eventRepository.findAll(
      normalizedFilter,
      referenceTime
    );
  }

  /**
   * Retrieves an event by ID.
   */
  async getEventById(id: string): Promise<Event> {
    const event = await this.eventRepository.findById(id);

    if (!event || event.deletedAt !== null) {
      throw new NotFoundError('Event not found');
    }

    return event;
  }

  /**
   * Updates an existing event.
   */
  async updateEvent(
    id: string,
    input: UpdateEventInput
  ): Promise<Event> {
    if (!id || !id.trim()) {
      throw new ValidationError('Event id is required');
    }

    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input)
    ) {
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
      throw new ValidationError(
        'At least one field must be provided'
      );
    }

    for (const field of suppliedFields) {
      if (!allowedFields.has(field)) {
        throw new ValidationError(
          `Field '${field}' cannot be updated`
        );
      }
    }

    const normalized: UpdateEventInput = {};

    // Validate and normalize event code.
    if (input.eventCode !== undefined) {
      if (
        typeof input.eventCode !== 'string' ||
        !input.eventCode.trim()
      ) {
        throw new ValidationError('Event code is required');
      }

      normalized.eventCode = input.eventCode
        .trim()
        .toUpperCase();
    }

    // Validate and normalize event name.
    if (input.name !== undefined) {
      if (
        typeof input.name !== 'string' ||
        !input.name.trim()
      ) {
        throw new ValidationError('Event name is required');
      }

      normalized.name = input.name.trim();
    }

    // Validate description.
    if (input.description !== undefined) {
      if (
        input.description !== null &&
        typeof input.description !== 'string'
      ) {
        throw new ValidationError(
          'Description must be a string or null'
        );
      }

      normalized.description =
        input.description === null
          ? null
          : input.description.trim();
    }

    // Validate and normalize category.
    if (input.category !== undefined) {
      if (
        typeof input.category !== 'string' ||
        !input.category.trim()
      ) {
        throw new ValidationError(
          'Event category is required'
        );
      }

      normalized.category = input.category.trim();
    }

    // Validate and normalize venue.
    if (input.venue !== undefined) {
      if (
        typeof input.venue !== 'string' ||
        !input.venue.trim()
      ) {
        throw new ValidationError('Event venue is required');
      }

      normalized.venue = input.venue.trim();
    }

    // Validate event date.
    if (input.eventDate !== undefined) {
      const eventDate = new Date(input.eventDate);

      if (Number.isNaN(eventDate.getTime())) {
        throw new ValidationError('Invalid event date');
      }

      if (eventDate <= this.nowProvider()) {
        throw new ValidationError(
          'Event date must be in the future'
        );
      }

      normalized.eventDate = eventDate;
    }

    // Validate ticket price.
    if (input.ticketPrice !== undefined) {
      if (
        typeof input.ticketPrice !== 'number' ||
        !Number.isFinite(input.ticketPrice) ||
        input.ticketPrice < 0
      ) {
        throw new ValidationError(
          'Ticket price must be a non-negative number'
        );
      }

      normalized.ticketPrice = input.ticketPrice;
    }

    // Validate total seats.
    if (input.totalSeats !== undefined) {
      if (
        !Number.isInteger(input.totalSeats) ||
        input.totalSeats < 0
      ) {
        throw new ValidationError(
          'Total seats must be a non-negative integer'
        );
      }

      normalized.totalSeats = input.totalSeats;
    }

    // Validate poster URL.
    if (input.posterUrl !== undefined) {
      if (
        input.posterUrl !== null &&
        typeof input.posterUrl !== 'string'
      ) {
        throw new ValidationError('Invalid poster URL');
      }

      normalized.posterUrl =
        input.posterUrl === null
          ? null
          : input.posterUrl.trim();
    }

    // Prevent assigning an event code already used by another event.
    if (normalized.eventCode !== undefined) {
      const existing = await this.eventRepository.findByCode(
        normalized.eventCode
      );

      if (
        existing &&
        existing.id !== id &&
        existing.deletedAt === null
      ) {
        throw new DuplicateEventCodeError();
      }
    }

    return this.eventRepository.update(
      id,
      normalized
    );
  }

  /**
   * Soft-deletes an event.
   */
  async deleteEvent(id: string): Promise<void> {
    if (!id || !id.trim()) {
      throw new ValidationError('Event id is required');
    }

    await this.eventRepository.softDelete(id);
  }
}
