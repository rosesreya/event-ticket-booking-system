
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Plus,
  ArrowRight,
  Settings,
} from 'lucide-react';

import Loading from '../components/Loading';
import { getEvents } from '../services/eventService';
import type { Event } from '../types/event';

export default function AdminDashboard() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  if (loading) {
    return <Loading message="Loading admin dashboard..." />;
  }

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <p className="text-sm font-medium text-brand">Administration</p>
          <h1 className="mt-2 text-3xl font-bold text-text-primary">
            Admin Dashboard
          </h1>
          <p className="mt-2 text-text-secondary">
            Manage events and keep your event listings up to date.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-text-secondary">
                  Upcoming events
                </p>
                <p className="mt-2 text-3xl font-bold text-text-primary">
                  {events.length}
                </p>
              </div>

              <div className="rounded-xl bg-red-50 p-3 text-brand">
                <CalendarDays size={25} />
              </div>
            </div>

            <p className="mt-4 text-xs text-text-secondary">
              Count of upcoming, non-deleted events returned by the API.
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-text-secondary">
                  Event management
                </p>
                <p className="mt-2 text-lg font-semibold text-text-primary">
                  Manage your listings
                </p>
              </div>

              <div className="rounded-xl bg-red-50 p-3 text-brand">
                <Settings size={25} />
              </div>
            </div>

            <Link
              to="/admin/events"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-dark"
            >
              Manage Events
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-semibold text-text-primary">
                Event management
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                Create new events or update existing event information.
              </p>
            </div>

            <Link
              to="/admin/events/new"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-dark"
            >
              <Plus size={18} />
              Add New Event
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
