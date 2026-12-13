import { Router, type RequestHandler } from 'express';

import { ValidationError } from '../domain/errors.js';
import type { EventService } from '../domain/events/eventService.js';
import type { UpdateEventInput } from '../domain/events/event.js';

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

  // Public: list events.
  router.get('/', async (_req, res, next) => {
    try {
      const events = await eventService.listEvents();
      res.status(200).json(events);
    } catch (error) {
      next(error);
    }
  });

  // Public: retrieve one event.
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

  // Admin: create an event.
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

  // Admin: update an event.
  router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const eventId = req.params.id;

      if (typeof eventId !== 'string' || !eventId.trim()) {
        throw new ValidationError('Event id is required');
      }

      const updated = await eventService.updateEvent(
        eventId,
        (req.body ?? {}) as UpdateEventInput
      );

      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  // Admin: soft-delete an event.
  router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const eventId = req.params.id;

      if (typeof eventId !== 'string' || !eventId.trim()) {
        throw new ValidationError('Event id is required');
      }

      await eventService.deleteEvent(eventId);

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}