
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main className="flex min-h-[65vh] flex-col items-center justify-center px-6 text-center">
      <p className="text-7xl font-extrabold text-brand">404</p>
      <h1 className="mt-5 text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-gray-500">
        The page you're looking for doesn't exist.
      </p>
      <Link
        to="/"
        className="mt-7 rounded-xl bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark"
      >
        Back to home
      </Link>
    </main>
  );
}
