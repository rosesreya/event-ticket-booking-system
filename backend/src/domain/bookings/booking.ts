
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface Booking {
  id: string;
  bookingCode: string;
  userId: string;
  eventId: string;
  seatsBooked: number;
  totalAmount: number;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBookingInput {
  eventId: string;
  seatsBooked: number;
}

export interface ReserveBookingParams {
  bookingCode: string;
  userId: string;
  eventId: string;
  seatsBooked: number;
  now: Date;
}

export interface BookingRepository {
  reserveSeatsAndCreate(
    params: ReserveBookingParams
  ): Promise<Booking>;

  findById(id: string): Promise<Booking | null>;

  findByUserId(userId: string): Promise<Booking[]>;

  cancelAndRestoreSeats(
    bookingId: string,
    now: Date
  ): Promise<Booking>;
}