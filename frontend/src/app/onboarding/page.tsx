'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';
import { CozyWorldCanvas } from '@/components/world/CozyWorldCanvas';
import { extractApiError, onboardingApi } from '@/lib/api';
import type { TaskCategory, WorldData, WorldObjectEntry } from '@/types/habiterra';

const GOAL_OPTIONS = [
  'Academics',
  'DSA and coding',
  'Web development',
  'Placement preparation',
  'Aptitude',
  'Projects',
  'Reading',
  'Personal habits',
];

const TUTORIAL_STEPS = [
  'Create your first productivity task',
  'Run a focus session',
  'Complete a task to earn coins',
  'Visit the Marketplace & buy a Small Oak Tree',
  'Place the tree onto your island world',
];

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { pushToast } = useToast();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [generatingWorld, setGeneratingWorld] = useState(false);

  // Form states
  const [fullName, setFullName] = useState('');
  const [college, setCollege] = useState('');
  const [course, setCourse] = useState('');
  const [academicYear, setAcademicYear] = useState('2nd Year');
  const [avatarUrl, setAvatarUrl] = useState('');

  const [goals, setGoals] = useState<string[]>(['Academics', 'DSA and coding']);
  const [dailyHours, setDailyHours] = useState(3);
  const [preferredTiming, setPreferredTiming] = useState<
    'morning' | 'afternoon' | 'evening' | 'night' | 'flexible'
  >('evening');
  const [focusLength, setFocusLength] = useState(25);

  const [firstGoals, setFirstGoals] = useState<
    Array<{ title: string; category: TaskCategory; estimatedMinutes: number }>
  >([
    { title: 'Review lecture notes & summarize 3 key ideas', category: 'Academics', estimatedMinutes: 25 },
    { title: 'Solve 2 foundational DSA problems', category: 'DSA', estimatedMinutes: 30 },
  ]);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalCategory, setNewGoalCategory] = useState<TaskCategory>('Academics');

  const [worldTheme, setWorldTheme] = useState('cozy-pixel-city');
  const [worldName, setWorldName] = useState('Willowvale Town');
  const [worldData, setWorldData] = useState<WorldData | null>(null);
  const [worldObjects, setWorldObjects] = useState<WorldObjectEntry[]>([]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }

    onboardingApi
      .get()
      .then((res) => {
        setFullName(res.onboarding.fullName || user.fullName);
        setCollege(res.onboarding.college || '');
        setCourse(res.onboarding.course || '');
        setAcademicYear(res.onboarding.academicYear || '2nd Year');
        setAvatarUrl(res.onboarding.avatarUrl || '');
        if (res.onboarding.goals?.length) setGoals(res.onboarding.goals);
        if (res.onboarding.availability) {
          setDailyHours(res.onboarding.availability.dailyHours || 3);
          setPreferredTiming(res.onboarding.availability.preferredTiming || 'evening');
          setFocusLength(res.onboarding.availability.focusLength || 25);
        }
        setWorldTheme(res.onboarding.worldTheme || 'cozy-fantasy-island');
        setWorldName(res.onboarding.worldName || `${user.fullName.split(' ')[0]}’s Cozy Isle`);
        setWorldData(res.world);
        setWorldObjects(res.objects);
        if (res.onboarding.step > 1 && res.onboarding.step <= 8 && !res.onboarding.onboardingCompleted) {
          setStep(res.onboarding.step);
        }
      })
      .catch(() => {});
  }, [authLoading, user, router]);

  const persistProgress = async (nextStep: number, extra: Record<string, unknown> = {}) => {
    setSaving(true);
    try {
      const res = await onboardingApi.save({
        step: nextStep,
        fullName,
        college,
        course,
        academicYear,
        avatarUrl,
        goals,
        availability: { dailyHours, preferredTiming, focusLength },
        worldTheme,
        worldName,
        ...extra,
      });
      setWorldData(res.world);
      setWorldObjects(res.objects);
      return true;
    } catch (err) {
      pushToast(extractApiError(err, 'Could not save onboarding step.'), 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async () => {
    if (step === 6) {
      // Transition to Step 7: Create Virtual World with cozy animation
      setStep(7);
      setGeneratingWorld(true);
      await persistProgress(7, { firstGoals });
      setTimeout(() => {
        setGeneratingWorld(false);
      }, 1500);
      return;
    }

    const next = Math.min(8, step + 1);
    const ok = await persistProgress(next);
    if (ok) setStep(next);
  };

  const handleFinish = async (skipTutorial = false) => {
    setSaving(true);
    try {
      await onboardingApi.save({
        step: 8,
        onboardingCompleted: true,
        tutorialCompleted: skipTutorial,
        firstGoals,
        worldName,
        worldTheme,
      });
      await refreshUser();
      pushToast('Your island is ready! Welcome to HABITERRA.');
      router.push('/dashboard');
    } catch (err) {
      pushToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleGoal = (goal: string) => {
    setGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const addCustomFirstGoal = () => {
    if (!newGoalTitle.trim()) return;
    setFirstGoals((prev) => [
      ...prev,
      { title: newGoalTitle.trim(), category: newGoalCategory, estimatedMinutes: focusLength },
    ]);
    setNewGoalTitle('');
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-[#F7F1E8] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#244B3C]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F1E8] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <HabiterraLogo />
          <span className="rounded-full bg-[#FFFDF9] border border-[#D6BFA5]/60 px-3.5 py-1 text-xs font-bold text-[#594536]">
            Step {step} of 8
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mb-8 h-2.5 w-full rounded-full bg-[#D6BFA5]/35 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#244B3C] transition-all duration-500"
            style={{ width: `${(step / 8) * 100}%` }}
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="habiterra-panel p-6 sm:p-10"
          >
            {/* Step 1: Welcome */}
            {step === 1 && (
              <div className="text-center space-y-5 py-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#F3DEDC] px-4 py-1.5 text-xs font-bold text-[#594536]">
                  <Sparkles className="h-4 w-4 text-[#244B3C]" />
                  Step 1 · Welcome
                </span>
                <h1 className="font-[var(--font-display)] text-3xl sm:text-4xl font-bold text-[#244B3C]">
                  Welcome to HABITERRA. Your world starts here.
                </h1>
                <p className="mx-auto max-w-xl text-base leading-relaxed text-[#594536]">
                  In the next two minutes, we’ll tailor your student study rhythm, prepare your starter island, and set up your first goals so every focused minute grows something you own.
                </p>
                <div className="grid sm:grid-cols-3 gap-3 pt-4 text-left">
                  {[
                    ['Focus & Tasks', 'Real study habits become coins'],
                    ['Cozy Island', 'Place trees, cottages & gardens'],
                    ['Zero Guilt', 'Gentle recovery when life gets busy'],
                  ].map(([title, desc]) => (
                    <div key={title} className="rounded-2xl bg-[#F7F1E8] p-4">
                      <p className="font-bold text-sm text-[#244B3C]">{title}</p>
                      <p className="mt-1 text-xs text-[#907B67]">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Step 2: Student Information */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                    Tell us about your academic journey
                  </h2>
                  <p className="mt-1 text-sm text-[#907B67]">
                    This helps your dashboard and AI mentor speak your language.
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                      Full Name
                    </label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                      College / University
                    </label>
                    <input
                      value={college}
                      onChange={(e) => setCollege(e.target.value)}
                      placeholder="e.g., Oakridge Institute of Tech"
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                      Course / Major
                    </label>
                    <input
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      placeholder="e.g., B.Tech Computer Science"
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                      Academic Year
                    </label>
                    <select
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm"
                    >
                      {['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate', 'Self-paced'].map(
                        (yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                    Optional Profile Picture URL
                  </label>
                  <input
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://... (leave blank for monogram avatar)"
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Personal Goals */}
            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                    What are you focusing on this semester?
                  </h2>
                  <p className="mt-1 text-sm text-[#907B67]">
                    Select all areas you’d like to build steady habits around.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {GOAL_OPTIONS.map((goal) => {
                    const selected = goals.includes(goal);
                    return (
                      <button
                        type="button"
                        key={goal}
                        onClick={() => toggleGoal(goal)}
                        className={`rounded-2xl border px-3.5 py-3.5 text-sm font-semibold transition text-left flex items-center justify-between cursor-pointer ${
                          selected
                            ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                            : 'border-[#D6BFA5] bg-[#F7F1E8]/65 text-[#594536] hover:bg-[#F7F1E8]'
                        }`}
                      >
                        <span>{goal}</span>
                        {selected && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 4: Availability */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                    Your daily study availability
                  </h2>
                  <p className="mt-1 text-sm text-[#907B67]">
                    We calibrate focus defaults and mentor suggestions around your realistic schedule.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-2">
                    Daily available study time: <span className="text-[#244B3C]">{dailyHours} hours</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={dailyHours}
                    onChange={(e) => setDailyHours(Number(e.target.value))}
                    className="w-full accent-[#244B3C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-2">
                    Preferred study timing
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {(['morning', 'afternoon', 'evening', 'night', 'flexible'] as const).map(
                      (t) => (
                        <button
                          type="button"
                          key={t}
                          onClick={() => setPreferredTiming(t)}
                          className={`rounded-2xl border py-2.5 text-sm font-semibold capitalize cursor-pointer ${
                            preferredTiming === t
                              ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                              : 'border-[#D6BFA5] bg-[#F7F1E8]/60 text-[#594536]'
                          }`}
                        >
                          {t}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-2">
                    Preferred focus session length
                  </label>
                  <div className="grid grid-cols-4 gap-2.5">
                    {[15, 25, 30, 50].map((len) => (
                      <button
                        type="button"
                        key={len}
                        onClick={() => setFocusLength(len)}
                        className={`rounded-2xl border py-2.5 text-sm font-semibold cursor-pointer ${
                          focusLength === len
                            ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                            : 'border-[#D6BFA5] bg-[#F7F1E8]/60 text-[#594536]'
                        }`}
                      >
                        {len} min
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step 5: First Goals */}
            {step === 5 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                    Seed your first goals
                  </h2>
                  <p className="mt-1 text-sm text-[#907B67]">
                    These will appear in your dashboard ready to complete for your first HABITERRA Coins.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    value={newGoalTitle}
                    onChange={(e) => setNewGoalTitle(e.target.value)}
                    placeholder="Add a goal (e.g., Finish Physics Ch. 4 problems)"
                    className="flex-1 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm"
                  />
                  <select
                    value={newGoalCategory}
                    onChange={(e) => setNewGoalCategory(e.target.value as TaskCategory)}
                    className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-3 text-sm"
                  >
                    {['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'].map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={addCustomFirstGoal}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#244B3C] px-4 py-3 text-sm font-semibold text-[#FFFDF9] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </button>
                </div>

                <div className="space-y-2.5">
                  {firstGoals.map((g, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-2xl border border-[#D6BFA5]/50 bg-[#F7F1E8]/70 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#244B3C]">{g.title}</p>
                        <p className="text-xs text-[#907B67]">
                          {g.category} · ~{g.estimatedMinutes} min
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFirstGoals((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-full p-1.5 text-[#907B67] hover:bg-[#F3DEDC]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Step 6: Choose World Theme */}
            {step === 6 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                    Name & choose your world theme
                  </h2>
                  <p className="mt-1 text-sm text-[#907B67]">
                    Start with Cozy Fantasy Island — more themes can be unlocked as HABITERRA expands.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                    Island Name
                  </label>
                  <input
                    value={worldName}
                    onChange={(e) => setWorldName(e.target.value)}
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm font-semibold text-[#244B3C]"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setWorldTheme('cozy-pixel-city')}
                    className="rounded-[24px] border-2 border-[#244B3C] bg-[#A8B9A0]/20 p-5 text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="rounded-full bg-[#244B3C] px-3 py-0.5 text-[11px] font-bold text-[#FFFDF9]">
                        Selected
                      </span>
                      <Compass className="h-5 w-5 text-[#244B3C]" />
                    </div>
                    <h3 className="font-bold text-lg text-[#244B3C]">Cozy Pixel-Art Town</h3>
                    <p className="mt-1 text-xs text-[#594536]">
                      Meadow neighborhoods, auto-connecting town roads, markets, libraries, and parks.
                    </p>
                  </button>

                  <div className="rounded-[24px] border border-dashed border-[#D6BFA5] bg-[#F7F1E8]/60 p-5 opacity-75">
                    <span className="rounded-full bg-[#D6BFA5]/50 px-3 py-0.5 text-[11px] font-bold text-[#594536]">
                      Coming Soon
                    </span>
                    <h3 className="mt-2 font-bold text-lg text-[#907B67]">Alpine Scholar Valley</h3>
                    <p className="mt-1 text-xs text-[#907B67]">
                      Future seasonal biome expansion ready in our theme architecture.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Step 7: Create Virtual World */}
            {step === 7 && (
              <div className="space-y-6 text-center">
                {generatingWorld ? (
                  <div className="py-16 space-y-4">
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                      className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#A8B9A0]/30 text-[#244B3C]"
                    >
                      <Sparkles className="h-7 w-7" />
                    </motion.div>
                    <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#244B3C]">
                      Preparing your little world...
                    </h2>
                    <p className="text-sm text-[#907B67]">
                      Planting your starter oak tree, building your cottage, and laying sandstone paths.
                    </p>
                  </div>
                ) : (
                  <>
                    <div>
                      <span className="rounded-full bg-[#A8B9A0]/30 px-3.5 py-1 text-xs font-bold text-[#19392E]">
                        Starter Island Ready
                      </span>
                      <h2 className="mt-2 font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                        Meet {worldData?.name || worldName}!
                      </h2>
                      <p className="mt-1 text-sm text-[#907B67]">
                        Plus you received 60 starter HABITERRA Coins in your wallet.
                      </p>
                    </div>
                    {worldData && (
                      <CozyWorldCanvas world={worldData} objects={worldObjects} zoom={0.85} />
                    )}
                  </>
                )}
              </div>
            )}

            {/* Step 8: Interactive Tutorial */}
            {step === 8 && (
              <div className="space-y-5">
                <div>
                  <span className="rounded-full bg-[#F3DEDC] px-3.5 py-1 text-xs font-bold text-[#594536]">
                    Your First Loop
                  </span>
                  <h2 className="mt-2 font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
                    How to grow your island today
                  </h2>
                  <p className="mt-1 text-sm text-[#907B67]">
                    We’ll keep this interactive checklist waiting for you on your dashboard — you can follow it or skip anytime.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {TUTORIAL_STEPS.map((label, i) => (
                    <div
                      key={label}
                      className="flex items-center gap-3 rounded-2xl bg-[#F7F1E8] px-4 py-3 text-sm font-semibold text-[#594536]"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#244B3C] text-xs font-bold text-[#FFFDF9]">
                        {i + 1}
                      </span>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Controls */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#D6BFA5]/40 pt-6">
              {step > 1 && step !== 7 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#D6BFA5] px-5 py-3 text-sm font-semibold text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
              ) : (
                <div />
              )}

              {step < 8 ? (
                <button
                  type="button"
                  disabled={saving || generatingWorld}
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {step === 6 ? 'Generate My World' : 'Continue'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleFinish(true)}
                    className="rounded-2xl border border-[#D6BFA5] px-5 py-3 text-sm font-semibold text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
                  >
                    Skip Tutorial
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleFinish(false)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Enter My Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
