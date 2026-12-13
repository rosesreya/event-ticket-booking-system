
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import Loading from '../components/Loading';
import {
  createEvent,
  getEventById,
  updateEvent,
} from '../services/eventService';

interface EventFormData {
  eventCode: string;
  name: string;
  description: string;
  category: string;
  venue: string;
  eventDate: string;
  ticketPrice: string;
  posterUrl: string;
  totalSeats: string;
}

const initialForm: EventFormData = {
  eventCode: '',
  name: '',
  description: '',
  category: '',
  venue: '',
  eventDate: '',
  ticketPrice: '',
  posterUrl: '',
  totalSeats: '',
};

function toDateTimeLocal(value: string): string {
  const date = new Date(value);

  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000,
  );

  return localDate.toISOString().slice(0, 16);
}

export default function EventForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const isEditing = Boolean(id);

  const [form, setForm] = useState<EventFormData>(initialForm);
  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) {
      return;
    }

    let cancelled = false;

    getEventById(id)
      .then((event) => {
        if (cancelled) {
          return;
        }

        setForm({
          eventCode: event.eventCode,
          name: event.name,
          description: event.description ?? '',
          category: event.category,
          venue: event.venue,
          eventDate: toDateTimeLocal(event.eventDate),
          ticketPrice: String(event.ticketPrice),
          posterUrl: event.posterUrl ?? '',
          totalSeats: String(event.totalSeats),
        });
      })
      .catch((err: unknown) => {
        console.error(err);

        if (!cancelled) {
          setError('Unable to load this event. It may no longer be available.');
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

  function handleChange(
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) {
    const { name, value } = e.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError('');

    const eventDate = new Date(form.eventDate);

    if (Number.isNaN(eventDate.getTime()) || eventDate <= new Date()) {
      setError('Please select a valid future event date and time.');
      return;
    }

    const ticketPrice = Number(form.ticketPrice);
    const totalSeats = Number(form.totalSeats);

    if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
      setError('Ticket price must be zero or greater.');
      return;
    }

    if (!Number.isInteger(totalSeats) || totalSeats < 1) {
      setError('Total seats must be a positive whole number.');
      return;
    }

    const payload = {
      eventCode: form.eventCode.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      category: form.category.trim(),
      venue: form.venue.trim(),
      eventDate: eventDate.toISOString(),
      ticketPrice,
      posterUrl: form.posterUrl.trim() || null,
      totalSeats,
    };

    try {
      setSubmitting(true);

      if (id) {
        await updateEvent(id, payload);
      } else {
        await createEvent(payload);
      }

      navigate('/admin/events');
    } catch (err) {
      console.error(err);
      setError(
        'Unable to save the event. Check the event details and try again. The event code may already exist.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <Loading message="Loading event details..." />;
  }

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <Link
          to="/admin/events"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-brand"
        >
          <ArrowLeft size={17} />
          Back to Manage Events
        </Link>

        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-7">
            <p className="text-sm font-medium text-brand">
              Administration
            </p>
            <h1 className="mt-2 text-2xl font-bold text-text-primary">
              {isEditing ? 'Edit Event' : 'Create New Event'}
            </h1>
            <p className="mt-2 text-sm text-text-secondary">
              Enter the event details below.
            </p>
          </div>

          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="eventCode" className="mb-2 block text-sm font-medium">
                Event Code
              </label>
              <input
                id="eventCode"
                name="eventCode"
                value={form.eventCode}
                onChange={handleChange}
                required
                disabled={isEditing}
                placeholder="EVT-001"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand disabled:bg-gray-100"
              />
              {isEditing && (
                <p className="mt-1 text-xs text-text-secondary">
                  Event code cannot be changed while editing.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="name" className="mb-2 block text-sm font-medium">
                Event Name
              </label>
              <input
                id="name"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                maxLength={150}
                placeholder="Enter event name"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="description" className="mb-2 block text-sm font-medium">
                Description
              </label>
              <textarea
                id="description"
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={4}
                placeholder="Describe the event"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="category" className="mb-2 block text-sm font-medium">
                  Category
                </label>
                <input
                  id="category"
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  required
                  placeholder="Technology, Music, Sports..."
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="venue" className="mb-2 block text-sm font-medium">
                  Venue
                </label>
                <input
                  id="venue"
                  name="venue"
                  value={form.venue}
                  onChange={handleChange}
                  required
                  placeholder="Enter venue"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
                />
              </div>
            </div>

            <div>
              <label htmlFor="eventDate" className="mb-2 block text-sm font-medium">
                Event Date and Time
              </label>
              <input
                id="eventDate"
                name="eventDate"
                type="datetime-local"
                value={form.eventDate}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="ticketPrice" className="mb-2 block text-sm font-medium">
                  Ticket Price (₹)
                </label>
                <input
                  id="ticketPrice"
                  name="ticketPrice"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.ticketPrice}
                  onChange={handleChange}
                  required
                  placeholder="500"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="totalSeats" className="mb-2 block text-sm font-medium">
                  Total Seats
                </label>
                <input
                  id="totalSeats"
                  name="totalSeats"
                  type="number"
                  min="1"
                  step="1"
                  value={form.totalSeats}
                  onChange={handleChange}
                  required
                  placeholder="100"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
                />
              </div>
            </div>

            <div>
              <label htmlFor="posterUrl" className="mb-2 block text-sm font-medium">
                Poster Image URL
              </label>
              <input
                id="posterUrl"
                name="posterUrl"
                type="url"
                value={form.posterUrl}
                onChange={handleChange}
                placeholder="https://example.com/poster.jpg"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-brand"
              />
            </div>

            <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:justify-end">
              <Link
                to="/admin/events"
                className="rounded-lg border border-gray-300 px-5 py-3 text-center text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Event'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
