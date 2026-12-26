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

const STATUS_STYLES = {
  confirmed: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  failed: 'border-red-500/40 bg-red-500/10 text-red-300',
  refund_required: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  pending: 'border-slate-700 bg-slate-800 text-slate-300',
  processing: 'border-slate-700 bg-slate-800 text-slate-300',
};

export default function BookingResult() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchBooking() {
      setLoading(true);
      setError('');

      try {
        const { data } = await api.get(`/bookings/${bookingId}`);
        if (data.booking.status === 'pending' && data.paymentMode === 'turrantpe') {
          const statusRes = await api.get(`/payments/turrantpe/${bookingId}/status`);
          setBooking(statusRes.data.booking);
        } else {
          setBooking(data.booking);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load booking');
      } finally {
        setLoading(false);
      }
    }

    fetchBooking();
  }, [bookingId]);

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading booking result...
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error || 'Booking not found'}
        </div>
      </div>
    );
  }

  const badgeStyle =
    STATUS_STYLES[booking.status] || STATUS_STYLES.pending;

  return (
    <section className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-6">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-white">Booking Result</h1>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${badgeStyle}`}
          >
            {booking.status.replace('_', ' ')}
          </span>
        </div>

        <dl className="mt-6 space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-400">Booking ID</dt>
            <dd className="font-mono text-xs text-slate-200">{booking._id}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Movie</dt>
            <dd className="font-medium text-white">
              {booking.show?.movie?.title || 'Movie'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Venue</dt>
            <dd className="text-white">
              {booking.show?.venue?.name} ({booking.show?.venue?.city})
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Show Time (IST)</dt>
            <dd className="text-indigo-300">
              {booking.show?.startTime ? formatIST(booking.show.startTime) : ''}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Seats</dt>
            <dd className="font-medium text-white">{booking.seats.join(', ')}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Amount</dt>
            <dd className="font-semibold text-white">₹{booking.amount}</dd>
          </div>
          {booking.paymentRef && (
            <div className="flex justify-between">
              <dt className="text-slate-400">Payment Ref</dt>
              <dd className="font-mono text-xs text-slate-300">
                {booking.paymentRef}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          {booking.status === 'confirmed' && (
            <Link
              to={`/tickets/${booking._id}`}
              className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
            >
              View Ticket
            </Link>
          )}
          <Link
            to="/my-bookings"
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            My Bookings
          </Link>
          <Link
            to="/movies"
            className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Browse Movies
          </Link>
          {booking.status !== 'confirmed' && booking.show?._id && (
            <Link
              to={`/shows/${booking.show._id}`}
              className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Try Again
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
