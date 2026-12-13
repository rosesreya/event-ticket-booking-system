
import api from './api';
import type { Booking } from '../types/booking';

export async function createBooking(
  eventId: string,
  seatsBooked: number,
): Promise<Booking> {
  const response = await api.post<Booking>('/api/bookings', {
    eventId,
    seatsBooked,
  });

  return response.data;
}

export async function getMyBookings(): Promise<Booking[]> {
  const response = await api.get<Booking[]>('/api/bookings/me');
  return response.data;
}

export async function getBookingById(id: string): Promise<Booking> {
  const response = await api.get<Booking>(`/api/bookings/${id}`);
  return response.data;
}

export async function cancelBooking(id: string): Promise<Booking> {
  const response = await api.patch<Booking>(
    `/api/bookings/${id}/cancel`,
  );

  return response.data;
}
