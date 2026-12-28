import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import api from '../api/axios.js';

function formatIST(dateString) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

export default function GangTicket() {
  const { inviteCode } = useParams();
  const [searchParams] = useSearchParams();
  const key = searchParams.get('key') || '';

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!key) {
      setError('Invalid or missing ticket key');
      setLoading(false);
      return;
    }

    async function fetchTicket() {
      setLoading(true);
      setError('');

      try {
        const { data } = await api.get(`/gangs/${inviteCode}/ticket`, {
          params: { key },
        });
        setTicket(data.ticket);
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load group ticket');
      } finally {
        setLoading(false);
      }
    }

    fetchTicket();
  }, [inviteCode, key]);

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400">
        Loading group ticket...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <section className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-6">
          <h1 className="text-xl font-bold text-white">Ticket Access Denied</h1>
          <p className="mt-2 text-sm text-red-300">
            {error || 'Invalid ticket key'}
          </p>
          <Link
            to={`/gang/${inviteCode}`}
            className="mt-5 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Back to Gang Page
          </Link>
        </div>
      </section>
    );
  }

  const isCancelled = ticket.status === 'cancelled';

  return (
    <section className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-6 text-center">
        <p className="text-xs font-semibold tracking-widest text-indigo-400 uppercase">
          BookForGang Group Ticket
        </p>
        <h1 className="mt-2 text-2xl font-bold text-white">
          {ticket.show?.movie?.title || 'Movie'}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {ticket.show?.venue?.name} ({ticket.show?.venue?.city})
        </p>
        <p className="mt-1 text-sm text-indigo-300">
          {ticket.show?.startTime ? formatIST(ticket.show.startTime) : ''} IST
        </p>

        {isCancelled ? (
          <div className="my-6 rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            This gang booking has been cancelled.
          </div>
        ) : ticket.confirmedSeats.length === 0 ? (
          <div className="my-6 rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-300">
            No confirmed seats yet. Complete payment to generate the QR ticket.
          </div>
        ) : (
          <>
            <div className="mx-auto my-6 inline-block rounded-lg bg-white p-4">
              <QRCodeSVG value={ticket.ticketCode} size={170} />
            </div>
            <p className="font-mono text-sm font-semibold tracking-wider text-slate-200">
              {ticket.ticketCode}
            </p>
          </>
        )}

        <div className="mt-6 space-y-2 border-t border-slate-800 pt-4 text-left text-sm">
          <div className="flex justify-between">
            <span className="text-slate-400">Confirmed Seats</span>
            <span className="font-semibold text-white">
              {ticket.confirmedSeats.length > 0
                ? ticket.confirmedSeats.join(', ')
                : 'None'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Shares Paid</span>
            <span className="text-white">
              {ticket.sharesPaid} / {ticket.totalShares}
            </span>
          </div>
        </div>

        <Link
          to={`/gang/${inviteCode}`}
          className="mt-6 inline-block text-sm text-indigo-400 hover:underline"
        >
          &larr; Back to Gang Page
        </Link>
      </div>
    </section>
  );
}
