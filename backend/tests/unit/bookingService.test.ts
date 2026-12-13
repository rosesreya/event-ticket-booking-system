import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors.js';
import type {
  Booking,
  BookingRepository,
  ReserveBookingParams,
} from '../../src/domain/bookings/booking.js';
import { BookingService } from '../../src/domain/bookings/bookingService.js';
import type { Event } from '../../src/domain/events/event.js';

function createFakeBookingEnvironment(initialEvents: Event[] = [], initialBookings: Booking[] = []) {
  const events = new Map<string, Event>(initialEvents.map((e) => [e.id, { ...e }]));
  const bookings = new Map<string, Booking>(initialBookings.map((b) => [b.id, { ...b }]));
  let seq = 1;

  const repository: BookingRepository = {
    async reserveSeatsAndCreate(params: ReserveBookingParams): Promise<Booking> {
      const event = events.get(params.eventId);
      if (!event || event.deletedAt !== null) {
        throw new NotFoundError('Event not found');
      }
      if (event.eventDate.getTime() <= params.now.getTime()) {
        throw new ValidationError('Cannot book tickets for a past or started event');
      }
      if (event.availableSeats < params.seatsBooked) {
        throw new ConflictError('Not enough available seats');
      }

      event.availableSeats -= params.seatsBooked;

      const booking: Booking = {
        id: `bkg-${seq++}`,
        bookingCode: params.bookingCode,
        userId: params.userId,
        eventId: params.eventId,
        seatsBooked: params.seatsBooked,
        totalAmount: Number((event.ticketPrice * params.seatsBooked).toFixed(2)),
        status: 'CONFIRMED',
        createdAt: params.now,
        updatedAt: params.now,
      };
      bookings.set(booking.id, { ...booking });
      return booking;
    },

    async findById(id: string): Promise<Booking | null> {
      const found = bookings.get(id);
      return found ? { ...found } : null;
    },

    async findByUserId(userId: string): Promise<Booking[]> {
      return Array.from(bookings.values())
        .filter((b) => b.userId === userId)
        .map((b) => ({ ...b }));
    },

    async cancelAndRestoreSeats(bookingId: string, now: Date): Promise<Booking> {
      const booking = bookings.get(bookingId);
      if (!booking) {
        throw new NotFoundError('Booking not found');
      }
      if (booking.status === 'CANCELLED') {
        throw new ConflictError('Booking is already cancelled');
      }

      const event = events.get(booking.eventId);
      if (!event || event.deletedAt !== null) {
        throw new NotFoundError('Event not found');
      }
      if (event.eventDate.getTime() <= now.getTime()) {
        throw new ValidationError('Cannot cancel booking after event has started');
      }

      event.availableSeats += booking.seatsBooked;
      booking.status = 'CANCELLED';
      booking.updatedAt = now;
      return { ...booking };
    },
  };

  return { repository, events, bookings };
}

describe('BookingService (TDD RED)', () => {
  const referenceNow = new Date('2026-12-13T16:00:00.000Z');

  const futureEvent: Event = {
    id: 'evt-1',
    eventCode: 'VIT-RIVIERA-27',
    name: 'Riviera Pro Show',
    description: null,
    category: 'Music',
    venue: 'Outdoor Stadium',
    eventDate: new Date('2027-02-20T18:00:00.000Z'),
    ticketPrice: 450,
    posterUrl: null,
    totalSeats: 100,
    availableSeats: 10,
    deletedAt: null,
    createdAt: new Date('2026-12-10T10:00:00.000Z'),
    updatedAt: new Date('2026-12-10T10:00:00.000Z'),
  };

  it('creates a confirmed booking, calculates totalAmount, and decrements availableSeats', async () => {
    const { repository, events } = createFakeBookingEnvironment([futureEvent]);
    const service = new BookingService(
      repository,
      () => referenceNow,
      () => 'BKG-20261213-ABCD'
    );

    const booking = await service.createBooking('usr-1', {
      eventId: 'evt-1',
      seatsBooked: 3,
    });

    expect(booking).toEqual({
      id: 'bkg-1',
      bookingCode: 'BKG-20261213-ABCD',
      userId: 'usr-1',
      eventId: 'evt-1',
      seatsBooked: 3,
      totalAmount: 1350,
      status: 'CONFIRMED',
      createdAt: referenceNow,
      updatedAt: referenceNow,
    });
    expect(events.get('evt-1')?.availableSeats).toBe(7);
  });

  it.each([0, -2, 1.5, Number.NaN])(
    'rejects invalid seatsBooked %p with ValidationError before hitting repository',
    async (badSeats) => {
      const { repository } = createFakeBookingEnvironment([futureEvent]);
      const service = new BookingService(repository, () => referenceNow);

      await expect(
        service.createBooking('usr-1', { eventId: 'evt-1', seatsBooked: badSeats })
      ).rejects.toThrow(ValidationError);
    }
  );

  it('rejects empty eventId with ValidationError', async () => {
    const { repository } = createFakeBookingEnvironment([futureEvent]);
    const service = new BookingService(repository, () => referenceNow);

    await expect(
      service.createBooking('usr-1', { eventId: '   ', seatsBooked: 1 })
    ).rejects.toThrow(ValidationError);
  });

  it('rejects booking when requested seats exceed availableSeats', async () => {
    const { repository } = createFakeBookingEnvironment([futureEvent]);
    const service = new BookingService(repository, () => referenceNow);

    await expect(
      service.createBooking('usr-1', { eventId: 'evt-1', seatsBooked: 11 })
    ).rejects.toThrow(ConflictError);
  });

  it('lists bookings for a user and enforces ownership on getBookingById', async () => {
    const { repository } = createFakeBookingEnvironment([futureEvent]);
    const service = new BookingService(repository, () => referenceNow);

    const created = await service.createBooking('usr-1', { eventId: 'evt-1', seatsBooked: 2 });

    const userBookings = await service.listUserBookings('usr-1');
    expect(userBookings).toHaveLength(1);
    expect(userBookings[0]?.id).toBe(created.id);

    await expect(service.getBookingById('usr-1', created.id)).resolves.toEqual(created);
    await expect(service.getBookingById('usr-2', created.id)).rejects.toThrow(ForbiddenError);
    await expect(service.getBookingById('usr-1', 'missing-id')).rejects.toThrow(NotFoundError);
  });

  it('cancels a user booking and restores availableSeats while forbidding cross-user cancellation', async () => {
    const { repository, events } = createFakeBookingEnvironment([futureEvent]);
    const service = new BookingService(repository, () => referenceNow);

    const created = await service.createBooking('usr-1', { eventId: 'evt-1', seatsBooked: 4 });
    expect(events.get('evt-1')?.availableSeats).toBe(6);

    await expect(service.cancelBooking('usr-2', created.id)).rejects.toThrow(ForbiddenError);

    const cancelled = await service.cancelBooking('usr-1', created.id);
    expect(cancelled.status).toBe('CANCELLED');
    expect(events.get('evt-1')?.availableSeats).toBe(10);
  });
});