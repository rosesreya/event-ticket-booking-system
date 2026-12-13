
export interface Event {
  id: string;
  eventCode: string;
  name: string;
  description: string | null;
  category: string;
  venue: string;
  eventDate: string;
  ticketPrice: number;
  posterUrl: string | null;
  totalSeats: number;
  availableSeats: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventFilters {
  q?: string;
  category?: string;
  fromDate?: string;
  toDate?: string;
  minPrice?: number;
  maxPrice?: number;
  availableOnly?: boolean;
}
