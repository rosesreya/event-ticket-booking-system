
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Search, SlidersHorizontal } from 'lucide-react';
import EventCard from '../components/EventCard';
import Loading from '../components/Loading';
import { getEvents } from '../services/eventService';
import type { Event, EventFilters } from '../types/event';

export default function ExploreEvents() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const loadEvents = useCallback(async (filters: EventFilters = {}) => {
    try {
      setLoading(true);
      setError('');
      setEvents(await getEvents(filters));
    } catch (error) {
      console.error(error);
      setError('Unable to load events. Please check your connection.');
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
    .catch((err) => {
      console.error(err);

      if (!cancelled) {
        setError('Unable to load events. Please check your connection.');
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

  function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const filters: EventFilters = {};

    if (search.trim()) filters.q = search.trim();
    if (category.trim()) filters.category = category.trim();

    if (fromDate) {
      filters.fromDate = new Date(`${fromDate}T00:00:00`).toISOString();
    }

    if (toDate) {
      filters.toDate = new Date(`${toDate}T23:59:59.999`).toISOString();
    }

    if (minPrice !== '') filters.minPrice = Number(minPrice);
    if (maxPrice !== '') filters.maxPrice = Number(maxPrice);
    if (availableOnly) filters.availableOnly = true;

    void loadEvents(filters);
  }

  function clearFilters() {
    setSearch('');
    setCategory('');
    setFromDate('');
    setToDate('');
    setMinPrice('');
    setMaxPrice('');
    setAvailableOnly(false);
    void loadEvents();
  }

  return (
    <main className="mx-auto max-w-7xl px-6 py-12">
      <section className="mb-10">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-brand">
          Discover experiences
        </p>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Find your next unforgettable event.
        </h1>
        <p className="mt-4 max-w-xl leading-7 text-gray-500">
          Discover concerts, conferences and experiences worth looking forward to.
        </p>
      </section>

      <form
        onSubmit={handleSearch}
        className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
      >
        <label className="flex items-center gap-3 rounded-xl bg-gray-50 px-4 py-3">
          <Search size={19} className="text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events, venues or keywords..."
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            className="rounded-xl bg-gray-50 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand/30"
          />

          <label className="flex items-center gap-2 rounded-xl bg-gray-50 px-4 py-3 text-sm">
            <SlidersHorizontal size={17} className="text-gray-400" />
            <input
              type="number"
              min="0"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="Minimum price"
              className="w-full min-w-0 bg-transparent outline-none"
            />
          </label>

          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Maximum price"
            className="rounded-xl bg-gray-50 px-4 py-3 text-sm outline-none"
          />

          <label className="flex items-center gap-2 rounded-xl bg-gray-50 px-4 py-3 text-sm">
            <CalendarDays size={17} className="text-gray-400" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full min-w-0 bg-transparent outline-none"
            />
          </label>

          <label className="flex items-center gap-2 rounded-xl bg-gray-50 px-4 py-3 text-sm">
            <CalendarDays size={17} className="text-gray-400" />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full min-w-0 bg-transparent outline-none"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="accent-brand"
            />
            Only events with available seats
          </label>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold hover:bg-gray-50"
            >
              Clear filters
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand px-7 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Search events
            </button>
          </div>
        </div>
      </form>

      <section className="mt-12">
        <div className="mb-6">
          <h2 className="text-2xl font-bold">Upcoming events</h2>
          {!loading && !error && (
            <p className="mt-1 text-sm text-gray-500">
              {events.length} events found
            </p>
          )}
        </div>

        {loading ? (
          <Loading message="Finding events for you..." />
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            {error}
            <button
              onClick={() => void loadEvents()}
              className="ml-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
            <CalendarDays size={36} className="mx-auto text-gray-400" />
            <h3 className="mt-4 text-lg font-semibold">No events found</h3>
            <p className="mt-2 text-sm text-gray-500">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
