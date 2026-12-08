'use client';

import React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Coins,
  Flame,
  HeartHandshake,
  Loader2,
  Sparkles,
  Store,
  Timer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing, StatusPill } from '@/components/ui/UiElements';
import { CozyWorldCanvas } from '@/components/world/CozyWorldCanvas';
import { analyticsApi, extractApiError, onboardingApi, tasksApi } from '@/lib/api';

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: analyticsApi.getDashboard,
  });

  const weeklyQuery = useQuery({
    queryKey: ['analytics-weekly'],
    queryFn: analyticsApi.getWeekly,
  });

  const completeTaskMutation = useMutation({
    mutationFn: (taskId: string) => tasksApi.complete(taskId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
      if (!res.alreadyCompleted) {
        pushToast(`Task completed! Earned +${res.coinsAwarded} HABITERRA Coins.`);
      }
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const dismissTutorialMutation = useMutation({
    mutationFn: () => onboardingApi.save({ tutorialCompleted: true }),
    onSuccess: () => {
      void refreshUser();
      pushToast('Interactive guide marked complete!', 'info');
    },
  });

  if (dashboardQuery.isLoading) {
    return (
      <div className="flex h-72 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
      </div>
    );
  }

  const data = dashboardQuery.data;
  if (!data) return null;

  const firstName = user?.fullName.split(' ')[0] || 'Scholar';

  return (
    <div className="space-y-6">
      {/* Recovery Banner if active */}
      {data.consistency.recoveryModeActive && (
        <div className="rounded-[24px] border border-[#EBC8C8] bg-[#F3DEDC]/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFFDF9] text-[#244B3C]">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#244B3C]">
                Your world has slowed down. Let’s bring it back to life.
              </h2>
              <p className="text-sm text-[#594536]">
                {data.consistency.recoveryMissionsCount} gentle recovery missions are ready — no pressure, just one small step.
              </p>
            </div>
          </div>
          <Link
            href="/consistency"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-2.5 text-xs font-bold text-[#FFFDF9] shrink-0"
          >
            Start Recovery
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Interactive Tutorial Card if not yet completed */}
      {user && !user.tutorialCompleted && (
        <div className="habiterra-card p-5 bg-[#FFFDF9] border-[#A8B9A0]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#244B3C]" />
              <h2 className="font-bold text-sm text-[#244B3C]">
                Starter Guide — Grow Your First Asset
              </h2>
            </div>
            <button
              onClick={() => dismissTutorialMutation.mutate()}
              className="text-xs font-semibold text-[#907B67] hover:text-[#244B3C] cursor-pointer"
            >
              Mark Complete / Dismiss
            </button>
          </div>
          <div className="grid sm:grid-cols-4 gap-2.5 text-xs">
            {[
              { label: '1. Create & finish a task', href: '/tasks' },
              { label: '2. Complete a focus sprint', href: '/focus' },
              { label: '3. Buy a tree in Marketplace', href: '/marketplace' },
              { label: '4. Place it in My World', href: '/world' },
            ].map((step) => (
              <Link
                key={step.href}
                href={step.href}
                className="rounded-xl bg-[#F7F1E8] px-3.5 py-2.5 font-semibold text-[#594536] hover:bg-[#A8B9A0]/25 transition flex items-center justify-between"
              >
                <span>{step.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#244B3C]" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Personalized Greeting + Top Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#244B3C]">
            {getGreeting()}, {firstName}.
          </h2>
          <p className="mt-0.5 text-sm text-[#907B67]">
            Ready to grow your world today?
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/focus"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E]"
          >
            <Timer className="h-4 w-4" />
            Start Focus Session
          </Link>
          <Link
            href="/tasks"
            className="inline-flex items-center gap-2 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#594536] hover:bg-[#F7F1E8]"
          >
            Manage Tasks
          </Link>
        </div>
      </div>

      {/* Top 3 KPI Summary Cards */}
      <div className="grid gap-5 md:grid-cols-3">
        {/* Today's Progress */}
        <div className="habiterra-card p-6 flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
              Today’s Progress
            </p>
            <p className="text-2xl font-extrabold text-[#244B3C]">
              {data.todayProgress.completed} / {data.todayProgress.total || 0} Tasks
            </p>
            <p className="text-xs text-[#594536]">
              {data.todayProgress.remaining} remaining · Daily goal: {data.todayProgress.dailyGoalTarget} tasks
            </p>
          </div>
          <CircularProgressRing
            percentage={data.todayProgress.percentage}
            size={84}
            strokeWidth={8}
            sublabel="Today"
          />
        </div>

        {/* Coin Wallet Preview */}
        <div className="habiterra-card p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                Coin Wallet
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[#244B3C]">
                {data.wallet.balance.toLocaleString()} Coins
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3DEDC] text-[#244B3C]">
              <Coins className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="rounded-full bg-[#A8B9A0]/25 px-3 py-1 font-bold text-[#19392E]">
              +{data.wallet.earnedToday} earned today
            </span>
            <Link href="/marketplace" className="inline-flex items-center gap-1 font-bold text-[#244B3C] hover:underline">
              <Store className="h-3.5 w-3.5" />
              Marketplace
            </Link>
          </div>
        </div>

        {/* Consistency Indicator */}
        <div className="habiterra-card p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                Consistency
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[#244B3C]">
                {data.consistency.score}% Score
              </p>
            </div>
            <StatusPill health={data.consistency.islandHealth} />
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-[#594536]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Flame className="h-4 w-4 text-[#244B3C]" />
              {data.consistency.streakDays}d active · {data.consistency.weeklyFocusMinutes}m focus/wk
            </span>
            <Link href="/consistency" className="font-bold text-[#244B3C] hover:underline">
              Details
            </Link>
          </div>
        </div>
      </div>

      {/* Main Split: Today's Commitments + Virtual World Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Today's Commitments */}
        <div className="lg:col-span-5 habiterra-panel p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#244B3C]">Today’s Commitments</h3>
              <Link href="/tasks" className="text-xs font-bold text-[#244B3C] hover:underline">
                View all
              </Link>
            </div>

            {data.commitments.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F1E8] p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-[#594536]">No commitments scheduled yet.</p>
                <p className="text-xs text-[#907B67]">Create a study task to start earning coins.</p>
                <Link
                  href="/tasks"
                  className="inline-block mt-2 rounded-xl bg-[#244B3C] px-4 py-2 text-xs font-semibold text-[#FFFDF9]"
                >
                  Add First Task
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.commitments.slice(0, 5).map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <div
                      key={task._id}
                      className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition ${
                        done
                          ? 'border-[#A8B9A0]/50 bg-[#A8B9A0]/15 opacity-75'
                          : 'border-[#D6BFA5]/50 bg-[#F7F1E8]/60'
                      }`}
                    >
                      <button
                        disabled={done || completeTaskMutation.isPending}
                        onClick={() => completeTaskMutation.mutate(task._id)}
                        className="text-[#244B3C] shrink-0 cursor-pointer disabled:cursor-default"
                        aria-label={`Complete ${task.title}`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 text-[#244B3C]" />
                        ) : (
                          <Circle className="h-5 w-5 text-[#907B67] hover:text-[#244B3C]" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm font-semibold ${
                            done ? 'line-through text-[#907B67]' : 'text-[#594536]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#907B67]">
                          <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5 font-semibold text-[#244B3C]">
                            {task.category}
                          </span>
                          <span className="capitalize">{task.priority}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" />
                            {task.estimatedMinutes}m
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-[#D6BFA5]/40">
            <p className="text-xs font-bold uppercase tracking-wider text-[#907B67] mb-2">
              Recent Wallet Activity
            </p>
            <div className="space-y-1.5">
              {data.wallet.recentTransactions.slice(0, 3).map((tx) => (
                <div key={tx._id} className="flex items-center justify-between text-xs">
                  <span className="truncate text-[#594536] max-w-[72%]">{tx.description}</span>
                  <span
                    className={`font-bold ${
                      tx.type === 'spend' ? 'text-[#907B67]' : 'text-[#244B3C]'
                    }`}
                  >
                    {tx.type === 'spend' ? '-' : '+'}
                    {tx.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Virtual World Preview */}
        <div className="lg:col-span-7 habiterra-panel p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-lg font-bold text-[#244B3C]">{data.world.name}</h3>
              <p className="text-xs text-[#907B67]">
                {data.worldObjects.length} structures & trees · Happiness{' '}
                {data.world.cityMetrics?.happinessScore ?? 55}/100 · Level {data.world.expansionLevel}
              </p>
            </div>
            <Link
              href="/world"
              className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-4 py-2.5 text-xs font-bold text-[#FFFDF9] hover:bg-[#19392E]"
            >
              Visit My City
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <CozyWorldCanvas world={data.world} objects={data.worldObjects} zoom={0.98} />
          {data.world.cityMetrics?.recommendations?.[0] && (
            <p className="mt-3 rounded-2xl bg-[#F7F1E8] px-3.5 py-2 text-xs text-[#594536]">
              <strong>City Tip:</strong> {data.world.cityMetrics.recommendations[0]}
            </p>
          )}
        </div>
      </div>

      {/* Productivity Analytics Preview */}
      <div className="habiterra-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-bold text-[#244B3C]">Weekly Activity & Focus Minutes</h3>
            <p className="text-xs text-[#907B67]">
              Live 7-day record pulled directly from your completed focus sessions and tasks.
            </p>
          </div>
          <Link href="/analytics" className="text-xs font-bold text-[#244B3C] hover:underline">
            Open Full Analytics →
          </Link>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyQuery.data?.weekly || []}>
              <XAxis dataKey="label" stroke="#907B67" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#907B67" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFDF9',
                  borderColor: '#D6BFA5',
                  borderRadius: '16px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="focusMinutes" name="Focus Minutes" fill="#244B3C" radius={[8, 8, 0, 0]} />
              <Bar dataKey="tasksCompleted" name="Tasks Done" fill="#A8B9A0" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
