
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import Loading from '../components/Loading';
import { getMyBookings } from '../services/bookingService';
import type { Booking } from '../types/booking';

export default function MyBookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    getMyBookings()
      .then((data) => {
        if (!cancelled) {
          setBookings(data);
        }
      })
      .catch((err: unknown) => {
        console.error(err);

        if (!cancelled) {
          setError('Unable to load your bookings. Please try again.');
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

  if (loading) {
    return <Loading message="Loading your bookings..." />;
  }

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8">
          <p className="text-sm font-medium text-brand">Your account</p>
          <h1 className="mt-2 text-3xl font-bold">My Bookings</h1>
          <p className="mt-2 text-sm text-gray-500">
            View your ticket booking history.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {!error && bookings.length === 0 ? (
          <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
            <h2 className="text-xl font-semibold">No bookings yet</h2>
            <p className="mt-2 text-sm text-gray-500">
              Explore upcoming events and book your tickets.
            </p>
            <Link
              to="/"
              className="mt-5 inline-block rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Explore Events
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => (
              <article
                key={booking.id}
                className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs text-gray-500">
                      Booking reference
                    </p>
                    <h2 className="mt-1 break-all font-semibold">
                      {booking.bookingCode}
                    </h2>
                    <p className="mt-2 text-sm text-gray-500">
                      Booked on{' '}
                      {new Date(booking.createdAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                        timeZone: 'Asia/Kolkata',
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        booking.status === 'CONFIRMED'
                          ? 'bg-green-50 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {booking.status}
                    </span>

                    <Link
                      to={`/bookings/${booking.id}`}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
                    >
                      View Details
                    </Link>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-gray-100 pt-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-gray-500">Tickets</p>
                    <p className="mt-1 font-semibold">
                      {booking.seatsBooked}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Total amount</p>
                    <p className="mt-1 font-semibold">
                      ₹{Number(booking.totalAmount).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
