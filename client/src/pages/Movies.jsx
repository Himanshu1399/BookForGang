import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios.js';

const GENRES = ['Action', 'Comedy', 'Drama', 'Sci-Fi', 'Thriller', 'Horror'];
const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam'];

export default function Movies() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [movies, setMovies] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const search = searchParams.get('search') || '';
  const genre = searchParams.get('genre') || '';
  const language = searchParams.get('language') || '';
  const page = Number(searchParams.get('page')) || 1;

  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    async function fetchMovies() {
      setLoading(true);
      setError('');

      try {
        const params = { page, limit: 6 };
        if (search) params.search = search;
        if (genre) params.genre = genre;
        if (language) params.language = language;

        const { data } = await api.get('/movies', { params });
        setMovies(data.movies);
        setTotalPages(data.totalPages || 1);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load movies');
      } finally {
        setLoading(false);
      }
    }

    fetchMovies();
  }, [search, genre, language, page]);

  function updateFilters(updates) {
    const next = new URLSearchParams(searchParams);

    Object.entries(updates).forEach(([key, value]) => {
      if (value) {
        next.set(key, String(value));
      } else {
        next.delete(key);
      }
    });

    if (!('page' in updates)) {
      next.set('page', '1');
    }

    setSearchParams(next);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    updateFilters({ search: searchInput.trim() });
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-white">Movies</h1>

      <form
        onSubmit={handleSearchSubmit}
        className="mt-4 grid gap-3 sm:grid-cols-4"
      >
        <div className="flex gap-2 sm:col-span-2">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by title..."
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Search
          </button>
        </div>

        <select
          value={genre}
          onChange={(e) => updateFilters({ genre: e.target.value })}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
        >
          <option value="">All Genres</option>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select
          value={language}
          onChange={(e) => updateFilters({ language: e.target.value })}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
        >
          <option value="">All Languages</option>
          {LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </form>

      {loading && (
        <p className="mt-10 text-center text-slate-400">Loading movies...</p>
      )}

      {!loading && error && (
        <div className="mt-6 rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && movies.length === 0 && (
        <p className="mt-10 text-center text-slate-400">
          No movies found matching your filters.
        </p>
      )}

      {!loading && !error && movies.length > 0 && (
        <>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {movies.map((movie) => (
              <Link
                key={movie._id}
                to={`/movies/${movie._id}`}
                className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900 transition hover:border-indigo-500"
              >
                <img
                  src={
                    movie.posterUrl ||
                    `https://placehold.co/300x450?text=${encodeURIComponent(movie.title)}`
                  }
                  alt={movie.title}
                  className="h-64 w-full object-cover"
                />
                <div className="p-4">
                  <h2 className="text-lg font-semibold text-white">
                    {movie.title}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-300">
                    <span className="rounded bg-slate-800 px-2 py-0.5">
                      {movie.genre}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5">
                      {movie.language}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-8 flex items-center justify-center gap-4 text-sm">
            <button
              onClick={() => updateFilters({ page: page - 1 })}
              disabled={page <= 1}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-slate-400">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => updateFilters({ page: page + 1 })}
              disabled={page >= totalPages}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
