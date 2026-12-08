'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { authApi, extractApiError } from '@/lib/api';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(email);
      setMessage(res.message);
      if (res.devResetToken) setDevToken(res.devResetToken);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F1E8] px-4 py-10 flex flex-col items-center justify-center">
      <div className="mb-8">
        <HabiterraLogo />
      </div>
      <div className="habiterra-panel w-full max-w-md p-7 sm:p-9">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3DEDC] text-[#244B3C]">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#244B3C]">
            Reset your password
          </h1>
          <p className="mt-1.5 text-sm text-[#907B67]">
            Enter your account email and we will prepare a secure time-limited reset token.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-2xl border border-[#EBC8C8] bg-[#F3DEDC]/75 px-4 py-3 text-sm text-[#594536]">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-4 rounded-2xl border border-[#A8B9A0] bg-[#A8B9A0]/20 px-4 py-3 text-sm text-[#19392E] space-y-2">
            <p>{message}</p>
            {devToken && (
              <Link
                href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="inline-block rounded-xl bg-[#244B3C] px-3 py-1.5 text-xs font-semibold text-[#FFFDF9]"
              >
                Open Reset Page (Dev Token Ready)
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
              Account email
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@habiterra.app"
              className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536] focus:border-[#244B3C] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-3.5 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Request Reset Link'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#244B3C] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
