import { Router, type RequestHandler } from 'express';
import { ValidationError } from '../domain/errors.js';
import type { EventService } from '../domain/events/eventService.js';

export interface EventRouterDependencies {
  eventService: EventService;
  authenticate: RequestHandler;
  requireAdmin: RequestHandler;
}

export function createEventRouter({
  eventService,
  authenticate,
  requireAdmin,
}: EventRouterDependencies): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const events = await eventService.listEvents();
      res.status(200).json(events);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const eventId = req.params.id;
      if (typeof eventId !== 'string' || !eventId.trim()) {
        throw new ValidationError('Event id is required');
      }

      const event = await eventService.getEventById(eventId);
      res.status(200).json(event);
    } catch (error) {
      next(error);
    }
  });

  router.post('/', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const {
        eventCode,
        name,
        description,
        category,
        venue,
        eventDate,
        ticketPrice,
        posterUrl,
        totalSeats,
      } = req.body ?? {};

      const created = await eventService.createEvent({
        eventCode,
        name,
        description,
        category,
        venue,
        eventDate,
        ticketPrice,
        posterUrl,
        totalSeats,
      });

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  return router;
}