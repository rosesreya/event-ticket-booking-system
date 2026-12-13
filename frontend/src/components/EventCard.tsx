
import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Event } from '../types/event';

export default function EventCard({ event }: { event: Event }) {
  const date = new Date(event.eventDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  return (
    <article className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <Link to={`/events/${event.id}`}>
        <div className="relative h-52 overflow-hidden bg-red-50">
          {event.posterUrl ? (
            <img
              src={event.posterUrl}
              alt={event.name}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Ticket size={48} className="text-brand/50" />
            </div>
          )}

          <span className="absolute left-4 top-4 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand shadow">
            {event.category}
          </span>
        </div>

        <div className="p-5">
          <h3 className="line-clamp-1 text-lg font-bold group-hover:text-brand">
            {event.name}
          </h3>

          <div className="mt-4 space-y-3 text-sm text-gray-500">
            <p className="flex items-center gap-2">
              <CalendarDays size={16} />
              {date}
            </p>
            <p className="flex items-center gap-2">
              <MapPin size={16} />
              <span className="truncate">{event.venue}</span>
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-4">
            <div>
              <p className="text-xs text-gray-500">Starting from</p>
              <p className="mt-1 text-lg font-bold text-brand">
                ₹{Number(event.ticketPrice).toLocaleString('en-IN')}
              </p>
            </div>

            <span className="text-xs text-gray-500">
              {event.availableSeats} seats left
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
