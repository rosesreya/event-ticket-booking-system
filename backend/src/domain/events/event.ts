export interface Event {
  id: string;
  eventCode: string;
  name: string;
  description: string | null;
  category: string;
  venue: string;
  eventDate: Date;
  ticketPrice: number;
  posterUrl: string | null;
  totalSeats: number;
  availableSeats: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewEvent = Omit<
  Event,
  'id' | 'createdAt' | 'updatedAt'
>;

export interface CreateEventInput {
  eventCode: string;
  name: string;
  description?: string | null;
  category: string;
  venue: string;
  eventDate: Date | string;
  ticketPrice: number;
  posterUrl?: string | null;
  totalSeats: number;
}

/**
 * Partial update input.
 * System-managed fields such as id, availableSeats and deletedAt
 * cannot be supplied by the caller.
 */
export interface UpdateEventInput {
  eventCode?: string;
  name?: string;
  description?: string | null;
  category?: string;
  venue?: string;
  eventDate?: Date | string;
  ticketPrice?: number;
  posterUrl?: string | null;
  totalSeats?: number;
}

export interface EventRepository {
  findById(id: string): Promise<Event | null>;
  findByCode(eventCode: string): Promise<Event | null>;
  findAll(): Promise<Event[]>;
  create(event: NewEvent): Promise<Event>;
  update(id: string, input: UpdateEventInput): Promise<Event>;
  softDelete(id: string): Promise<void>;
}