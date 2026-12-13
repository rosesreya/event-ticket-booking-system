
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import Loading from '../components/Loading';
import {
  cancelBooking,
  getBookingById,
} from '../services/bookingService';
import { getEventById } from '../services/eventService';
import type { Booking } from '../types/booking';
import type { Event } from '../types/event';

export default function BookingDetails() {
  const { id } = useParams();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    if (!id) return;

    getBookingById(id)
      .then(async (data) => {
        if (cancelled) return;

        setBooking(data);

        try {
          const eventData = await getEventById(data.eventId);

          if (!cancelled) {
            setEvent(eventData);
          }
        } catch {
          if (!cancelled) {
            setEvent(null);
          }
        }
      })
      .catch((err: unknown) => {
        console.error(err);

        if (!cancelled) {
          setError('Unable to load this booking.');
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

  async function handleCancel() {
    if (!booking) return;

    const confirmed = window.confirm(
      'Are you sure you want to cancel this booking?',
    );

    if (!confirmed) return;

    try {
      setCancelling(true);
      setError('');

      const updatedBooking = await cancelBooking(booking.id);
      setBooking(updatedBooking);
    } catch (err) {
      console.error(err);

      setError(
        'Unable to cancel this booking. It may already be cancelled or the event may have started.',
      );
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return <Loading message="Loading booking details..." />;
  }

  if (!booking) {
    return (
      <main className="min-h-screen bg-page px-4 py-16 text-center">
        <h1 className="text-xl font-bold">Booking unavailable</h1>
        <p className="mt-2 text-sm text-gray-500">
          {error || 'Invalid booking reference.'}
        </p>
        <Link to="/my-bookings" className="mt-5 inline-block text-brand">
          Back to My Bookings
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link
          to="/my-bookings"
          className="text-sm font-medium text-gray-600 hover:text-brand"
        >
          ← Back to My Bookings
        </Link>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold">Booking Details</h1>

            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                booking.status === 'CONFIRMED'
                  ? 'bg-green-50 text-green-700'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              {booking.status}
            </span>
          </div>

          {error && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-7 space-y-5">
            <div>
              <p className="text-xs text-gray-500">Booking reference</p>
              <p className="mt-1 break-all font-semibold">
                {booking.bookingCode}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">Event</p>
              <p className="mt-1 font-semibold">
                {event?.name ?? 'Event details unavailable'}
              </p>

              {event && (
                <>
                  <p className="mt-1 text-sm text-gray-500">{event.venue}</p>
                  <p className="mt-1 text-sm text-gray-500">
                    {new Date(event.eventDate).toLocaleString('en-IN', {
                      dateStyle: 'long',
                      timeStyle: 'short',
                      timeZone: 'Asia/Kolkata',
                    })}
                  </p>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-5 border-t border-gray-100 pt-5">
              <div>
                <p className="text-xs text-gray-500">Tickets booked</p>
                <p className="mt-1 font-semibold">{booking.seatsBooked}</p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Total amount</p>
                <p className="mt-1 font-semibold">
                  ₹{Number(booking.totalAmount).toLocaleString('en-IN')}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Booking date</p>
                <p className="mt-1 text-sm font-medium">
                  {new Date(booking.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeZone: 'Asia/Kolkata',
                  })}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Last updated</p>
                <p className="mt-1 text-sm font-medium">
                  {new Date(booking.updatedAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeZone: 'Asia/Kolkata',
                  })}
                </p>
              </div>
            </div>
          </div>

          {booking.status === 'CONFIRMED' && (
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={cancelling}
              className="mt-8 w-full rounded-lg border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {cancelling ? 'Cancelling...' : 'Cancel Booking'}
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
