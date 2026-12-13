
import api from './api';
import type { Event, EventFilters } from '../types/event';

export async function getEvents(
  filters: EventFilters = {},
): Promise<Event[]> {
  const response = await api.get<Event[]>('/api/events', {
    params: filters,
  });

  return response.data;
}

export async function getEventById(id: string): Promise<Event> {
  const response = await api.get<Event>(`/api/events/${id}`);
  return response.data;
}

export async function createEvent(
  data: Partial<Event>,
): Promise<Event> {
  const response = await api.post<Event>('/api/events', data);
  return response.data;
}

export async function updateEvent(
  id: string,
  data: Partial<Event>,
): Promise<Event> {
  const response = await api.put<Event>(`/api/events/${id}`, data);
  return response.data;
}

export async function deleteEvent(id: string): Promise<void> {
  await api.delete(`/api/events/${id}`);
}
