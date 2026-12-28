import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <nav className="border-b border-slate-800 bg-slate-900">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="text-lg font-bold text-white">
            BookForGang
          </Link>
          <Link to="/movies" className="text-sm text-slate-300 hover:text-white">
            Movies
          </Link>
        </div>

        {!loading && (
          <div className="flex items-center gap-4 text-sm">
            {user ? (
              <>
                {(user.role === 'organizer' || user.role === 'admin') && (
                  <Link to="/organizer" className="text-emerald-400 hover:text-emerald-300">
                    Organizer
                  </Link>
                )}
                {user.role === 'admin' && (
                  <Link to="/admin" className="text-indigo-400 hover:text-indigo-300">
                    Admin
                  </Link>
                )}
                <Link to="/my-bookings" className="text-slate-300 hover:text-white">
                  My Bookings
                </Link>
                <Link to="/profile" className="text-slate-300 hover:text-white">
                  {user.name}
                </Link>
                <button
                  onClick={handleLogout}
                  className="rounded-md bg-slate-800 px-3 py-1.5 font-medium text-white hover:bg-slate-700"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-slate-300 hover:text-white">
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
