'use client';

import { useEffect, useState } from 'react';
import { signIn } from 'next-auth/react';
import { Languages, Loader2, Mail, Lock, User, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function LoginPage() {
  useEffect(() => {
    fetch('/api/setup', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).then(data => {
      if (data?.setupRequired) window.location.replace('/setup');
    }).catch(() => {});
  }, []);

  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingApproval, setPendingApproval] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await signIn('credentials', {
        email: email.toLowerCase().trim(),
        password,
        redirect: false,
        callbackUrl: new URL('/operator', window.location.origin).href,
      });
      if (res?.error) {
        if (res.error.includes('PENDING_APPROVAL')) {
          setPendingApproval(true);
        } else {
          setError('Invalid email or password');
        }
        setLoading(false);
      } else if (res?.url) {
        window.location.href = res.url;
      }
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.toLowerCase().trim(), password, name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Signup failed');
        setLoading(false);
        return;
      }
      if (data?.pendingApproval) {
        setPendingApproval(true);
        setLoading(false);
        return;
      }
      // Auto-login after signup (only if somehow pre-approved)
      await signIn('credentials', {
        email: email.toLowerCase().trim(),
        password,
        redirect: true,
        callbackUrl: new URL('/operator', window.location.origin).href,
      });
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#141415] via-[#141415] to-[#141415] text-white flex flex-col">
      <header className="px-6 py-4">
        <Link href="/" className="flex items-center gap-3 w-fit">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-teal-500 to-teal-800 flex items-center justify-center">
            <Languages className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight">LiveTranslate</span>
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-8">
            {pendingApproval ? (
              <div className="text-center py-4">
                <div className="text-4xl mb-4">⏳</div>
                <h1 className="font-display text-2xl font-bold mb-3">Approval Pending</h1>
                <p className="text-white/60 text-sm leading-relaxed mb-6">
                  Your account has been created successfully. Ask your administrator to review your request in the AI Console. You will be able to log in once your account is approved.
                </p>
                <button
                  onClick={() => { setPendingApproval(false); setIsSignup(false); setError(''); }}
                  className="text-sm text-teal-400 hover:text-teal-300 transition-colors"
                >
                  Back to login
                </button>
              </div>
            ) : (
            <>
            <h1 className="font-display text-2xl font-bold text-center mb-2">
              {isSignup ? 'Create Account' : 'Admin Login'}
            </h1>
            <p className="text-white/60 text-center mb-8 text-sm">
              {isSignup ? 'Sign up to manage translation sessions' : 'Sign in to access the Operator Console'}
            </p>

            <form onSubmit={isSignup ? handleSignup : handleLogin} className="space-y-4">
              {isSignup && (
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1.5">Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-white/70 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    required
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-white/70 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSignup ? 'Min 12 characters' : 'Your password'}
                    required
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {error && (
                <p className="text-red-400 text-sm text-center bg-red-500/10 rounded-lg py-2">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-800 to-teal-800 hover:from-teal-800 hover:to-teal-800 font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {isSignup ? 'Create Account' : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                onClick={() => { setIsSignup(!isSignup); setError(''); }}
                className="text-sm text-teal-400 hover:text-teal-300 transition-colors"
              >
                {isSignup ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
              </button>
            </div>
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
