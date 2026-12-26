import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/axios.js';

function formatIST(dateString) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

export default function MovieDetails() {
  const { id } = useParams();
  const [movie, setMovie] = useState(null);
  const [shows, setShows] = useState([]);
  const [city, setCity] = useState('');
  const [date, setDate] = useState('');
  const [loadingMovie, setLoadingMovie] = useState(true);
  const [loadingShows, setLoadingShows] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchMovie() {
      setLoadingMovie(true);
      setError('');

      try {
        const { data } = await api.get(`/movies/${id}`);
        setMovie(data.movie);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load movie');
      } finally {
        setLoadingMovie(false);
      }
    }

    fetchMovie();
  }, [id]);

  useEffect(() => {
    async function fetchShows() {
      setLoadingShows(true);

      try {
        const params = {};
        if (city.trim()) params.city = city.trim();
        if (date) params.date = date;

        const { data } = await api.get(`/movies/${id}/shows`, { params });
        setShows(data.shows);
      } catch {
        setShows([]);
      } finally {
        setLoadingShows(false);
      }
    }

    fetchShows();
  }, [id, city, date]);

  if (loadingMovie) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading movie details...
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error || 'Movie not found'}
        </div>
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-8">
      <Link to="/movies" className="text-sm text-indigo-400 hover:underline">
        &larr; Back to Movies
      </Link>

      <div className="mt-4 grid gap-6 rounded-lg border border-slate-800 bg-slate-900 p-6 md:grid-cols-3">
        <img
          src={
            movie.posterUrl ||
            `https://placehold.co/300x450?text=${encodeURIComponent(movie.title)}`
          }
          alt={movie.title}
          className="h-80 w-full rounded-md object-cover"
        />

        <div className="space-y-3 md:col-span-2">
          <h1 className="text-3xl font-bold text-white">{movie.title}</h1>
          <div className="flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="rounded bg-slate-800 px-2.5 py-1">{movie.genre}</span>
            <span className="rounded bg-slate-800 px-2.5 py-1">
              {movie.language}
            </span>
            <span className="rounded bg-slate-800 px-2.5 py-1">
              {movie.duration} mins
            </span>
          </div>
          <p className="pt-2 text-sm leading-relaxed text-slate-300">
            {movie.description}
          </p>
        </div>
      </div>

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-white">
            Upcoming Shows (IST)
          </h2>

          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Filter by city..."
              className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none focus:border-indigo-500"
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none focus:border-indigo-500"
            />
            {(city || date) && (
              <button
                onClick={() => {
                  setCity('');
                  setDate('');
                }}
                className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loadingShows ? (
          <p className="mt-6 text-sm text-slate-400">Loading shows...</p>
        ) : shows.length === 0 ? (
          <p className="mt-6 text-sm text-slate-400">
            No upcoming shows found for the selected filters.
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shows.map((show) => (
              <Link
                key={show._id}
                to={`/shows/${show._id}`}
                className="rounded-lg border border-slate-800 bg-slate-900 p-4 transition hover:border-indigo-500"
              >
                <p className="font-medium text-white">
                  {show.venue?.name || 'Venue'}
                </p>
                <p className="text-xs text-slate-400">{show.venue?.city}</p>
                <p className="mt-3 text-sm font-semibold text-indigo-300">
                  {formatIST(show.startTime)} IST
                </p>
                <p className="mt-1 text-sm text-slate-300">₹{show.price}</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
