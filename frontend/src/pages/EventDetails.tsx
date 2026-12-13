
import { useEffect, useState } from 'react';
import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Loading from '../components/Loading';
import { getEventById } from '../services/eventService';
import type { Event } from '../types/event';

export default function EventDetails() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      if (!id) return;

      try {
        setLoading(true);
        setError('');
        setEvent(await getEventById(id));
      } catch {
        setError('Event not found or no longer available.');
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [id]);

  if (loading) return <Loading message="Loading event details..." />;

  if (error || !event) {
    return (
      <main className="mx-auto max-w-7xl px-6 py-20 text-center">
        <h1 className="text-2xl font-bold">Event unavailable</h1>
        <p className="mt-2 text-gray-500">{error}</p>
        <Link to="/" className="mt-6 inline-block font-semibold text-brand">
          Back to events
        </Link>
      </main>
    );
  }

  const date = new Date(event.eventDate).toLocaleString('en-IN', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });

  return (
    <main className="mx-auto max-w-7xl px-6 py-10">
      <Link to="/" className="text-sm font-semibold text-brand">
        ← Back to events
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <section>
          <div className="h-72 overflow-hidden rounded-2xl bg-red-50 md:h-96">
            {event.posterUrl ? (
              <img
                src={event.posterUrl}
                alt={event.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center">
                <Ticket size={64} className="text-brand/40" />
              </div>
            )}
          </div>

          <div className="mt-7">
            <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-brand">
              {event.category}
            </span>
            <h1 className="mt-4 text-3xl font-bold md:text-4xl">
              {event.name}
            </h1>

            <div className="mt-6 space-y-4 text-gray-600">
              <p className="flex items-center gap-3">
                <CalendarDays className="text-brand" />
                {date}
              </p>
              <p className="flex items-center gap-3">
                <MapPin className="text-brand" />
                {event.venue}
              </p>
            </div>

            <div className="mt-8 border-t border-gray-100 pt-7">
              <h2 className="text-xl font-bold">About this event</h2>
              <p className="mt-3 whitespace-pre-line leading-7 text-gray-600">
                {event.description || 'No event description is available.'}
              </p>
            </div>
          </div>
        </section>

        <aside>
          <div className="sticky top-28 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <p className="text-sm text-gray-500">Ticket price</p>
            <p className="mt-1 text-3xl font-bold text-brand">
              ₹{Number(event.ticketPrice).toLocaleString('en-IN')}
            </p>
            <p className="mt-5 text-sm text-gray-600">
              {event.availableSeats} of {event.totalSeats} seats available
            </p>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-brand"
                style={{
                  width: `${event.totalSeats > 0
                    ? (event.availableSeats / event.totalSeats) * 100
                    : 0}%`,
                }}
              />
            </div>

            {event.availableSeats > 0 ? (
              <Link
                to={`/events/${event.id}/book`}
                className="mt-7 block rounded-xl bg-brand px-6 py-4 text-center font-semibold text-white transition hover:bg-brand-dark"
              >
                Book tickets
              </Link>
            ) : (
              <button
                disabled
                className="mt-7 w-full rounded-xl bg-gray-200 px-6 py-4 font-semibold text-gray-500"
              >
                Sold out
              </button>
            )}

            <p className="mt-4 text-center text-xs text-gray-400">
              Secure booking through BookYourEvents
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
