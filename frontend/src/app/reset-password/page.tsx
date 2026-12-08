'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { authApi, extractApiError } from '@/lib/api';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authApi.resetPassword({ token, password, confirmPassword });
      setDone(true);
      setTimeout(() => router.push('/login'), 1800);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="habiterra-panel w-full max-w-md p-7 sm:p-9">
      <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#244B3C] text-center">
        Set a new password
      </h1>
      <p className="mt-1.5 text-sm text-[#907B67] text-center mb-6">
        Choose a strong password for your HABITERRA account.
      </p>

      {error && (
        <div className="mb-4 rounded-2xl border border-[#EBC8C8] bg-[#F3DEDC]/75 px-4 py-3 text-sm text-[#594536]">
          {error}
        </div>
      )}

      {done ? (
        <div className="rounded-2xl bg-[#A8B9A0]/25 p-5 text-center text-[#19392E]">
          <CheckCircle2 className="mx-auto h-8 w-8 mb-2" />
          <p className="font-semibold">Password updated!</p>
          <p className="text-xs mt-1">Redirecting you to Sign In...</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-token" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
              Reset token
            </label>
            <input
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536]"
            />
          </div>
          <div>
            <label htmlFor="new-password" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536]"
            />
          </div>
          <div>
            <label htmlFor="confirm-new-password" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
              Confirm password
            </label>
            <input
              id="confirm-new-password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-3.5 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Update Password'}
          </button>
        </form>
      )}

      <p className="mt-5 text-center text-sm">
        <Link href="/login" className="font-semibold text-[#244B3C] hover:underline">
          Back to Sign In
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen bg-[#F7F1E8] px-4 py-10 flex flex-col items-center justify-center">
      <div className="mb-8">
        <HabiterraLogo />
      </div>
      <Suspense fallback={<div className="text-sm text-[#907B67]">Loading...</div>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
