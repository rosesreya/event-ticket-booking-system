
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import Loading from '../components/Loading';
import { getEventById } from '../services/eventService';
import { createBooking } from '../services/bookingService';
import type { Event } from '../types/event';

export default function BookingForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [event, setEvent] = useState<Event | null>(null);
  const [seats, setSeats] = useState('1');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    if (!id) return;

    getEventById(id)
      .then((data) => {
        if (!cancelled) {
          setEvent(data);
        }
      })
      .catch((err: unknown) => {
        console.error(err);

        if (!cancelled) {
          setError('Unable to load this event.');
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
  }, [id]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    const quantity = Number(seats);

    if (!Number.isInteger(quantity) || quantity < 1) {
      setError('Please enter a valid number of tickets.');
      return;
    }

    if (!event || quantity > event.availableSeats) {
      setError('The requested number of tickets is not available.');
      return;
    }

    try {
      setSubmitting(true);

      const booking = await createBooking(event.id, quantity);

      navigate(`/booking-confirmation/${booking.id}`);
    } catch (err) {
      console.error(err);
      setError(
        'Unable to complete your booking. Please check ticket availability and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <Loading message="Loading event details..." />;
  }

  if (!event) {
    return (
      <main className="min-h-screen bg-page px-4 py-16">
        <div className="mx-auto max-w-xl rounded-xl bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">Event unavailable</h1>
          <p className="mt-2 text-sm text-gray-500">
            {error || 'This event could not be found.'}
          </p>
          <Link to="/" className="mt-5 inline-block font-semibold text-brand">
            Explore events
          </Link>
        </div>
      </main>
    );
  }

  const quantity = Number(seats);
  const validQuantity = Number.isInteger(quantity) && quantity > 0;
  const total = validQuantity ? quantity * Number(event.ticketPrice) : 0;

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link
          to={`/events/${event.id}`}
          className="text-sm font-medium text-gray-600 hover:text-brand"
        >
          ← Back to event
        </Link>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-medium text-brand">Ticket booking</p>
          <h1 className="mt-2 text-2xl font-bold">{event.name}</h1>

          <div className="mt-5 space-y-2 text-sm text-gray-600">
            <p>{event.venue}</p>
            <p>
              {new Date(event.eventDate).toLocaleString('en-IN', {
                dateStyle: 'long',
                timeStyle: 'short',
                timeZone: 'Asia/Kolkata',
              })}
            </p>
            <p>
              Available seats: <strong>{event.availableSeats}</strong>
            </p>
            <p>
              Ticket price:{' '}
              <strong>
                ₹{Number(event.ticketPrice).toLocaleString('en-IN')}
              </strong>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="seats"
                className="mb-2 block text-sm font-medium"
              >
                Number of tickets
              </label>
              <input
                id="seats"
                type="number"
                min="1"
                max={event.availableSeats}
                step="1"
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
              />
            </div>

            <div className="rounded-xl bg-gray-50 p-4">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Price per ticket</span>
                <span>₹{Number(event.ticketPrice).toLocaleString('en-IN')}</span>
              </div>
              <div className="mt-3 flex justify-between text-lg font-bold">
                <span>Total amount</span>
                <span>₹{total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || event.availableSeats < 1}
              className="w-full rounded-lg bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Confirming booking...' : 'Confirm Booking'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
