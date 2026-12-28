import { useEffect, useState } from 'react';
import api from '../api/axios.js';

export default function Admin() {
  const [movies, setMovies] = useState([]);
  const [venues, setVenues] = useState([]);
  const [organizerRequests, setOrganizerRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingMovieId, setEditingMovieId] = useState(null);

  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    genre: '',
    language: '',
    duration: '',
    posterUrl: '',
  });

  const [venueForm, setVenueForm] = useState({
    name: '',
    city: '',
    rows: '',
    seatsPerRow: '',
  });

  const [showForm, setShowForm] = useState({
    movie: '',
    venue: '',
    startTime: '',
    price: '',
  });

  async function loadData() {
    setLoading(true);
    try {
      const [moviesRes, venuesRes, reqRes] = await Promise.all([
        api.get('/movies', { params: { limit: 50 } }),
        api.get('/venues'),
        api.get('/auth/organizer-requests'),
      ]);
      setMovies(moviesRes.data.movies);
      setVenues(venuesRes.data.venues);
      setOrganizerRequests(reqRes.data.requests);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function startEditMovie(movie) {
    setError('');
    setMessage('');
    setEditingMovieId(movie._id);
    setMovieForm({
      title: movie.title || '',
      description: movie.description || '',
      genre: movie.genre || '',
      language: movie.language || '',
      duration: String(movie.duration || ''),
      posterUrl: movie.posterUrl || '',
    });
  }

  function cancelEditMovie() {
    setEditingMovieId(null);
    setMovieForm({
      title: '',
      description: '',
      genre: '',
      language: '',
      duration: '',
      posterUrl: '',
    });
  }

  async function handleSaveMovie(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const payload = {
        ...movieForm,
        duration: Number(movieForm.duration),
      };

      if (editingMovieId) {
        await api.put(`/movies/${editingMovieId}`, payload);
        setMessage('Movie updated successfully');
      } else {
        await api.post('/movies', payload);
        setMessage('Movie added successfully');
      }

      cancelEditMovie();
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          (editingMovieId ? 'Failed to update movie' : 'Failed to add movie')
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddVenue(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      await api.post('/venues', {
        ...venueForm,
        rows: Number(venueForm.rows),
        seatsPerRow: Number(venueForm.seatsPerRow),
      });
      setVenueForm({ name: '', city: '', rows: '', seatsPerRow: '' });
      setMessage('Venue added successfully');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add venue');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddShow(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      await api.post('/shows', {
        ...showForm,
        price: Number(showForm.price),
      });
      setShowForm({ movie: '', venue: '', startTime: '', price: '' });
      setMessage('Show added successfully');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add show');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteMovie(movieId) {
    setError('');
    setMessage('');

    try {
      await api.delete(`/movies/${movieId}`);
      setMessage('Movie deleted');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete movie');
    }
  }

  async function handleReviewRequest(userId, action) {
    setError('');
    setMessage('');

    try {
      await api.post(`/auth/organizer-requests/${userId}`, { action });
      setMessage(`Organizer request ${action}d`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update request');
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>

      {error && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSaveMovie}
          className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold text-white">
            {editingMovieId ? 'Edit Movie' : 'Add Movie'}
          </h2>
          <input
            type="text"
            required
            placeholder="Title"
            value={movieForm.title}
            onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <textarea
            required
            placeholder="Description"
            rows={2}
            value={movieForm.description}
            onChange={(e) =>
              setMovieForm({ ...movieForm, description: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            required
            placeholder="Genre (e.g. Action)"
            value={movieForm.genre}
            onChange={(e) => setMovieForm({ ...movieForm, genre: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            required
            placeholder="Language (e.g. Hindi)"
            value={movieForm.language}
            onChange={(e) =>
              setMovieForm({ ...movieForm, language: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="number"
            required
            min={1}
            placeholder="Duration (minutes)"
            value={movieForm.duration}
            onChange={(e) =>
              setMovieForm({ ...movieForm, duration: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="url"
            placeholder="Poster URL (optional)"
            value={movieForm.posterUrl}
            onChange={(e) =>
              setMovieForm({ ...movieForm, posterUrl: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {editingMovieId ? 'Update Movie' : 'Add Movie'}
            </button>
            {editingMovieId && (
              <button
                type="button"
                onClick={cancelEditMovie}
                className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <form
          onSubmit={handleAddVenue}
          className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold text-white">Add Venue</h2>
          <input
            type="text"
            required
            placeholder="Venue Name"
            value={venueForm.name}
            onChange={(e) => setVenueForm({ ...venueForm, name: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            required
            placeholder="City"
            value={venueForm.city}
            onChange={(e) => setVenueForm({ ...venueForm, city: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="number"
            required
            min={1}
            placeholder="Rows"
            value={venueForm.rows}
            onChange={(e) => setVenueForm({ ...venueForm, rows: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="number"
            required
            min={1}
            placeholder="Seats per row"
            value={venueForm.seatsPerRow}
            onChange={(e) =>
              setVenueForm({ ...venueForm, seatsPerRow: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            Add Venue
          </button>
        </form>

        <form
          onSubmit={handleAddShow}
          className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold text-white">Add Show (IST)</h2>
          <select
            required
            value={showForm.movie}
            onChange={(e) => setShowForm({ ...showForm, movie: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Select Movie</option>
            {movies.map((m) => (
              <option key={m._id} value={m._id}>
                {m.title}
              </option>
            ))}
          </select>
          <select
            required
            value={showForm.venue}
            onChange={(e) => setShowForm({ ...showForm, venue: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Select Venue</option>
            {venues.map((v) => (
              <option key={v._id} value={v._id}>
                {v.name} ({v.city})
              </option>
            ))}
          </select>
          <input
            type="datetime-local"
            required
            value={showForm.startTime}
            onChange={(e) =>
              setShowForm({ ...showForm, startTime: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="number"
            required
            min={0}
            placeholder="Price (₹)"
            value={showForm.price}
            onChange={(e) => setShowForm({ ...showForm, price: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            Add Show
          </button>
        </form>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-lg font-semibold text-white">
          Organizer Access Requests
        </h2>
        {organizerRequests.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No pending requests.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-800">
            {organizerRequests.map((u) => (
              <li
                key={u._id}
                className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-white">{u.name}</p>
                  <p className="text-xs text-slate-400">{u.email}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleReviewRequest(u._id, 'approve')}
                    className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleReviewRequest(u._id, 'reject')}
                    className="rounded-md bg-red-600/20 px-3 py-1 text-xs font-medium text-red-300 hover:bg-red-600/30"
                  >
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-lg font-semibold text-white">Manage Movies</h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-400">Loading movies...</p>
        ) : movies.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">No movies yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-800">
            {movies.map((m) => (
              <li
                key={m._id}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-white">{m.title}</p>
                  <p className="text-xs text-slate-400">
                    {m.genre} • {m.language} • {m.duration} mins
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => startEditMovie(m)}
                    className="rounded-md bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteMovie(m._id)}
                    className="rounded-md bg-red-600/20 px-3 py-1 text-xs font-medium text-red-300 hover:bg-red-600/30"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
