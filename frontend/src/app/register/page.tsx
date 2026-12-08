'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ArrowRight, Sprout, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { authApi, extractApiError } from '@/lib/api';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';

const registerFormSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name'),
    email: z.string().trim().email('Please enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
    acceptTerms: z.boolean().refine((v) => v === true, {
      message: 'Please accept the community terms to continue',
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerFormSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { pushToast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });

  const passwordVal = useWatch({ control, name: 'password' }) || '';

  const strength = useMemo(() => {
    let score = 0;
    if (passwordVal.length >= 8) score += 1;
    if (/[A-Z]/.test(passwordVal) && /[a-z]/.test(passwordVal)) score += 1;
    if (/[0-9]/.test(passwordVal)) score += 1;
    if (/[^A-Za-z0-9]/.test(passwordVal)) score += 1;
    const labels = ['Too short', 'Fair', 'Good', 'Strong', 'Very strong'];
    const colors = ['bg-[#EBC8C8]', 'bg-[#D6BFA5]', 'bg-[#A8B9A0]', 'bg-[#244B3C]', 'bg-[#19392E]'];
    return { score, label: labels[score], color: colors[score] };
  }, [passwordVal]);

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError('');
    try {
      const res = await authApi.register(values);
      setUser(res.user);
      pushToast('Welcome to HABITERRA! Let’s personalize your world.');
      router.push('/onboarding');
    } catch (err) {
      setServerError(extractApiError(err, 'Could not complete registration.'));
    }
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
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A8B9A0]/25 px-3 py-1 text-xs font-semibold text-[#19392E] mb-3">
              <Sprout className="h-3.5 w-3.5" />
              Start your world
            </span>
            <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm text-[#907B67]">
              Begin with a starter island and grow it through real-life habits.
            </p>
          </div>

          {serverError && (
            <div className="mb-4 rounded-2xl border border-[#EBC8C8] bg-[#F3DEDC]/75 px-4 py-3 text-sm text-[#594536]">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="register-name" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
                Full name
              </label>
              <input
                id="register-name"
                type="text"
                {...register('fullName')}
                placeholder="Maya Lin"
                className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536] placeholder-[#907B67]/60 focus:border-[#244B3C] focus:outline-none focus:ring-2 focus:ring-[#244B3C]/15"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.fullName.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="register-email" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
                Email address
              </label>
              <input
                id="register-email"
                type="email"
                {...register('email')}
                placeholder="maya@university.edu"
                className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm text-[#594536] placeholder-[#907B67]/60 focus:border-[#244B3C] focus:outline-none focus:ring-2 focus:ring-[#244B3C]/15"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="register-password" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  placeholder="At least 8 chars with a number"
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
              {passwordVal && (
                <div className="mt-2">
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          strength.score >= step ? strength.color : 'bg-[#F7F1E8]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#907B67]">
                    Strength: {strength.label}
                  </p>
                </div>
              )}
              {errors.password && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="register-confirm-password" className="block text-xs font-semibold uppercase tracking-wide text-[#594536] mb-1.5">
                Confirm password
              </label>
              <div className="relative">
                <input
                  id="register-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  {...register('confirmPassword')}
                  placeholder="Re-enter your password"
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 pr-11 text-sm text-[#594536] placeholder-[#907B67]/60 focus:border-[#244B3C] focus:outline-none focus:ring-2 focus:ring-[#244B3C]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#907B67] hover:bg-[#F7F1E8]"
                  aria-label="Toggle confirm password visibility"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.confirmPassword.message}</p>
              )}
            </div>

            <div>
              <label className="flex items-start gap-2.5 text-xs text-[#594536] cursor-pointer">
                <input
                  type="checkbox"
                  {...register('acceptTerms')}
                  className="mt-0.5 h-4 w-4 rounded border-[#D6BFA5] accent-[#244B3C]"
                />
                <span>
                  I agree to the HABITERRA Terms of Use and sustainable habit guidelines.
                </span>
              </label>
              {errors.acceptTerms && (
                <p className="mt-1 text-xs text-[#9b4444]">{errors.acceptTerms.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-3.5 text-sm font-semibold text-[#FFFDF9] shadow-sm transition hover:bg-[#19392E] disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating your island...
                </>
              ) : (
                <>
                  Create Account & Personalize
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#907B67]">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[#244B3C] hover:underline">
              Sign in
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
