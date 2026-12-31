import React, { useState } from 'react';
import { CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NAMO_LOGO_URL } from '../lib/validation';

type Mode = 'signin' | 'signup' | 'reset';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    closeAuthModal,
    signInWithGoogle,
    signInEmail,
    signUpEmail,
    resetPassword,
  } = useAuth();

  const [mode, setMode] = useState<Mode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (!authModalOpen) return null;

  const formatAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Please use Google Sign-In right now, or enable Email/Password in Firebase Console.';
    }
    if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
      return 'Invalid email or password. Please try again.';
    }
    if (msg.includes('email-already-in-use')) {
      return 'This email is already registered. Try signing in instead.';
    }
    if (msg.includes('weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (msg.includes('popup-closed-by-user')) {
      return 'Sign-in popup was closed before completing.';
    }
    return msg.replace(/^Firebase:\s*/i, '');
  };

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInEmail(email, password);
      } else if (mode === 'signup') {
        if (!fullName.trim()) {
          setError('Please enter your full name.');
          setBusy(false);
          return;
        }
        await signUpEmail(fullName, email, password);
        setInfo('Verification email sent! Please verify your inbox, then sign in or refresh your profile.');
        setMode('signin');
      } else {
        await resetPassword(email);
        setInfo('Password reset link sent to your email address.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-xl border border-white/10 bg-[#111019] p-6 sm:p-7">
        <button
          type="button"
          onClick={closeAuthModal}
          className="absolute right-4 top-4 p-1.5 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Close sign in dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3">
          <img
            src={NAMO_LOGO_URL}
            alt="NAMO ORG"
            className="h-10 w-10 rounded-lg object-cover border border-white/10"
            referrerPolicy="no-referrer"
          />
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              {mode === 'signin' ? 'Sign in to NAMO ORG' : mode === 'signup' ? 'Create Account' : 'Reset Password'}
            </h2>
            <p className="text-xs text-zinc-400">
              Verified accounts unlock squad registration & live support.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-zinc-100 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-purple-700" />
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
          <span className="h-px flex-1 bg-white/10" />
          <span>or use email</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                required
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="player@example.com"
              required
              className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
                minLength={6}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 leading-relaxed">
              {error}
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            {busy
              ? 'Please wait...'
              : mode === 'signin'
              ? 'Sign In'
              : mode === 'signup'
              ? 'Register & Verify Email'
              : 'Send Reset Link'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          {mode === 'signin' && (
            <>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); setInfo(''); }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Create an account
              </button>
              <button
                type="button"
                onClick={() => { setMode('reset'); setError(''); setInfo(''); }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Forgot password?
              </button>
            </>
          )}
          {mode !== 'signin' && (
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(''); setInfo(''); }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
