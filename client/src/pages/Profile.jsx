import { useAuth } from '../context/AuthContext.jsx';

export default function Profile() {
  const { user } = useAuth();

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-6">
        <h1 className="text-2xl font-bold text-white">Profile</h1>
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
      </div>
    </section>
  );
}
