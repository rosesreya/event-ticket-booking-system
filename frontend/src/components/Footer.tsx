
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-gray-100 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-6 py-8 md:flex-row md:items-center">
        <div>
          <Link to="/" className="text-xl font-extrabold text-brand">
            BookYourEvents
          </Link>
          <p className="mt-1 text-sm text-gray-500">
            Discover events. Book experiences. Make memories.
          </p>
        </div>

        <p className="text-sm text-gray-400">
          © {new Date().getFullYear()} BookYourEvents. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
