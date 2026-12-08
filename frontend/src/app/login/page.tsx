'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ArrowRight, Sparkles, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { authApi, extractApiError } from '@/lib/api';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';

const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Please enter your password'),
  rememberMe: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { pushToast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [googleMessage, setGoogleMessage] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError('');
    try {
      const res = await authApi.login({
        email: values.email,
        password: values.password,
        rememberMe: values.rememberMe ?? true,
      });
      setUser(res.user);
      pushToast(`Welcome back, ${res.user.fullName.split(' ')[0]}!`);
      if (!res.user.onboardingCompleted) {
        router.push('/onboarding');
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      setServerError(extractApiError(err, 'Unable to sign in. Please check your credentials.'));
    }
  };

  const handleGoogleCheck = async () => {
    try {
      const res = await authApi.googleStatus();
      setGoogleMessage(res.message);
    } catch {
      setGoogleMessage('Google Sign-In is currently unavailable; please use email & password.');
    }
  };

  const fillDemo = () => {
    setValue('email', 'alex@habiterra.app');
    setValue('password', 'Habiterra123!');
    setServerError('');
  };

  return (
    <div className="min-h-screen bg-[#F7F1E8] flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <HabiterraLogo />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="habiterra-panel p-7 sm:p-9"
        >
          <div className="mb-6 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3DEDC] px-3 py-1 text-xs font-semibold text-[#594536] mb-3">
              <Sparkles className="h-3.5 w-3.5 text-[#244B3C]" />
              Welcome back
            </span>
            <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
              Return to your island
            </h1>
            <p className="mt-1.5 text-sm text-[#907B67]">
              Sign in to continue building habits and growing your virtual world.
            </p>
          </div>

          {serverError && (
            <div className="mb-4 rounded-2xl border border-[#EBC8C8] bg-[#F3DEDC]/70 px-4 py-3 text-sm text-[#594536]">
              {serverError}
            </div>
          )}

          {googleMessage && (
            <div className="mb-4 rounded-2xl border border-[#D6BFA5] bg-[#F7F1E8] px-4 py-3 text-xs text-[#594536]">
              {googleMessage}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                {...register('email')}
                placeholder="alex@university.edu"
                className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536] placeholder-[#907B67]/60 focus:border-[#244B3C] focus:outline-none focus:ring-2 focus:ring-[#244B3C]/15"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#594536]">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[#244B3C] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  placeholder="Enter your password"
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 pr-11 text-sm text-[#594536] placeholder-[#907B67]/60 focus:border-[#244B3C] focus:outline-none focus:ring-2 focus:ring-[#244B3C]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#907B67] hover:bg-[#F7F1E8]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.password.message}</p>
              )}
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#594536] cursor-pointer">
              <input
                type="checkbox"
                {...register('rememberMe')}
                className="h-4 w-4 rounded border-[#D6BFA5] accent-[#244B3C]"
              />
              <span>Remember me for 14 days</span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-3.5 text-sm font-semibold text-[#FFFDF9] shadow-sm transition hover:bg-[#19392E] disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={fillDemo}
              className="w-full rounded-2xl border border-[#A8B9A0] bg-[#A8B9A0]/15 px-4 py-2.5 text-xs font-semibold text-[#19392E] hover:bg-[#A8B9A0]/25 transition cursor-pointer"
            >
              Use Seeded Demo Student (alex@habiterra.app)
            </button>
            <button
              type="button"
              onClick={handleGoogleCheck}
              className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2.5 text-xs font-semibold text-[#594536] hover:bg-[#F7F1E8] transition cursor-pointer"
            >
              Continue with Google
            </button>
          </div>

          <p className="mt-6 text-center text-sm text-[#907B67]">
            New to HABITERRA?{' '}
            <Link href="/register" className="font-semibold text-[#244B3C] hover:underline">
              Create your free account
            </Link>
          </p>
        </motion.div>
      </div>

      <p className="mt-8 text-center text-xs text-[#907B67]">
        HABITERRA — Build the world your habits deserve.
      </p>
    </div>
  );
}
