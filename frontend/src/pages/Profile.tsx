
import { Link, useNavigate } from 'react-router-dom';
import { UserRound, Mail, Phone, MapPin } from 'lucide-react';

import { useAuth } from '../context/useAuth';

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return (
      <main className="min-h-screen bg-page px-4 py-16 text-center">
        <h1 className="text-xl font-bold">Profile unavailable</h1>
        <Link to="/login" className="mt-4 inline-block text-brand">
          Sign in
        </Link>
      </main>
    );
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-medium text-brand">Your account</p>
        <h1 className="mt-2 text-3xl font-bold">My Profile</h1>

        <section className="mt-7 rounded-2xl bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-4 border-b border-gray-100 pb-6">
            <div className="rounded-full bg-red-50 p-4 text-brand">
              <UserRound size={32} />
            </div>

            <div>
              <h2 className="text-xl font-bold">{user.name}</h2>
              <p className="mt-1 text-sm text-gray-500">{user.role}</p>
            </div>
          </div>

          <div className="space-y-6 pt-6">
            <div className="flex items-start gap-3">
              <Mail className="mt-1 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-500">Email address</p>
                <p className="mt-1 font-medium">{user.email}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="mt-1 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-500">Phone number</p>
                <p className="mt-1 font-medium">
                  {user.phoneNumber || 'Not provided'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="mt-1 text-gray-400" size={19} />
              <div>
                <p className="text-xs text-gray-500">Address</p>
                <p className="mt-1 font-medium">
                  {user.address || 'Not provided'}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs text-gray-500">Member since</p>
              <p className="mt-1 font-medium">
                {new Date(user.createdAt).toLocaleDateString('en-IN', {
                  dateStyle: 'long',
                  timeZone: 'Asia/Kolkata',
                })}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 border-t border-gray-100 pt-6 sm:flex-row">
            <Link
              to="/my-bookings"
              className="flex-1 rounded-lg bg-brand px-5 py-3 text-center text-sm font-semibold text-white hover:bg-brand-dark"
            >
              View My Bookings
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 rounded-lg border border-gray-300 px-5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Sign Out
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
