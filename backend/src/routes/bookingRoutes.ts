import { Router, type Request, type RequestHandler } from 'express';
import { UnauthorizedError, ValidationError } from '../domain/errors.js';
import type { BookingService } from '../domain/bookings/bookingService.js';

export interface BookingRouterDependencies {
  bookingService: BookingService;
  authenticate: RequestHandler;
}

function getAuthenticatedUserId(req: Request): string {
  const userId = req.user?.sub;
  if (!userId) {
    throw new UnauthorizedError();
  }
  return userId;
}

function getBookingIdParam(req: Request): string {
  const bookingId = req.params.id;
  if (typeof bookingId !== 'string' || !bookingId.trim()) {
    throw new ValidationError('Booking id is required');
  }
  return bookingId.trim();
}

export function createBookingRouter({
  bookingService,
  authenticate,
}: BookingRouterDependencies): Router {
  const router = Router();

  router.use(authenticate);

  router.post('/', async (req, res, next) => {
    try {
      const userId = getAuthenticatedUserId(req);
      const { eventId, seatsBooked } = req.body ?? {};

      const booking = await bookingService.createBooking(userId, {
        eventId,
        seatsBooked,
      });

      res.status(201).json(booking);
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', async (req, res, next) => {
    try {
      const userId = getAuthenticatedUserId(req);
      const bookings = await bookingService.listUserBookings(userId);
      res.status(200).json(bookings);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const userId = getAuthenticatedUserId(req);
      const bookingId = getBookingIdParam(req);
      const booking = await bookingService.getBookingById(userId, bookingId);
      res.status(200).json(booking);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id/cancel', async (req, res, next) => {
    try {
      const userId = getAuthenticatedUserId(req);
      const bookingId = getBookingIdParam(req);
      const cancelled = await bookingService.cancelBooking(userId, bookingId);
      res.status(200).json(cancelled);
    } catch (error) {
      next(error);
    }
  });

  return router;
}