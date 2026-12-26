import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Home() {
  const { user, loading } = useAuth();

  return (
    <section className="mx-auto max-w-2xl px-4 py-16 text-center">
      <h1 className="text-3xl font-bold text-white sm:text-4xl">
        Welcome to BookForGang
      </h1>
      <p className="mt-3 text-slate-400">
        Book events, shows, and experiences together with your gang.
      </p>

      {!loading && (
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link
            to="/movies"
            className="rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Browse Movies
          </Link>
          {user ? (
            <Link
              to="/profile"
              className="rounded-md border border-slate-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Go to Profile
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-md border border-slate-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-md border border-slate-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                Create Account
              </Link>
            </>
          )}
        </div>
      )}
    </section>
  );
}
