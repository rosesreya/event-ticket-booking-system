
import { Router, type RequestHandler } from 'express';

import { ValidationError } from '../domain/errors.js';

import type {
  EventSearchFilter,
  UpdateEventInput,
} from '../domain/events/event.js';

import type { EventService } from '../domain/events/eventService.js';

export interface EventRouterDependencies {
  eventService: EventService;
  authenticate: RequestHandler;
  requireAdmin: RequestHandler;
}

function parseOptionalString(
  raw: unknown,
  fieldName: string
): string | undefined {
  if (raw === undefined) {
    return undefined;
  }

  if (typeof raw !== 'string') {
    throw new ValidationError(
      `${fieldName} must be a string`
    );
  }

  return raw.trim();
}

function parseOptionalDate(
  raw: unknown,
  fieldName: string
): Date | undefined {
  if (raw === undefined) {
    return undefined;
  }

  if (typeof raw !== 'string' || !raw.trim()) {
    throw new ValidationError(
      `${fieldName} must be a valid ISO date string`
    );
  }

  const parsed = new Date(raw);

  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(
      `${fieldName} must be a valid ISO date string`
    );
  }

  return parsed;
}

function parseOptionalNumber(
  raw: unknown,
  fieldName: string
): number | undefined {
  if (raw === undefined) {
    return undefined;
  }

  if (
    typeof raw !== 'string' ||
    !raw.trim()
  ) {
    throw new ValidationError(
      `${fieldName} must be a valid number`
    );
  }

  const parsed = Number(raw);

  if (!Number.isFinite(parsed)) {
    throw new ValidationError(
      `${fieldName} must be a valid number`
    );
  }

  return parsed;
}

function parseOptionalBoolean(
  raw: unknown,
  fieldName: string
): boolean | undefined {
  if (raw === undefined) {
    return undefined;
  }

  if (typeof raw !== 'string') {
    throw new ValidationError(
      `${fieldName} must be true or false`
    );
  }

  const normalized = raw.trim().toLowerCase();

  if (normalized === 'true' || normalized === '1') {
    return true;
  }

  if (normalized === 'false' || normalized === '0') {
    return false;
  }

  throw new ValidationError(
    `${fieldName} must be true or false`
  );
}

function parseEventSearchFilter(
  query: Record<string, unknown>
): EventSearchFilter {
  const category = parseOptionalString(
    query.category,
    'category'
  );

  const search = parseOptionalString(
    query.q,
    'q'
  );

  const fromDate = parseOptionalDate(
    query.fromDate,
    'fromDate'
  );

  const toDate = parseOptionalDate(
    query.toDate,
    'toDate'
  );

  const minPrice = parseOptionalNumber(
    query.minPrice,
    'minPrice'
  );

  const maxPrice = parseOptionalNumber(
    query.maxPrice,
    'maxPrice'
  );

  const onlyAvailable = parseOptionalBoolean(
    query.availableOnly,
    'availableOnly'
  );

  const includePast = parseOptionalBoolean(
    query.includePast,
    'includePast'
  );

  return {
    ...(category !== undefined && { category }),
    ...(search !== undefined && { search }),
    ...(fromDate !== undefined && { fromDate }),
    ...(toDate !== undefined && { toDate }),
    ...(minPrice !== undefined && { minPrice }),
    ...(maxPrice !== undefined && { maxPrice }),
    ...(onlyAvailable !== undefined && { onlyAvailable }),
    ...(includePast !== undefined && { includePast }),
  };
}

export function createEventRouter({
  eventService,
  authenticate,
  requireAdmin,
}: EventRouterDependencies): Router {
  const router = Router();

  // Public: list and search events.
  router.get('/', async (req, res, next) => {
    try {
      const filter = parseEventSearchFilter(
        req.query as Record<string, unknown>
      );

      const events = await eventService.listEvents(filter);

      res.status(200).json(events);
    } catch (error) {
      next(error);
    }
  });

  // Public: retrieve one event.
  router.get('/:id', async (req, res, next) => {
    try {
      const eventId = req.params.id;

      if (
        typeof eventId !== 'string' ||
        !eventId.trim()
      ) {
        throw new ValidationError('Event id is required');
      }

      const event = await eventService.getEventById(eventId);

      res.status(200).json(event);
    } catch (error) {
      next(error);
    }
  });

  // Admin: create an event.
  router.post(
    '/',
    authenticate,
    requireAdmin,
    async (req, res, next) => {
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
    }
  );

  // Admin: update an event.
  router.put(
    '/:id',
    authenticate,
    requireAdmin,
    async (req, res, next) => {
      try {
        const eventId = req.params.id;

        if (
          typeof eventId !== 'string' ||
          !eventId.trim()
        ) {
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
    }
  );

  // Admin: soft-delete an event.
  router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    async (req, res, next) => {
      try {
        const eventId = req.params.id;

        if (
          typeof eventId !== 'string' ||
          !eventId.trim()
        ) {
          throw new ValidationError('Event id is required');
        }

        await eventService.deleteEvent(eventId);

        res.status(204).send();
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
