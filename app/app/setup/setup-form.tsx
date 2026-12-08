'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Languages, Loader2 } from 'lucide-react';

export default function SetupForm() {
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '', code: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const field = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) => setValues(current => ({ ...current, [key]: event.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (values.password !== values.confirm) { setError('Passwords do not match.'); return; }
    setPending(true);
    try {
      const response = await fetch('/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Setup failed');
      setDone(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Setup failed');
    } finally { setPending(false); }
  }

  const input = 'mt-2 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-teal-500';
  return (
    <div className="min-h-screen bg-[#141415] px-4 py-8 text-white">
      <div className="mx-auto max-w-md">
        <Link href="/" className="mb-12 flex items-center gap-3 text-xl font-bold"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-800"><Languages className="h-5 w-5" /></span>LiveTranslate</Link>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 sm:p-8">
          {done ? <><h1 className="text-2xl font-bold">Setup complete</h1><p className="mt-3 text-sm text-white/60">Your administrator account is ready.</p><Link className="mt-6 inline-block rounded-xl bg-teal-800 px-5 py-3 font-semibold hover:bg-teal-700" href="/login">Sign in</Link></> : <>
            <h1 className="text-2xl font-bold">Set up LiveTranslate</h1>
            <p className="mt-2 text-sm leading-6 text-white/60">Create the first administrator. Find the one-time setup code in the terminal where the app is running.</p>
            <p className="mt-3 text-sm leading-6 text-white/60">Already have an approved account? Enter its email and current password to make it an administrator.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-sm text-white/70">Name<input className={input} value={values.name} onChange={field('name')} autoComplete="name" maxLength={100} required /></label>
              <label className="block text-sm text-white/70">Email<input className={input} type="email" value={values.email} onChange={field('email')} autoComplete="username" maxLength={254} required /></label>
              <label className="block text-sm text-white/70">Password<input className={input} type="password" value={values.password} onChange={field('password')} autoComplete="new-password" required /><span className="mt-1 block text-xs text-white/50">New accounts require at least 12 characters</span></label>
              <label className="block text-sm text-white/70">Confirm password<input className={input} type="password" value={values.confirm} onChange={field('confirm')} autoComplete="new-password" required /></label>
              <label className="block text-sm text-white/70">Setup code<input className={input} type="password" value={values.code} onChange={field('code')} autoComplete="off" required /></label>
              {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
              <button disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-3 font-semibold hover:bg-teal-700 disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}Create administrator</button>
            </form>
          </>}
        </div>
      </div>
    </div>
  );
}
