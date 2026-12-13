
import { ValidationError } from '../../src/domain/errors.js';
import {
  calculateTotalAmount,
  validateSeatsBooked,
} from '../../src/domain/bookings/bookingRules.js';

describe('Booking domain validation rules', () => {
  describe('validateSeatsBooked', () => {
    it.each([
      0,
      -1,
      -5,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ])(
      'rejects invalid seatsBooked value %p',
      (invalidSeats) => {
        expect(() =>
          validateSeatsBooked(invalidSeats)
        ).toThrow(ValidationError);
      }
    );

    it.each([1, 2, 4, 10])(
      'accepts valid seat count %p',
      (validSeats) => {
        expect(() =>
          validateSeatsBooked(validSeats)
        ).not.toThrow();
      }
    );
  });

  describe('calculateTotalAmount', () => {
    it('calculates the total amount correctly', () => {
      expect(calculateTotalAmount(499.5, 2)).toBe(999);
    });

    it('supports free events', () => {
      expect(calculateTotalAmount(0, 3)).toBe(0);
    });
  });
});