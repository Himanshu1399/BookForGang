import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios.js';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function formatIST(dateString) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

function formatCountdown(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const STATUS_STYLES = {
  confirmed: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  cancelled: 'border-slate-600 bg-slate-800 text-slate-300',
  cancelling: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  expired: 'border-slate-600 bg-slate-800 text-slate-400',
  failed: 'border-red-500/40 bg-red-500/10 text-red-300',
  refund_required: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  pending: 'border-slate-700 bg-slate-800 text-slate-300',
  processing: 'border-slate-700 bg-slate-800 text-slate-300',
};

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function fetchBookings() {
    setLoading(true);
    setError('');

    try {
      const { data } = await api.get('/bookings/my');
      setBookings(data.bookings);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBookings();
  }, []);

  useEffect(() => {
    const hasPending = bookings.some(
      (b) => b.status === 'pending' && b.expiresAt
    );
    if (!hasPending) return;

    const timerId = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timerId);
  }, [bookings]);

  async function handleCancel(bookingId) {
    setError('');
    setMessage('');
    setCancellingId(bookingId);

    try {
      await api.post(`/bookings/${bookingId}/cancel`);
      setMessage('Booking cancelled and refund initiated.');
      await fetchBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Cancellation failed. Please retry.');
    } finally {
      setCancellingId(null);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading your bookings...
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold text-white">My Bookings</h1>

      {error && (
        <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="mt-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      {bookings.length === 0 ? (
        <div className="mt-8 rounded-lg border border-slate-800 bg-slate-900 p-8 text-center">
          <p className="text-slate-400">You have no bookings yet.</p>
          <Link
            to="/movies"
            className="mt-4 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Browse Movies
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {bookings.map((b) => {
            const canCancel =
              b.status === 'confirmed' &&
              b.show?.startTime &&
              new Date(b.show.startTime).getTime() - Date.now() >= TWO_HOURS_MS;

            const badgeStyle =
              STATUS_STYLES[b.status] || STATUS_STYLES.pending;

            const secondsLeft =
              b.status === 'pending' && b.expiresAt
                ? Math.max(0, Math.ceil((new Date(b.expiresAt).getTime() - now) / 1000))
                : 0;

            return (
              <div
                key={b._id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900 p-5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-white">
                      {b.show?.movie?.title || 'Movie'}
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${badgeStyle}`}
                    >
                      {b.status.replace('_', ' ')}
                    </span>
                    {b.gangInviteCode && (
                      <span className="rounded-full border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-semibold uppercase text-indigo-300">
                        Gang
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-400">
                    {b.show?.venue?.name} ({b.show?.venue?.city}) &bull;{' '}
                    <span className="text-indigo-300">
                      {b.show?.startTime ? formatIST(b.show.startTime) : ''} IST
                    </span>
                  </p>
                  <p className="text-sm text-slate-300">
                    Seats: <span className="font-medium text-white">{b.seats.join(', ')}</span>{' '}
                    &bull; ₹{b.amount}
                  </p>
                  {b.status === 'pending' && secondsLeft > 0 && (
                    <p className="text-xs font-medium text-amber-300">
                      Complete payment within {formatCountdown(secondsLeft)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {b.gangInviteCode && (
                    <Link
                      to={`/gang/${b.gangInviteCode}`}
                      className="rounded-md border border-indigo-500/40 px-3.5 py-2 text-xs font-medium text-indigo-300 hover:bg-indigo-500/10"
                    >
                      View Gang
                    </Link>
                  )}
                  {b.status === 'pending' && (secondsLeft > 0 || !b.expiresAt) && (
                    b.checkoutUrl ? (
                      <a
                        href={b.checkoutUrl}
                        className="rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                      >
                        Complete payment
                      </a>
                    ) : (
                      <Link
                        to={`/checkout/${b._id}`}
                        className="rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                      >
                        Complete payment
                      </Link>
                    )
                  )}
                  {b.status === 'confirmed' && (
                    <Link
                      to={`/tickets/${b._id}`}
                      className="rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      View Ticket
                    </Link>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      disabled={cancellingId === b._id}
                      onClick={() => handleCancel(b._id)}
                      className="rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {cancellingId === b._id ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
