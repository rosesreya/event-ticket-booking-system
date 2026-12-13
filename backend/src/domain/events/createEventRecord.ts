
import { ValidationError } from '../errors.js';
import type { CreateEventInput, NewEvent } from './event.js';

function normalizeRequiredString(
  value: string,
  fieldName: string,
): string {
  const normalized = value.trim();

  if (!normalized) {
    throw new ValidationError(`${fieldName} is required`);
  }

  return normalized;
}

function normalizeEventCode(value: string): string {
  const normalized = normalizeRequiredString(value, 'Event code')
    .toUpperCase();

  if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(normalized)) {
    throw new ValidationError(
      'Event code can contain only letters, numbers, and hyphens',
    );
  }

  return normalized;
}

function normalizeOptionalString(
  value: string | null | undefined,
): string | null {
  if (value == null) {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function validatePosterUrl(value: string | null): void {
  if (value === null) {
    return;
  }

  if (value.startsWith('/uploads/')) {
    return;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== 'https:' || !url.hostname) {
      throw new Error('Invalid poster URL');
    }
  } catch {
    throw new ValidationError(
      'Poster URL must be a valid HTTPS URL or local upload path',
    );
  }
}

export function createEventRecord(
  input: CreateEventInput,
  referenceNow: Date = new Date(),
): NewEvent {
  const eventCode = normalizeEventCode(input.eventCode);
  const name = normalizeRequiredString(input.name, 'Event name');
  const category = normalizeRequiredString(input.category, 'Category');
  const venue = normalizeRequiredString(input.venue, 'Venue');

  if (
    !(referenceNow instanceof Date) ||
    !Number.isFinite(referenceNow.getTime())
  ) {
    throw new ValidationError('Reference time must be a valid date');
  }

  const eventDate = new Date(input.eventDate);

  if (!Number.isFinite(eventDate.getTime())) {
    throw new ValidationError('Event date must be valid');
  }

  if (eventDate.getTime() <= referenceNow.getTime()) {
    throw new ValidationError('Event date must be in the future');
  }

  if (
    !Number.isSafeInteger(input.totalSeats) ||
    input.totalSeats < 0
  ) {
    throw new ValidationError(
      'Total seats must be a non-negative integer',
    );
  }

  if (
    !Number.isFinite(input.ticketPrice) ||
    input.ticketPrice < 0
  ) {
    throw new ValidationError(
      'Ticket price must be a non-negative finite number',
    );
  }

  const description = normalizeOptionalString(input.description);
  const posterUrl = normalizeOptionalString(input.posterUrl);

  validatePosterUrl(posterUrl);

  return {
    eventCode,
    name,
    description,
    category,
    venue,
    eventDate,
    ticketPrice: input.ticketPrice,
    posterUrl,
    totalSeats: input.totalSeats,
    availableSeats: input.totalSeats,
    deletedAt: null,
  };
}
