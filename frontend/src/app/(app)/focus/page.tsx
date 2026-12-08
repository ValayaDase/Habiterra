'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Coins,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer as TimerIcon,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing } from '@/components/ui/UiElements';
import { extractApiError, focusApi, tasksApi } from '@/lib/api';
import type { TaskCategory } from '@/types/habiterra';

const PRESETS = [15, 25, 30, 50];

export default function FocusPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [plannedMinutes, setPlannedMinutes] = useState(25);
  const [customMinutes, setCustomMinutes] = useState(20);
  const [title, setTitle] = useState('Deep Study Sprint');
  const [category, setCategory] = useState<TaskCategory>('Academics');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const focusQuery = useQuery({
    queryKey: ['focus'],
    queryFn: focusApi.getState,
  });

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'pending-for-focus'],
    queryFn: () => tasksApi.list({ status: 'pending' }),
  });

  const activeSession = focusQuery.data?.activeSession ?? null;

  // Accurate timestamp-based tick (never drifts if tab sleeps or page refreshes!)
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['focus'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
  };

  const startMutation = useMutation({
    mutationFn: focusApi.start,
    onSuccess: () => {
      setNowMs(Date.now());
      invalidate();
      pushToast('Focus session started! Stay calm and steady.');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const pauseMutation = useMutation({
    mutationFn: focusApi.pause,
    onSuccess: () => {
      invalidate();
      pushToast('Session paused.', 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const resumeMutation = useMutation({
    mutationFn: focusApi.resume,
    onSuccess: () => {
      setNowMs(Date.now());
      invalidate();
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const completeMutation = useMutation({
    mutationFn: focusApi.complete,
    onSuccess: (res) => {
      invalidate();
      pushToast(res.message, res.rewardEligible ? 'success' : 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: focusApi.cancel,
    onSuccess: () => {
      invalidate();
      pushToast('Session reset.', 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  // Compute exact elapsed seconds from server timestamps
  let elapsedSeconds = 0;
  if (activeSession) {
    if (activeSession.status === 'paused') {
      elapsedSeconds = activeSession.accumulatedActiveSeconds;
    } else {
      const resumedAt = new Date(activeSession.lastResumedAt).getTime();
      const delta = Math.max(0, Math.floor((nowMs - resumedAt) / 1000));
      elapsedSeconds = activeSession.accumulatedActiveSeconds + delta;
    }
  }

  const totalTargetSeconds = (activeSession?.plannedMinutes ?? plannedMinutes) * 60;
  const remainingSeconds = Math.max(0, totalTargetSeconds - elapsedSeconds);
  const progressPercent = Math.min(100, (elapsedSeconds / Math.max(1, totalTargetSeconds)) * 100);

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  const handleSelectTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    const found = tasksQuery.data?.find((t) => t._id === taskId);
    if (found) {
      setTitle(found.title);
      setCategory(found.category);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Main Interactive Focus Ring */}
      <div className="lg:col-span-7 habiterra-panel p-6 sm:p-8 flex flex-col items-center text-center space-y-6">
        <div className="flex items-center gap-2 rounded-full bg-[#F7F1E8] px-4 py-1.5 text-xs font-bold text-[#244B3C]">
          <TimerIcon className="h-4 w-4" />
          <span>
            {activeSession
              ? `${activeSession.category} · ${activeSession.title}`
              : 'Prepare Your Focus Block'}
          </span>
        </div>

        <CircularProgressRing
          percentage={activeSession ? progressPercent : 0}
          size={230}
          strokeWidth={14}
          label={`${mins}:${secs}`}
          sublabel={
            activeSession
              ? activeSession.status === 'paused'
                ? 'Paused'
                : 'Remaining'
              : `${plannedMinutes} min sprint`
          }
        />

        {!activeSession ? (
          <div className="w-full max-w-md space-y-4 text-left">
            <div>
              <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                Preset Duration
              </label>
              <div className="grid grid-cols-5 gap-2">
                {PRESETS.map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setPlannedMinutes(p)}
                    className={`rounded-2xl border py-2.5 text-xs font-bold cursor-pointer ${
                      plannedMinutes === p
                        ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                        : 'border-[#D6BFA5] bg-[#F7F1E8]/60 text-[#594536]'
                    }`}
                  >
                    {p}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPlannedMinutes(customMinutes)}
                  className={`rounded-2xl border py-2.5 text-xs font-bold cursor-pointer ${
                    !PRESETS.includes(plannedMinutes)
                      ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                      : 'border-[#D6BFA5] bg-[#F7F1E8]/60 text-[#594536]'
                  }`}
                >
                  Custom
                </button>
              </div>
              {!PRESETS.includes(plannedMinutes) && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={customMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(180, Number(e.target.value) || 15));
                      setCustomMinutes(val);
                      setPlannedMinutes(val);
                    }}
                    className="w-28 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-1.5 text-sm"
                  />
                  <span className="text-xs text-[#907B67]">minutes (10+ min earns coins)</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                Connect to a Task (Optional)
              </label>
              <select
                value={selectedTaskId}
                onChange={(e) => handleSelectTask(e.target.value)}
                className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
              >
                <option value="">Standalone Focus Session</option>
                {(tasksQuery.data || []).map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.title} ({t.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                  Session Focus
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
                >
                  {['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <button
              onClick={() =>
                startMutation.mutate({
                  taskId: selectedTaskId || undefined,
                  title: title.trim() || 'Deep Study Sprint',
                  category,
                  plannedMinutes,
                })
              }
              disabled={startMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3.5 text-sm font-bold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
            >
              <Play className="h-4 w-4" />
              Start Focus Session
            </button>
          </div>
        ) : (
          <div className="space-y-4 w-full max-w-md">
            <p className="text-xs text-[#907B67]">
              Timestamp-synced: safe to switch tabs or refresh — your elapsed time ({Math.floor(elapsedSeconds / 60)}m {elapsedSeconds % 60}s) is preserved server-side.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {activeSession.status === 'active' ? (
                <button
                  onClick={() => pauseMutation.mutate(activeSession._id)}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-5 py-3 text-sm font-semibold text-[#594536] cursor-pointer"
                >
                  <Pause className="h-4 w-4" />
                  Pause
                </button>
              ) : (
                <button
                  onClick={() => resumeMutation.mutate(activeSession._id)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#A8B9A0]/35 px-5 py-3 text-sm font-semibold text-[#19392E] cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Resume
                </button>
              )}

              <button
                onClick={() => completeMutation.mutate(activeSession._id)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                Complete Session
              </button>

              <button
                onClick={() => cancelMutation.mutate(activeSession._id)}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#EBC8C8] px-4 py-3 text-sm font-semibold text-[#9b4444] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Reward Rules & Session History */}
      <div className="lg:col-span-5 space-y-6">
        <div className="habiterra-card p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#244B3C]">
            <Coins className="h-4 w-4" />
            <span>Server-Verified Focus Rewards</span>
          </div>
          <div className="space-y-2 text-xs">
            {[
              ['15-minute focus sprint', '+10 Coins'],
              ['25-minute Pomodoro sprint', '+18 Coins'],
              ['30-minute DSA session', '+25 Coins'],
              ['50-minute deep work block', '+40 Coins'],
            ].map(([label, reward]) => (
              <div key={label} className="flex justify-between rounded-xl bg-[#F7F1E8] px-3.5 py-2">
                <span className="text-[#594536]">{label}</span>
                <span className="font-bold text-[#244B3C]">{reward}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="habiterra-panel p-6">
          <h3 className="text-base font-bold text-[#244B3C] mb-3">Recent Focus History</h3>
          {(focusQuery.data?.history || []).length === 0 ? (
            <div className="rounded-2xl bg-[#F7F1E8] p-6 text-center text-xs text-[#907B67]">
              <Sparkles className="mx-auto h-6 w-6 mb-2 text-[#A8B9A0]" />
              Complete your first focus session to see your study log here.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {(focusQuery.data?.history || []).map((s) => (
                <div
                  key={s._id}
                  className="flex items-center justify-between rounded-2xl bg-[#F7F1E8] px-4 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#244B3C] truncate">{s.title}</p>
                    <p className="text-[#907B67]">
                      {s.category} · {s.actualMinutes}m ·{' '}
                      <span className="capitalize">{s.status}</span>
                    </p>
                  </div>
                  {s.coinsAwarded > 0 && (
                    <span className="rounded-full bg-[#A8B9A0]/30 px-2.5 py-1 font-bold text-[#19392E] shrink-0">
                      +{s.coinsAwarded}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
