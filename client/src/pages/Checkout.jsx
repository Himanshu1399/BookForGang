import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios.js';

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

export default function Checkout() {
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [paymentMode, setPaymentMode] = useState('mock');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchBooking() {
      setLoading(true);
      setError('');

      try {
        const { data } = await api.get(`/bookings/${bookingId}`);
        if (data.booking.status !== 'pending') {
          navigate(`/bookings/${bookingId}`, { replace: true });
          return;
        }
        setBooking(data.booking);
        setExpiresAt(data.expiresAt);
        setPaymentMode(data.paymentMode || 'mock');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load booking');
      } finally {
        setLoading(false);
      }
    }

    fetchBooking();
  }, [bookingId, navigate]);

  useEffect(() => {
    if (!expiresAt) {
      setSecondsLeft(0);
      return;
    }

    const updateTimer = () => {
      const diff = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000);
      if (diff <= 0) {
        setSecondsLeft(0);
        return false;
      }
      setSecondsLeft(diff);
      return true;
    };

    if (!updateTimer()) return;

    const timerId = setInterval(() => {
      if (!updateTimer()) {
        clearInterval(timerId);
      }
    }, 1000);

    return () => clearInterval(timerId);
  }, [expiresAt]);

  async function handleMockPayment(result) {
    setError('');
    setSubmitting(true);

    try {
      await api.post(`/payments/mock/${bookingId}`, { result });
      navigate(`/bookings/${bookingId}`, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Payment failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTurrantPePayment() {
    setError('');
    setSubmitting(true);

    try {
      const { data } = await api.post(`/payments/turrantpe/${bookingId}`);
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start TurrantPe payment');
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading checkout...
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error || 'Booking not found'}
        </div>
      </div>
    );
  }

  const isExpired = !expiresAt || secondsLeft <= 0;

  return (
    <section className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-6">
        <h1 className="text-2xl font-bold text-white">Checkout</h1>

        {error && (
          <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <dl className="mt-6 space-y-3 text-sm">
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
          <div className="flex justify-between border-t border-slate-800 pt-3 text-base font-bold">
            <dt className="text-slate-200">Total Amount</dt>
            <dd className="text-white">₹{booking.amount}</dd>
          </div>
        </dl>

        <div className="mt-5 rounded-md border border-slate-800 bg-slate-950 p-3 text-center text-sm">
          {isExpired ? (
            <p className="text-red-300">
              Your seat hold has expired.{' '}
              <Link
                to={`/shows/${booking.show?._id}`}
                className="text-indigo-400 underline"
              >
                Select seats again
              </Link>
            </p>
          ) : (
            <p className="text-amber-300">
              Complete payment within{' '}
              <span className="font-mono font-bold">
                {formatCountdown(secondsLeft)}
              </span>
            </p>
          )}
        </div>

        {paymentMode === 'turrantpe' ? (
          <button
            type="button"
            disabled={submitting || isExpired}
            onClick={handleTurrantPePayment}
            className="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Redirecting to TurrantPe...' : 'Pay with TurrantPe'}
          </button>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={submitting || isExpired}
              onClick={() => handleMockPayment('success')}
              className="rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Processing...' : 'Pay (success)'}
            </button>
            <button
              type="button"
              disabled={submitting || isExpired}
              onClick={() => handleMockPayment('failure')}
              className="rounded-md bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Processing...' : 'Pay (fail)'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
