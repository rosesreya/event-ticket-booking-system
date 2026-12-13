
import { ValidationError } from '../../src/domain/errors.js';
import { createEventRecord } from '../../src/domain/events/createEventRecord.js';

describe('Event domain validation rules (TDD RED)', () => {
  const referenceNow = new Date('2026-12-13T14:30:00.000Z');

  const validInput = {
    eventCode: 'EVT-2027-01',
    name: 'Tech Symposium',
    category: 'Technology',
    venue: 'Convention Center',
    eventDate: new Date('2027-02-15T09:00:00.000Z'),
    ticketPrice: 100,
    totalSeats: 50,
  };

  it('creates a valid event with normalized fields and zero-seat support', () => {
    const event = createEventRecord(
      {
        eventCode: '  evt-zero-2027  ',
        name: '  Waitlist Keynote  ',
        description: '  Registration waitlist session  ',
        category: '  Conference  ',
        venue: '  Main Hall  ',
        eventDate: new Date('2027-01-10T10:00:00.000Z'),
        ticketPrice: 0,
        posterUrl: '  https://cdn.example.com/posters/keynote.png  ',
        totalSeats: 0,
      },
      referenceNow,
    );

    expect(event).toEqual({
      eventCode: 'EVT-ZERO-2027',
      name: 'Waitlist Keynote',
      description: 'Registration waitlist session',
      category: 'Conference',
      venue: 'Main Hall',
      eventDate: new Date('2027-01-10T10:00:00.000Z'),
      ticketPrice: 0,
      posterUrl: 'https://cdn.example.com/posters/keynote.png',
      totalSeats: 0,
      availableSeats: 0,
      deletedAt: null,
    });
  });

  it('sets availableSeats equal to totalSeats for a new event', () => {
    const event = createEventRecord(validInput, referenceNow);

    expect(event.availableSeats).toBe(50);
  });

  it('normalizes blank optional description and posterUrl to null', () => {
    const event = createEventRecord(
      {
        ...validInput,
        description: '   ',
        posterUrl: '',
      },
      referenceNow,
    );

    expect(event.description).toBeNull();
    expect(event.posterUrl).toBeNull();
    expect(event.deletedAt).toBeNull();
  });

  it('rejects an event date in the past', () => {
    expect(() =>
      createEventRecord(
        {
          ...validInput,
          eventDate: new Date('2026-12-12T10:00:00.000Z'),
        },
        referenceNow,
      ),
    ).toThrow(ValidationError);
  });

  it('rejects an event date equal to the current time', () => {
    expect(() =>
      createEventRecord(
        {
          ...validInput,
          eventDate: referenceNow,
        },
        referenceNow,
      ),
    ).toThrow(ValidationError);
  });

  it('rejects an invalid date string', () => {
    expect(() =>
      createEventRecord(
        {
          ...validInput,
          eventDate: 'not-a-valid-date',
        },
        referenceNow,
      ),
    ).toThrow(ValidationError);
  });

  it.each([
    { label: 'empty name', patch: { name: '   ' } },
    { label: 'empty venue', patch: { venue: '   ' } },
    { label: 'empty category', patch: { category: '' } },
    { label: 'empty event code', patch: { eventCode: '   ' } },
    { label: 'event code containing spaces', patch: { eventCode: 'EVT 001' } },
    { label: 'negative total seats', patch: { totalSeats: -1 } },
    { label: 'fractional total seats', patch: { totalSeats: 12.5 } },
    { label: 'NaN total seats', patch: { totalSeats: Number.NaN } },
    { label: 'infinite total seats', patch: { totalSeats: Number.POSITIVE_INFINITY } },
    { label: 'negative ticket price', patch: { ticketPrice: -10 } },
    { label: 'NaN ticket price', patch: { ticketPrice: Number.NaN } },
    { label: 'infinite ticket price', patch: { ticketPrice: Number.POSITIVE_INFINITY } },
  ])('rejects $label with ValidationError', ({ patch }) => {
    expect(() =>
      createEventRecord(
        {
          ...validInput,
          ...patch,
        },
        referenceNow,
      ),
    ).toThrow(ValidationError);
  });

  it('rejects an invalid poster URL', () => {
    expect(() =>
      createEventRecord(
        {
          ...validInput,
          posterUrl: 'javascript:alert(1)',
        },
        referenceNow,
      ),
    ).toThrow(ValidationError);
  });

  it('accepts a local uploaded poster path', () => {
    const event = createEventRecord(
      {
        ...validInput,
        posterUrl: '/uploads/events/poster.png',
      },
      referenceNow,
    );

    expect(event.posterUrl).toBe('/uploads/events/poster.png');
  });
});
