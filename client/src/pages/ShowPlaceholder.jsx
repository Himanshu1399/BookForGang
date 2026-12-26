import { Link, useParams } from 'react-router-dom';

export default function ShowPlaceholder() {
  const { showId } = useParams();

  return (
    <section className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-8">
        <h1 className="text-2xl font-bold text-white">Show Booking</h1>
        <p className="mt-2 text-sm text-slate-400">
          Seat selection and booking for show{' '}
          <span className="font-mono text-indigo-300">{showId}</span> is coming
          next.
        </p>
        <Link
          to="/movies"
          className="mt-6 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Back to Movies
        </Link>
      </div>
    </section>
  );
}
