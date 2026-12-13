
import { Menu, Ticket, UserCircle, X, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `transition hover:text-brand ${
      isActive ? 'font-semibold text-brand' : 'text-gray-600'
    }`;

  function handleLogout() {
    logout();
    setMenuOpen(false);
    navigate('/');
  }

  return (
    <header className="sticky top-0 z-50 border-b border-gray-100 bg-white">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6">
        <Link
          to="/"
          className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand"
        >
          <Ticket size={25} />
          BookYourEvents
        </Link>

        <nav className="hidden items-center gap-8 text-sm md:flex">
          <NavLink to="/" end className={linkClass}>Explore</NavLink>

          {user && (
            <>
              <NavLink to="/my-bookings" className={linkClass}>My Bookings</NavLink>
              <NavLink to="/profile" className={linkClass}>My Profile</NavLink>
              {isAdmin && (
                <NavLink to="/admin" className={linkClass}>Admin</NavLink>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-gray-600 hover:text-brand"
              >
                <LogOut size={17} />
                Sign out
              </button>
            </>
          )}

          {!user && (
            <Link
              to="/login"
              className="flex items-center gap-2 rounded-xl bg-brand px-5 py-3 font-semibold text-white transition hover:bg-brand-dark"
            >
              <UserCircle size={18} />
              Sign in
            </Link>
          )}
        </nav>

        <button
          type="button"
          className="md:hidden"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Toggle navigation"
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="flex flex-col gap-4 border-t border-gray-100 bg-white px-6 py-5 text-sm md:hidden">
          <Link to="/" onClick={() => setMenuOpen(false)}>Explore</Link>

          {user ? (
            <>
              <Link to="/bookings" onClick={() => setMenuOpen(false)}>My Bookings</Link>
              <Link to="/profile" onClick={() => setMenuOpen(false)}>My Profile</Link>
              {isAdmin && (
                <Link to="/admin" onClick={() => setMenuOpen(false)}>Admin</Link>
              )}
              <button onClick={handleLogout} className="text-left text-brand">
                Sign out
              </button>
            </>
          ) : (
            <Link to="/login" onClick={() => setMenuOpen(false)}>Sign in</Link>
          )}
        </nav>
      )}
    </header>
  );
}
