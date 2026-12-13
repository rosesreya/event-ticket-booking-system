
import { randomUUID } from 'node:crypto';

import { ConflictError } from '../../src/domain/errors.js';
import type { Booking } from '../../src/domain/bookings/booking.js';
import { generateBookingCode } from '../../src/domain/bookings/bookingRules.js';
import { PostgresBookingRepository } from '../../src/infrastructure/persistence/postgresBookingRepository.js';
import { testPool } from '../../src/db/testPool.js';

describe('PostgreSQL Booking Concurrency', () => {
  const repository = new PostgresBookingRepository(testPool);

  const createdUserIds: string[] = [];
  const createdEventIds: string[] = [];

  async function createUser(name: string): Promise<string> {
    const email = `test-${randomUUID()}@example.com`;

    const result = await testPool.query<{ id: string }>(
      `INSERT INTO users (
        name,
        email,
        password_hash,
        role
      )
      VALUES ($1, $2, $3, 'USER')
      RETURNING id`,
      [name, email, 'integration-test-hash'],
    );

    const userId = result.rows[0].id;
    createdUserIds.push(userId);

    return userId;
  }

  async function createEvent(totalSeats: number): Promise<string> {
    const eventCode = `TEST-${randomUUID()}`;

    const eventDate = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    );

    const result = await testPool.query<{ id: string }>(
      `INSERT INTO events (
        event_code,
        name,
        description,
        venue,
        category,
        event_date,
        ticket_price,
        total_seats,
        available_seats
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
      RETURNING id`,
      [
        eventCode,
        'Concurrency Test Event',
        'Event created for PostgreSQL integration testing',
        'Test Arena',
        'Music',
        eventDate,
        500,
        totalSeats,
      ],
    );

    const eventId = result.rows[0].id;
    createdEventIds.push(eventId);

    return eventId;
  }

  async function createBookingRequest(
    userId: string,
    eventId: string,
    seatsBooked: number,
  ) {
    const now = new Date();

    return {
      bookingCode: generateBookingCode(now),
      userId,
      eventId,
      seatsBooked,
      now,
    };
  }

  async function getAvailableSeats(eventId: string): Promise<number> {
    const result = await testPool.query<{ available_seats: number }>(
      `SELECT available_seats
       FROM events
       WHERE id = $1`,
      [eventId],
    );

    return Number(result.rows[0].available_seats);
  }

  async function getConfirmedBookingCount(
    eventId: string,
  ): Promise<number> {
    const result = await testPool.query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM bookings
       WHERE event_id = $1
         AND status = 'confirmed'`,
      [eventId],
    );

    return Number(result.rows[0].count);
  }

  afterEach(async () => {
    // Delete only records created by these tests.
    await testPool.query(
      `DELETE FROM bookings
       WHERE event_id = ANY($1::uuid[])
          OR user_id = ANY($2::uuid[])`,
      [createdEventIds, createdUserIds],
    );

    await testPool.query(
      `DELETE FROM events
       WHERE id = ANY($1::uuid[])`,
      [createdEventIds],
    );

    await testPool.query(
      `DELETE FROM users
       WHERE id = ANY($1::uuid[])`,
      [createdUserIds],
    );

    createdEventIds.length = 0;
    createdUserIds.length = 0;
  });

  afterAll(async () => {
    await testPool.end();
  });

  it('prevents overselling when two users compete for the remaining seats', async () => {
    const userA = await createUser('Concurrency User A');
    const userB = await createUser('Concurrency User B');

    // Only three seats are available.
    const eventId = await createEvent(3);

    const requestA = await createBookingRequest(
      userA,
      eventId,
      2,
    );

    const requestB = await createBookingRequest(
      userB,
      eventId,
      2,
    );

    // Both users attempt to book simultaneously.
    const results = await Promise.allSettled([
      repository.reserveSeatsAndCreate(requestA),
      repository.reserveSeatsAndCreate(requestB),
    ]);

    const successfulBookings = results.filter(
      (result): result is PromiseFulfilledResult<Booking> =>
        result.status === 'fulfilled',
    );

    const failedBookings = results.filter(
      (result): result is PromiseRejectedResult =>
        result.status === 'rejected',
    );

    // Exactly one booking should succeed.
    expect(successfulBookings).toHaveLength(1);

    // The other booking should fail due to insufficient seats.
    expect(failedBookings).toHaveLength(1);
    expect(failedBookings[0].reason).toBeInstanceOf(ConflictError);

    // Verify the actual PostgreSQL state.
    const availableSeats = await getAvailableSeats(eventId);
    const confirmedBookings = await getConfirmedBookingCount(eventId);

    expect(availableSeats).toBe(1);
    expect(confirmedBookings).toBe(1);

    expect(availableSeats).toBeGreaterThanOrEqual(0);
  });

  it('allows both concurrent bookings when sufficient seats are available', async () => {
    const userA = await createUser('Available Seats User A');
    const userB = await createUser('Available Seats User B');

    // Five seats are available.
    const eventId = await createEvent(5);

    const requestA = await createBookingRequest(
      userA,
      eventId,
      2,
    );

    const requestB = await createBookingRequest(
      userB,
      eventId,
      2,
    );

    // Both requests should succeed.
    const results = await Promise.allSettled([
      repository.reserveSeatsAndCreate(requestA),
      repository.reserveSeatsAndCreate(requestB),
    ]);

    const successfulBookings = results.filter(
      (result) => result.status === 'fulfilled',
    );

    expect(successfulBookings).toHaveLength(2);

    // Verify the actual PostgreSQL state.
    const availableSeats = await getAvailableSeats(eventId);
    const confirmedBookings = await getConfirmedBookingCount(eventId);

    expect(availableSeats).toBe(1);
    expect(confirmedBookings).toBe(2);

    expect(availableSeats).toBeGreaterThanOrEqual(0);
  });
});
