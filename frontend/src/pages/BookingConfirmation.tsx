
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';

import Loading from '../components/Loading';
import { getBookingById } from '../services/bookingService';
import type { Booking } from '../types/booking';

export default function BookingConfirmation() {
  const { id } = useParams();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    if (!id) return;

    getBookingById(id)
      .then((data) => {
        if (!cancelled) {
          setBooking(data);
        }
      })
      .catch((err: unknown) => {
        console.error(err);

        if (!cancelled) {
          setError('Unable to retrieve your booking.');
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

  if (loading) {
    return <Loading message="Retrieving booking confirmation..." />;
  }

  if (!booking) {
    return (
      <main className="min-h-screen bg-page px-4 py-16 text-center">
        <h1 className="text-xl font-bold">Booking not found</h1>
        <p className="mt-2 text-sm text-gray-500">
          {error || 'Invalid booking reference.'}
        </p>
        <Link to="/my-bookings" className="mt-5 inline-block text-brand">
          View my bookings
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-page px-4 py-12">
      <section className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto text-green-600" size={54} />

        <h1 className="mt-5 text-2xl font-bold text-gray-900">
          {booking.status === 'CONFIRMED'
            ? 'Booking Confirmed!'
            : 'Booking Cancelled'}
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          {booking.status === 'CONFIRMED'
            ? 'Your booking has been successfully recorded.'
            : 'This booking is currently cancelled.'}
        </p>

        <div className="mt-8 rounded-xl bg-gray-50 p-5 text-left">
          <div className="space-y-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Booking reference</span>
              <strong className="break-all">{booking.bookingCode}</strong>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">Tickets</span>
              <strong>{booking.seatsBooked}</strong>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">Total amount</span>
              <strong>
                ₹{Number(booking.totalAmount).toLocaleString('en-IN')}
              </strong>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">Status</span>
              <strong>{booking.status}</strong>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link
            to={`/bookings/${booking.id}`}
            className="flex-1 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            View Booking
          </Link>

          <Link
            to="/my-bookings"
            className="flex-1 rounded-lg border border-gray-300 px-5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            My Bookings
          </Link>
        </div>
      </section>
    </main>
  );
}
