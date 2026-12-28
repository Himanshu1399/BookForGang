import { useEffect, useState } from 'react';
import api from '../api/axios.js';

function formatIST(dateString) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

function toISTInput(dateString) {
  const istMs = new Date(dateString).getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 16);
}

export default function Organizer() {
  const [venues, setVenues] = useState([]);
  const [shows, setShows] = useState([]);
  const [movies, setMovies] = useState([]);
  const [summary, setSummary] = useState({
    venuesCount: 0,
    showsCount: 0,
    seatsSold: 0,
    revenue: 0,
  });

  const [editingVenueId, setEditingVenueId] = useState(null);
  const [editingShowId, setEditingShowId] = useState(null);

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

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadDashboard() {
    setLoading(true);
    try {
      const [dashRes, moviesRes] = await Promise.all([
        api.get('/organizer/dashboard'),
        api.get('/movies', { params: { limit: 50 } }),
      ]);
      setVenues(dashRes.data.venues);
      setShows(dashRes.data.shows);
      setSummary(dashRes.data.summary);
      setMovies(moviesRes.data.movies);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load organizer dashboard');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  function resetVenueForm() {
    setEditingVenueId(null);
    setVenueForm({ name: '', city: '', rows: '', seatsPerRow: '' });
  }

  function resetShowForm() {
    setEditingShowId(null);
    setShowForm({ movie: '', venue: '', startTime: '', price: '' });
  }

  async function handleSaveVenue(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const payload = {
        ...venueForm,
        rows: Number(venueForm.rows),
        seatsPerRow: Number(venueForm.seatsPerRow),
      };

      if (editingVenueId) {
        await api.put(`/venues/${editingVenueId}`, payload);
        setMessage('Venue updated');
      } else {
        await api.post('/venues', payload);
        setMessage('Venue created');
      }

      resetVenueForm();
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save venue');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteVenue(venueId) {
    setError('');
    setMessage('');
    try {
      await api.delete(`/venues/${venueId}`);
      setMessage('Venue deleted');
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete venue');
    }
  }

  async function handleSaveShow(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const payload = {
        ...showForm,
        price: Number(showForm.price),
      };

      if (editingShowId) {
        await api.put(`/shows/${editingShowId}`, payload);
        setMessage('Show updated');
      } else {
        await api.post('/shows', payload);
        setMessage('Show created');
      }

      resetShowForm();
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save show');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteShow(showId) {
    setError('');
    setMessage('');
    try {
      await api.delete(`/shows/${showId}`);
      setMessage('Show deleted');
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete show');
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <h1 className="text-2xl font-bold text-white">Organizer Dashboard</h1>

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

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">My Venues</p>
          <p className="mt-1 text-2xl font-bold text-white">{summary.venuesCount}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">My Shows</p>
          <p className="mt-1 text-2xl font-bold text-white">{summary.showsCount}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Seats Sold</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300">
            {summary.seatsSold}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Confirmed Revenue</p>
          <p className="mt-1 text-2xl font-bold text-indigo-300">
            ₹{summary.revenue}
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={handleSaveVenue}
          className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold text-white">
            {editingVenueId ? 'Edit Venue' : 'Add Venue'}
          </h2>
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
          <div className="grid grid-cols-2 gap-3">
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
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {editingVenueId ? 'Update Venue' : 'Add Venue'}
            </button>
            {editingVenueId && (
              <button
                type="button"
                onClick={resetVenueForm}
                className="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <form
          onSubmit={handleSaveShow}
          className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold text-white">
            {editingShowId ? 'Edit Show (IST)' : 'Add Show (IST)'}
          </h2>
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
            <option value="">Select My Venue</option>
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
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {editingShowId ? 'Update Show' : 'Add Show'}
            </button>
            {editingShowId && (
              <button
                type="button"
                onClick={resetShowForm}
                className="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-lg font-semibold text-white">My Venues</h2>
        {loading ? (
          <p className="mt-3 text-sm text-slate-400">Loading...</p>
        ) : venues.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No venues yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-800">
            {venues.map((v) => (
              <li
                key={v._id}
                className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-white">
                    {v.name} ({v.city})
                  </p>
                  <p className="text-xs text-slate-400">
                    {v.rows} rows &times; {v.seatsPerRow} seats
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setEditingVenueId(v._id);
                      setVenueForm({
                        name: v.name,
                        city: v.city,
                        rows: String(v.rows),
                        seatsPerRow: String(v.seatsPerRow),
                      });
                    }}
                    className="rounded-md bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteVenue(v._id)}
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

      <div className="rounded-lg border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-lg font-semibold text-white">My Shows</h2>
        {loading ? (
          <p className="mt-3 text-sm text-slate-400">Loading...</p>
        ) : shows.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No shows yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-800">
            {shows.map((s) => (
              <li
                key={s._id}
                className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-white">
                    {s.movie?.title || 'Movie'} &bull; {s.venue?.name}
                  </p>
                  <p className="text-xs text-slate-400">
                    {formatIST(s.startTime)} IST &bull; ₹{s.price} &bull;{' '}
                    <span className="text-emerald-300">{s.seatsSold} sold</span>{' '}
                    &bull;{' '}
                    <span className="text-indigo-300">₹{s.revenue} rev</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setEditingShowId(s._id);
                      setShowForm({
                        movie: s.movie?._id || '',
                        venue: s.venue?._id || '',
                        startTime: toISTInput(s.startTime),
                        price: String(s.price),
                      });
                    }}
                    className="rounded-md bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteShow(s._id)}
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
