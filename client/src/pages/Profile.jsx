import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api/axios.js';

export default function Profile() {
  const { user } = useAuth();
  const [requestStatus, setRequestStatus] = useState(
    user.organizerRequest || 'none'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function handleRequestOrganizer() {
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const { data } = await api.post('/auth/request-organizer');
      setRequestStatus(data.user.organizerRequest);
      setMessage('Organizer request submitted for admin approval.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit request');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-6">
        <h1 className="text-2xl font-bold text-white">Profile</h1>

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

        <dl className="mt-6 space-y-4 text-sm">
          <div>
            <dt className="text-slate-400">Name</dt>
            <dd className="mt-1 font-medium text-white">{user.name}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Email</dt>
            <dd className="mt-1 font-medium text-white">{user.email}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Role</dt>
            <dd className="mt-1 inline-block rounded bg-slate-800 px-2.5 py-0.5 text-xs font-medium uppercase text-indigo-300">
              {user.role}
            </dd>
          </div>
        </dl>

        {user.role === 'user' && (
          <div className="mt-6 border-t border-slate-800 pt-4 text-sm">
            {requestStatus === 'pending' ? (
              <p className="text-amber-300">
                Organizer access request: Pending admin approval.
              </p>
            ) : (
              <>
                {requestStatus === 'rejected' && (
                  <p className="mb-3 text-xs text-red-300">
                    Your previous organizer request was rejected.
                  </p>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRequestOrganizer}
                  className="rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Request Organizer Access'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
