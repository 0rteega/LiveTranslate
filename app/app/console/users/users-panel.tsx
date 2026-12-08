'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, Users, X } from 'lucide-react';

type User = { id: string; name: string | null; email: string; role: string; approved: boolean };
const emptyForm = { name: '', email: '', password: '', confirm: '' };

export default function UsersPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/users', { cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load accounts');
    setUsers((await response.json()).users);
  }, []);
  useEffect(() => { load().catch(e => setError(e.message)).finally(() => setLoading(false)); }, [load]);

  async function send(method: 'POST' | 'PATCH' | 'DELETE', body: object) {
    const response = await fetch('/api/admin/users', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to update account');
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      await send('POST', { name: form.name, email: form.email, password: form.password });
      setForm(emptyForm); setShowForm(false); setNotice('Account created.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create account'); }
    finally { setBusy(false); }
  }
  async function update(user: User, action: 'approve' | 'delete') {
    if (action === 'delete' && !window.confirm(`Remove access for ${user.email}? This cannot be undone.`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await send(action === 'approve' ? 'PATCH' : 'DELETE', { id: user.id });
      setNotice(action === 'approve' ? 'Account approved.' : 'Account removed.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update account'); }
    finally { setBusy(false); }
  }

  const input = 'mt-2 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-teal-500';
  const change = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm(current => ({ ...current, [key]: event.target.value }));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Accounts</h1><p className="mt-2 text-white/60">Create accounts and manage access to the operator console.</p></div>
        <button type="button" onClick={() => { setShowForm(!showForm); setError(''); setNotice(''); setForm(emptyForm); }} className="flex items-center gap-2 rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-700">
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{showForm ? 'Cancel' : 'Create account'}
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-teal-500/10 p-4 text-sm text-teal-200">{notice}</p>}

      {showForm && <form onSubmit={create} className="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-8">
        <div><h2 className="text-xl font-semibold">New operator</h2><p className="mt-1 text-sm text-white/50">This account can sign in as soon as it is created.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-white/70">Name<input className={input} value={form.name} onChange={change('name')} maxLength={100} autoComplete="off" required /></label>
          <label className="text-sm text-white/70">Email<input className={input} type="email" value={form.email} onChange={change('email')} maxLength={254} autoComplete="off" required /></label>
          <label className="text-sm text-white/70">Password<input className={input} type="password" value={form.password} onChange={change('password')} minLength={12} autoComplete="new-password" required /><span className="mt-1 block text-xs text-white/50">At least 12 characters</span></label>
          <label className="text-sm text-white/70">Confirm password<input className={input} type="password" value={form.confirm} onChange={change('confirm')} autoComplete="new-password" required /></label>
        </div>
        <button type="submit" disabled={busy} className="flex items-center gap-2 rounded-xl bg-teal-800 px-5 py-3 text-sm font-semibold hover:bg-teal-700 disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Create account</button>
      </form>}

      <section className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-8">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><Users className="h-5 w-5 text-teal-400" />All accounts</h2>
        {loading ? <p className="text-white/60">Loading accounts…</p> : users.length === 0 ? <p className="text-white/60">No accounts found</p> : <div className="space-y-3">{users.map(user => (
          <div key={user.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white/5 p-4">
            <div className="min-w-0"><p className="font-medium">{user.name || user.email}</p>{user.name && <p className="break-all text-sm text-white/50">{user.email}</p>}<p className="mt-1 text-xs text-white/50">{user.role === 'admin' ? 'Administrator' : user.approved ? 'Operator' : 'Pending approval'}</p></div>
            {user.role !== 'admin' && <div className="flex items-center gap-2">{!user.approved && <button type="button" onClick={() => update(user, 'approve')} disabled={busy} className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium hover:bg-teal-700 disabled:opacity-50">Approve</button>}<button type="button" onClick={() => update(user, 'delete')} disabled={busy} className="flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300 hover:bg-red-500/20 disabled:opacity-50" aria-label={`Remove ${user.email}`}><Trash2 className="h-4 w-4" />Remove</button></div>}
          </div>
        ))}</div>}
      </section>
    </div>
  );
}
