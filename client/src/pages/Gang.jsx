import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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

export default function Gang() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();

  const storageKey = `gang_pending_${inviteCode}`;

  const [gang, setGang] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [payerName, setPayerName] = useState('');
  const [shares, setShares] = useState(1);
  const [pendingReservation, setPendingReservation] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() > Date.now()) {
        return parsed;
      }
      localStorage.removeItem(storageKey);
      return null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fetchGang = useCallback(
    async (isInitial = false) => {
      if (isInitial) setLoading(true);
      try {
        const { data } = await api.get(`/gangs/${inviteCode}`);
        setGang(data.gang);
        if (data.gang.status !== 'active') {
          localStorage.removeItem(storageKey);
          setPendingReservation(null);
        }
      } catch (err) {
        if (isInitial) {
          setError(err.response?.data?.message || 'Failed to load gang');
        }
      } finally {
        if (isInitial) setLoading(false);
      }
    },
    [inviteCode]
  );

  useEffect(() => {
    fetchGang(true);
  }, [fetchGang]);

  const allPaid = Boolean(gang && gang.sharesLeft === 0);
  const isClosed = Boolean(
    gang && (gang.status === 'cancelled' || gang.status === 'expired' || allPaid)
  );

  // Refresh every 5 seconds while gang shares are still open.
  useEffect(() => {
    if (isClosed) return;

    const intervalId = setInterval(() => {
      fetchGang(false);
    }, 5000);

    return () => clearInterval(intervalId);
  }, [fetchGang, isClosed]);

  // Deadline countdown (stops when all shares are paid or gang closes).
  useEffect(() => {
    if (!gang?.expiresAt || isClosed) {
      setSecondsLeft(0);
      return;
    }

    const updateTimer = () => {
      const diff = Math.ceil(
        (new Date(gang.expiresAt).getTime() - Date.now()) / 1000
      );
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
        fetchGang(false);
      }
    }, 1000);

    return () => clearInterval(timerId);
  }, [gang?.expiresAt, isClosed, fetchGang]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy link');
    }
  }

  async function handlePaySubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const { data } = await api.post(`/gangs/${inviteCode}/pay`, {
        payerName: payerName.trim(),
        shares: Number(shares),
      });

      const reservation = {
        bookingId: data.booking._id,
        checkoutUrl: data.checkoutUrl || null,
        releaseSecret: data.releaseSecret || '',
        expiresAt: data.booking.paymentExpiresAt,
        payerName: data.booking.payerName,
        shares: data.booking.seats.length,
        amount: data.booking.amount,
      };
      localStorage.setItem(storageKey, JSON.stringify(reservation));
      setPendingReservation(reservation);

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start payment');
      await fetchGang(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMockPay(result) {
    if (!pendingReservation) return;
    setError('');
    setSubmitting(true);

    try {
      const { data } = await api.post(
        `/gangs/${inviteCode}/mock-pay/${pendingReservation.bookingId}`,
        { result }
      );
      localStorage.removeItem(storageKey);
      setPendingReservation(null);

      if (data.ticketKey) {
        navigate(`/gang/${inviteCode}/ticket?key=${data.ticketKey}`);
        return;
      }

      setMessage('Payment failed. Shares have been reopened.');
      await fetchGang(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Payment failed');
      localStorage.removeItem(storageKey);
      setPendingReservation(null);
      await fetchGang(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReleaseReservation() {
    if (!pendingReservation) return;
    setError('');
    setSubmitting(true);

    try {
      await api.post(
        `/gangs/${inviteCode}/release/${pendingReservation.bookingId}`,
        { releaseSecret: pendingReservation.releaseSecret }
      );
      localStorage.removeItem(storageKey);
      setPendingReservation(null);
      setMessage('Reservation released. Shares are open again.');
      await fetchGang(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not release reservation');
      localStorage.removeItem(storageKey);
      setPendingReservation(null);
      await fetchGang(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelGang() {
    setError('');
    setMessage('');
    setCancelling(true);

    try {
      await api.post(`/gangs/${inviteCode}/cancel`);
      setMessage('Gang booking cancelled and refunds processed.');
      await fetchGang(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Cancellation failed. Please retry.');
      await fetchGang(false);
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading gang booking...
      </div>
    );
  }

  if (!gang) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error || 'Gang not found'}
        </div>
      </div>
    );
  }

  const isExpired = gang.status === 'expired' || (!allPaid && secondsLeft <= 0);
  const canLeaderCancel =
    gang.isLeader &&
    (gang.status === 'active' || gang.status === 'cancelling') &&
    gang.show?.startTime &&
    new Date(gang.show.startTime).getTime() - Date.now() >= TWO_HOURS_MS;

  return (
    <section className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900 p-6">
        <div>
          <p className="text-xs font-semibold tracking-widest text-indigo-400 uppercase">
            Gang Split Pay &bull; {gang.inviteCode}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            {gang.show?.movie?.title || 'Movie'}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {gang.show?.venue?.name} ({gang.show?.venue?.city}) &bull;{' '}
            <span className="text-indigo-300">
              {gang.show?.startTime ? formatIST(gang.show.startTime) : ''} IST
            </span>
          </p>
          <p className="mt-2 text-sm text-slate-300">
            Seats: <span className="font-medium text-white">{gang.seats.join(', ')}</span>{' '}
            &bull; ₹{gang.pricePerShare} / share
          </p>
        </div>

        <div className="flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            {copied ? 'Copied!' : 'Copy invite link'}
          </button>
          {gang.status === 'cancelled' ? (
            <span className="text-xs font-semibold text-red-300">Cancelled</span>
          ) : allPaid ? (
            <span className="text-xs font-semibold text-emerald-300">
              All shares paid
            </span>
          ) : isExpired ? (
            <span className="text-xs font-semibold text-red-300">
              Deadline ended
            </span>
          ) : (
            <span className="text-xs font-medium text-amber-300">
              Deadline in {formatCountdown(secondsLeft)}
            </span>
          )}
        </div>
      </div>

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

      {gang.isLeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-4 text-sm">
          <span className="text-indigo-200">You are the gang leader.</span>
          <div className="flex flex-wrap gap-2">
            {gang.ticketKey && (
              <Link
                to={`/gang/${gang.inviteCode}/ticket?key=${gang.ticketKey}`}
                className="rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                View Group Ticket
              </Link>
            )}
            {canLeaderCancel && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelGang}
                className="rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
              >
                {cancelling
                  ? 'Cancelling...'
                  : gang.status === 'cancelling'
                    ? 'Retry Cancel & Refund'
                    : 'Cancel Gang Booking'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-lg font-semibold text-white">Share Progress</h2>
          <p className="mt-2 text-sm text-slate-300">
            Paid: <span className="font-bold text-emerald-300">{gang.sharesPaid}</span>{' '}
            &bull; Left:{' '}
            <span className="font-bold text-amber-300">{gang.sharesLeft}</span>
          </p>

          <div className="mt-4">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Payers
            </h3>
            {gang.payers.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No shares paid yet.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {gang.payers.map((p, idx) => (
                  <li key={idx} className="flex justify-between text-slate-300">
                    <span className="text-white">{p.payerName}</span>
                    <span>
                      {p.shares} {p.shares === 1 ? 'share' : 'shares'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-lg font-semibold text-white">Pay Your Share</h2>

          {pendingReservation && gang.status === 'active' && !isExpired ? (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-300">
                Reserved for{' '}
                <span className="font-semibold text-white">
                  {pendingReservation.payerName}
                </span>{' '}
                ({pendingReservation.shares}{' '}
                {pendingReservation.shares === 1 ? 'share' : 'shares'} — ₹
                {pendingReservation.amount})
              </p>

              {pendingReservation.checkoutUrl ? (
                <a
                  href={pendingReservation.checkoutUrl}
                  className="block w-full rounded-md bg-emerald-600 px-4 py-2 text-center text-sm font-medium text-white hover:bg-emerald-500"
                >
                  Complete payment
                </a>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleMockPay('success')}
                    className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Pay (success)
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleMockPay('failure')}
                    className="rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                  >
                    Pay (fail)
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleReleaseReservation}
                className="w-full rounded-md border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                Release reservation
              </button>
            </div>
          ) : gang.status !== 'active' || isExpired ? (
            <p className="mt-3 text-sm text-slate-400">
              {gang.status === 'cancelled'
                ? 'This gang booking was cancelled.'
                : 'The deadline for this gang has passed.'}
            </p>
          ) : allPaid ? (
            <p className="mt-3 text-sm text-emerald-300">
              All shares have been paid!
            </p>
          ) : gang.sharesAvailableNow === 0 ? (
            <p className="mt-3 text-sm text-amber-300">
              All remaining shares are currently reserved by another payer. Check
              back in a moment.
            </p>
          ) : (
            <form onSubmit={handlePaySubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="e.g. Rahul"
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Shares to Pay
                </label>
                <select
                  value={shares}
                  onChange={(e) => setShares(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                >
                  {Array.from(
                    { length: gang.sharesAvailableNow },
                    (_, i) => i + 1
                  ).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'share' : 'shares'} (₹{n * gang.pricePerShare})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {submitting
                  ? 'Reserving...'
                  : `Pay ₹${shares * gang.pricePerShare}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
