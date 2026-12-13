
import { randomBytes } from 'node:crypto';
import { ValidationError } from '../errors.js';

export function validateSeatsBooked(seatsBooked: unknown): number {
  if (
    typeof seatsBooked !== 'number' ||
    !Number.isSafeInteger(seatsBooked) ||
    seatsBooked < 1
  ) {
    throw new ValidationError(
      'Seats booked must be a positive integer'
    );
  }

  return seatsBooked;
}

export function validateEventId(eventId: unknown): string {
  if (typeof eventId !== 'string' || !eventId.trim()) {
    throw new ValidationError('Event id is required');
  }

  return eventId.trim();
}

export function calculateTotalAmount(
  ticketPrice: number,
  seatsBooked: number
): number {
  if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
    throw new ValidationError('Invalid ticket price');
  }

  validateSeatsBooked(seatsBooked);

  return Number((ticketPrice * seatsBooked).toFixed(2));
}

export function generateBookingCode(now: Date = new Date()): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = randomBytes(3).toString('hex').toUpperCase();

  return `BKG-${datePart}-${randomPart}`;
}
