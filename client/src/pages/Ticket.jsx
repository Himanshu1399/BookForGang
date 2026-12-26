import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import api from '../api/axios.js';

function formatIST(dateString) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

export default function Ticket() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchTicket() {
      setLoading(true);
      setError('');

      try {
        const { data } = await api.get(`/bookings/${bookingId}`);
        setBooking(data.booking);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load ticket');
      } finally {
        setLoading(false);
      }
    }

    fetchTicket();
  }, [bookingId]);

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading ticket...
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error || 'Ticket not found'}
        </div>
      </div>
    );
  }

  if (booking.status !== 'confirmed') {
    return (
      <section className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-6">
          <h1 className="text-xl font-bold text-white">Ticket Unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">
            Tickets are only available for confirmed bookings (current status:{' '}
            <span className="uppercase text-slate-200">{booking.status}</span>).
          </p>
          <Link
            to="/my-bookings"
            className="mt-5 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Back to My Bookings
          </Link>
        </div>
      </section>
    );
  }

  const qrValue = booking.ticketCode || booking._id;

  return (
    <section className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-6 text-center">
        <p className="text-xs font-semibold tracking-widest text-indigo-400 uppercase">
          BookForGang E-Ticket
        </p>
        <h1 className="mt-2 text-2xl font-bold text-white">
          {booking.show?.movie?.title || 'Movie'}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {booking.show?.venue?.name} ({booking.show?.venue?.city})
        </p>
        <p className="mt-1 text-sm text-indigo-300">
          {booking.show?.startTime ? formatIST(booking.show.startTime) : ''} IST
        </p>

        <div className="mx-auto my-6 inline-block rounded-lg bg-white p-4">
          <QRCodeSVG value={qrValue} size={160} />
        </div>

        <p className="font-mono text-sm font-semibold tracking-wider text-slate-200">
          {qrValue}
        </p>

        <div className="mt-6 flex justify-between border-t border-slate-800 pt-4 text-sm">
          <span className="text-slate-400">Seats</span>
          <span className="font-semibold text-white">
            {booking.seats.join(', ')}
          </span>
        </div>

        <Link
          to="/my-bookings"
          className="mt-6 inline-block text-sm text-indigo-400 hover:underline"
        >
          &larr; Back to My Bookings
        </Link>
      </div>
    </section>
  );
}
