
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit, Plus, Trash2 } from 'lucide-react';

import Loading from '../components/Loading';
import { deleteEvent, getEvents } from '../services/eventService';
import type { Event } from '../types/event';

export default function ManageEvents() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const data = await getEvents();
      setEvents(data);
    } catch (err) {
      console.error(err);
      setError('Unable to load events. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    getEvents()
      .then((data) => {
        if (!cancelled) {
          setEvents(data);
          setError('');
        }
      })
      .catch((err: unknown) => {
        console.error(err);

        if (!cancelled) {
          setError('Unable to load events. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleDelete(event: Event) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${event.name}"?`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(event.id);
      setError('');

      await deleteEvent(event.id);

      await loadEvents();
    } catch (err) {
      console.error(err);
      setError(
        'Unable to delete this event. It may have existing confirmed bookings.',
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return <Loading message="Loading events..." />;
  }

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-brand">
              Administration
            </p>
            <h1 className="mt-2 text-3xl font-bold text-text-primary">
              Manage Events
            </h1>
            <p className="mt-2 text-sm text-text-secondary">
              View, update and remove your event listings.
            </p>
          </div>

          <Link
            to="/admin/events/new"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            <Plus size={18} />
            Add Event
          </Link>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {events.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm">
            <h2 className="text-lg font-semibold text-text-primary">
              No upcoming events found
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Create your first event to make it available to visitors.
            </p>
            <Link
              to="/admin/events/new"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              <Plus size={18} />
              Create Event
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Event</th>
                    <th className="px-6 py-4 font-semibold">Category</th>
                    <th className="px-6 py-4 font-semibold">Date</th>
                    <th className="px-6 py-4 font-semibold">Price</th>
                    <th className="px-6 py-4 font-semibold">Seats left</th>
                    <th className="px-6 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {events.map((event) => (
                    <tr key={event.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-text-primary">
                          {event.name}
                        </p>
                        <p className="mt-1 text-xs text-text-secondary">
                          {event.eventCode}
                        </p>
                      </td>

                      <td className="px-6 py-4 text-text-secondary">
                        {event.category}
                      </td>

                      <td className="px-6 py-4 text-text-secondary">
                        {new Date(event.eventDate).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'Asia/Kolkata',
                        })}
                      </td>

                      <td className="px-6 py-4 text-text-primary">
                        ₹{Number(event.ticketPrice).toLocaleString('en-IN')}
                      </td>

                      <td className="px-6 py-4 text-text-secondary">
                        {event.availableSeats} / {event.totalSeats}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-2">
                          <Link
                            to={`/admin/events/${event.id}/edit`}
                            title="Edit event"
                            aria-label={`Edit ${event.name}`}
                            className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:border-brand hover:text-brand"
                          >
                            <Edit size={17} />
                          </Link>

                          <button
                            type="button"
                            onClick={() => void handleDelete(event)}
                            disabled={deletingId === event.id}
                            title="Delete event"
                            aria-label={`Delete ${event.name}`}
                            className="rounded-lg border border-gray-200 p-2 text-red-600 hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
