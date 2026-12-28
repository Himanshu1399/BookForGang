import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';

const MAX_SEATS = 6;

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

export default function SeatSelection() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [show, setShow] = useState(null);
  const [layout, setLayout] = useState({ rows: 0, seatsPerRow: 0 });
  const [unavailableSeats, setUnavailableSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [heldSeats, setHeldSeats] = useState([]);
  const [expiresAt, setExpiresAt] = useState(null);
  const [pendingBooking, setPendingBooking] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fetchSeats = useCallback(
    async (isInitial = false) => {
      if (isInitial) setLoading(true);
      try {
        const { data } = await api.get(`/shows/${showId}/seats`);
        setShow(data.show);
        setLayout(data.layout);
        setUnavailableSeats(data.unavailableSeats);
        setPendingBooking(data.pendingBooking || null);

        if (data.myHold) {
          setExpiresAt(data.myHold.expiresAt);
          setHeldSeats(data.myHold.seats);
          if (isInitial) {
            setSelectedSeats(data.myHold.seats);
          }
        } else if (isInitial) {
          setExpiresAt(null);
          setHeldSeats([]);
        }
      } catch (err) {
        if (isInitial) {
          setError(err.response?.data?.message || 'Failed to load seats');
        }
      } finally {
        if (isInitial) setLoading(false);
      }
    },
    [showId]
  );

  useEffect(() => {
    fetchSeats(true);
  }, [fetchSeats]);

  // Poll seat availability every 10 seconds so other users' holds/bookings appear.
  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchSeats(false);
    }, 10000);

    return () => clearInterval(intervalId);
  }, [fetchSeats]);

  // Drive the countdown from the server's expiresAt so it survives page refreshes.
  useEffect(() => {
    if (!expiresAt) {
      setSecondsLeft(0);
      return;
    }

    const updateTimer = () => {
      const diff = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000);
      if (diff <= 0) {
        setSecondsLeft(0);
        setExpiresAt(null);
        setHeldSeats([]);
        setSelectedSeats([]);
        setMessage('Your seat hold expired.');
        fetchSeats(false);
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
  }, [expiresAt, fetchSeats]);

  function toggleSeat(seatId) {
    if (unavailableSeats.includes(seatId)) return;

    setError('');
    setMessage('');

    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((s) => s !== seatId);
      }
      if (prev.length >= MAX_SEATS) {
        setError(`You can select up to ${MAX_SEATS} seats.`);
        return prev;
      }
      return [...prev, seatId];
    });
  }

  async function handleHoldSeats() {
    if (!user) {
      navigate('/login', { state: { from: `/shows/${showId}` } });
      return;
    }

    if (selectedSeats.length === 0) return;

    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const { data } = await api.post(`/shows/${showId}/hold`, {
        seats: selectedSeats,
      });
      setExpiresAt(data.expiresAt);
      setHeldSeats(data.seats);
      setMessage('Seats held! Complete booking before the timer ends.');
      await fetchSeats(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not hold seats');
      if (err.response?.status === 409) {
        if (err.response?.data?.pendingBookingId) {
          setPendingBooking({
            _id: err.response.data.pendingBookingId,
            checkoutUrl: err.response.data.checkoutUrl,
          });
        }
        if (expiresAt && heldSeats.length > 0) {
          setSelectedSeats(heldSeats);
        } else {
          setSelectedSeats([]);
          setHeldSeats([]);
          setExpiresAt(null);
        }
        await fetchSeats(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReleaseSeats() {
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      await api.delete(`/shows/${showId}/hold`);
      setExpiresAt(null);
      setHeldSeats([]);
      setSelectedSeats([]);
      setMessage('Held seats released.');
      await fetchSeats(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to release seats');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleProceedToCheckout() {
    setError('');
    setSubmitting(true);

    try {
      const { data } = await api.post('/bookings', { showId });
      navigate(`/checkout/${data.booking._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start checkout');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBookWithGang() {
    if (!user) {
      navigate('/login', { state: { from: `/shows/${showId}` } });
      return;
    }

    if (selectedSeats.length < 2 || selectedSeats.length > 6) return;

    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const { data } = await api.post('/gangs', {
        showId,
        seats: selectedSeats,
      });
      navigate(`/gang/${data.gang.inviteCode}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create gang');
      if (err.response?.status === 409) {
        await fetchSeats(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading seat layout...
      </div>
    );
  }

  if (!show) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error || 'Show not found'}
        </div>
      </div>
    );
  }

  const totalPrice = selectedSeats.length * show.price;
  const isSameHold =
    Boolean(expiresAt) &&
    selectedSeats.length === heldSeats.length &&
    selectedSeats.every((s) => heldSeats.includes(s));

  return (
    <section className="mx-auto max-w-5xl px-4 py-8">
      <Link
        to={`/movies/${show.movie?._id}`}
        className="text-sm text-indigo-400 hover:underline"
      >
        &larr; Back to Shows
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900 p-5">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {show.movie?.title || 'Movie'}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {show.venue?.name} ({show.venue?.city}) &bull;{' '}
            <span className="text-indigo-300">{formatIST(show.startTime)} IST</span>
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-slate-400">Ticket Price</p>
          <p className="text-lg font-semibold text-white">₹{show.price}</p>
        </div>
      </div>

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

      {pendingBooking && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
          <span>You already have a pending booking for this show.</span>
          {pendingBooking.checkoutUrl ? (
            <a
              href={pendingBooking.checkoutUrl}
              className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              Resume pending booking
            </a>
          ) : (
            <Link
              to={`/checkout/${pendingBooking._id}`}
              className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              Resume pending booking
            </Link>
          )}
        </div>
      )}

      <div className="mt-6 rounded-lg border border-slate-800 bg-slate-900 p-6">
        <div className="mx-auto mb-8 max-w-md border-t-4 border-indigo-500 pt-2 text-center text-xs tracking-widest text-slate-400 uppercase">
          Screen This Way
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="mx-auto flex w-max flex-col gap-2">
            {Array.from({ length: layout.rows }, (_, rowIdx) => {
              const rowLetter = String.fromCharCode(65 + rowIdx);
              return (
                <div key={rowLetter} className="flex items-center gap-2">
                  <span className="w-6 text-center text-xs font-semibold text-slate-400">
                    {rowLetter}
                  </span>
                  <div className="flex gap-2">
                    {Array.from({ length: layout.seatsPerRow }, (_, colIdx) => {
                      const seatId = `${rowLetter}${colIdx + 1}`;
                      const isUnavailable = unavailableSeats.includes(seatId);
                      const isSelected = selectedSeats.includes(seatId);

                      let seatStyle =
                        'border-slate-700 bg-slate-950 text-slate-300 hover:border-indigo-400';
                      if (isUnavailable) {
                        seatStyle =
                          'cursor-not-allowed border-slate-800 bg-slate-800 text-slate-600';
                      } else if (isSelected) {
                        seatStyle =
                          'border-indigo-500 bg-indigo-600 text-white';
                      }

                      return (
                        <button
                          key={seatId}
                          type="button"
                          disabled={isUnavailable}
                          onClick={() => toggleSeat(seatId)}
                          className={`h-9 w-9 shrink-0 rounded border text-xs font-medium transition ${seatStyle}`}
                        >
                          {colIdx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-6 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded border border-slate-700 bg-slate-950" />
            Available
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded border border-indigo-500 bg-indigo-600" />
            Selected
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded border border-slate-800 bg-slate-800" />
            Unavailable
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-slate-800 bg-slate-900 p-5">
        {error && (
          <div className="mb-4 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">
            {message}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-sm">
            <p className="text-slate-300">
              Selected ({selectedSeats.length}/{MAX_SEATS}):{' '}
              <span className="font-medium text-white">
                {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}
              </span>
            </p>
            <p className="text-lg font-bold text-white">Total: ₹{totalPrice}</p>
            {expiresAt && secondsLeft > 0 && (
              <p className="text-xs font-medium text-amber-300">
                Hold expires in {formatCountdown(secondsLeft)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            {expiresAt && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleReleaseSeats}
                  className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                >
                  Release seats
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleProceedToCheckout}
                  className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  Proceed to Checkout
                </button>
              </>
            )}
            <button
              type="button"
              disabled={submitting || selectedSeats.length === 0 || isSameHold}
              onClick={handleHoldSeats}
              className="rounded-md bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Processing...' : expiresAt ? 'Update hold' : 'Hold seats'}
            </button>
            {!expiresAt && selectedSeats.length >= 2 && selectedSeats.length <= 6 && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleBookWithGang}
                className="rounded-md border border-indigo-500 px-4 py-2 text-sm font-medium text-indigo-300 hover:bg-indigo-500/10 disabled:opacity-50"
              >
                Book with gang
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
