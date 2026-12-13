
import {
  ForbiddenError,
  NotFoundError,
} from '../errors.js';

import type {
  Booking,
  BookingRepository,
  CreateBookingInput,
} from './booking.js';

import {
  generateBookingCode,
  validateEventId,
  validateSeatsBooked,
} from './bookingRules.js';

export class BookingService {
  constructor(
    private readonly bookingRepository: BookingRepository,
    private readonly nowProvider: () => Date = () => new Date(),
    private readonly codeGenerator: (now: Date) => string = generateBookingCode
  ) {}

  async createBooking(
    userId: string,
    input: CreateBookingInput
  ): Promise<Booking> {
    const eventId = validateEventId(input.eventId);
    const seatsBooked = validateSeatsBooked(input.seatsBooked);

    const now = this.nowProvider();
    const bookingCode = this.codeGenerator(now);

    return this.bookingRepository.reserveSeatsAndCreate({
      bookingCode,
      userId,
      eventId,
      seatsBooked,
      now,
    });
  }

  async listUserBookings(userId: string): Promise<Booking[]> {
    return this.bookingRepository.findByUserId(userId);
  }

  async getBookingById(
    userId: string,
    bookingId: string
  ): Promise<Booking> {
    const booking = await this.bookingRepository.findById(bookingId);

    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenError(
        'You do not have access to this booking'
      );
    }

    return booking;
  }

  async cancelBooking(
    userId: string,
    bookingId: string
  ): Promise<Booking> {
    // Verify ownership before requesting cancellation.
    await this.getBookingById(userId, bookingId);

    return this.bookingRepository.cancelAndRestoreSeats(
      bookingId,
      this.nowProvider()
    );
  }
}
