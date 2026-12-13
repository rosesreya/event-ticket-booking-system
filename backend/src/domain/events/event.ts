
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

/**
 * Optional criteria used to search and filter events.
 */
export interface EventSearchFilter {
  category?: string;
  search?: string;
  fromDate?: Date;
  toDate?: Date;
  minPrice?: number;
  maxPrice?: number;
  onlyAvailable?: boolean;
  includePast?: boolean;
}

export interface EventRepository {
  findById(id: string): Promise<Event | null>;

  findByCode(eventCode: string): Promise<Event | null>;

  findAll(
    filter?: EventSearchFilter,
    referenceTime?: Date
  ): Promise<Event[]>;

  create(event: NewEvent): Promise<Event>;

  update(id: string, input: UpdateEventInput): Promise<Event>;

  softDelete(id: string): Promise<void>;
}
