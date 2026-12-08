'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BatteryCharging,
  CheckCircle2,
  CloudRain,
  Flame,
  HeartHandshake,
  Loader2,
  Lock,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing, StatusPill } from '@/components/ui/UiElements';
import { WorldAssetSprite } from '@/components/world/WorldSprites';
import { consistencyApi, extractApiError } from '@/lib/api';

const WORLD_RULES = [
  ['Consistent activity', 'Town flourishes & blossoms bloom'],
  ['Daily goals completed', 'Town energy increases'],
  ['One missed day', 'Growth pauses gently (no punishment)'],
  ['Repeated inactivity', 'Energy decreases & gentle mist appears'],
  ['Extended inactivity', 'Construction slows & Recovery Mode activates'],
  ['Recovery completed', 'Town recovers & energy restores'],
];

export default function ConsistencyPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const consistencyQuery = useQuery({
    queryKey: ['consistency'],
    queryFn: consistencyApi.get,
  });

  const [energyLevel, setEnergyLevel] = useState(4);
  const [sleepHours, setSleepHours] = useState(7);
  const [stressLevel, setStressLevel] = useState(2);
  const [workloadLevel, setWorkloadLevel] = useState(3);
  const [checkInNote, setCheckInNote] = useState('');

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['consistency'] });
    queryClient.invalidateQueries({ queryKey: ['world'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-intelligence'] });
  };

  const simulateMissMutation = useMutation({
    mutationFn: () => consistencyApi.simulateMiss(3),
    onSuccess: (res) => {
      invalidateAll();
      pushToast(res.message, 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const completeRecoveryMutation = useMutation({
    mutationFn: (missionId: string) => consistencyApi.completeRecovery(missionId),
    onSuccess: (res) => {
      invalidateAll();
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const checkInMutation = useMutation({
    mutationFn: () =>
      consistencyApi.submitCheckIn({
        energyLevel,
        sleepHours,
        stressLevel,
        workloadLevel,
        checkInNote,
      }),
    onSuccess: (res) => {
      invalidateAll();
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  if (consistencyQuery.isLoading || !consistencyQuery.data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
      </div>
    );
  }

  const data = consistencyQuery.data;

  return (
    <div className="space-y-6">
      {/* Top Overview */}
      <div className="grid gap-5 md:grid-cols-3">
        <div className="habiterra-card p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
              Consistency Score
            </p>
            <p className="mt-1 text-3xl font-extrabold text-[#244B3C]">{data.score}%</p>
            <p className="mt-1 text-xs text-[#594536]">
              {data.streakDays}d streak · {data.lifetimeProductiveDays} lifetime productive days
            </p>
          </div>
          <CircularProgressRing percentage={data.score} size={86} strokeWidth={8} />
        </div>

        <div className="habiterra-card p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                World Energy
              </p>
              <p className="mt-1 text-3xl font-extrabold text-[#244B3C]">{data.energy}%</p>
            </div>
            <StatusPill health={data.islandHealth} />
          </div>
          <div className="mt-4 h-2.5 w-full rounded-full bg-[#F7F1E8] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#244B3C] transition-all duration-500"
              style={{ width: `${data.energy}%` }}
            />
          </div>
        </div>

        <div className="habiterra-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
              Weekly Rhythm
            </p>
            <Flame className="h-5 w-5 text-[#244B3C]" />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-[#F7F1E8] p-2.5">
              <p className="text-[#907B67]">Tasks Done</p>
              <p className="text-base font-extrabold text-[#244B3C]">
                {data.weeklySummary.tasksCompleted}
              </p>
            </div>
            <div className="rounded-xl bg-[#F7F1E8] p-2.5">
              <p className="text-[#907B67]">Focus Time</p>
              <p className="text-base font-extrabold text-[#244B3C]">
                {data.weeklySummary.focusMinutes}m
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Today's Daily Consistency Requirement */}
      {data.dailyConsistencySummary && (
        <div className="habiterra-panel p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-[#244B3C] inline-flex items-center gap-2">
                <Flame className="h-5 w-5" />
                Today&apos;s Daily Consistency ({data.dailyConsistencySummary.dateKey})
              </h3>
              <p className="text-xs text-[#907B67]">
                Complete your daily focus requirement to earn +10 Coins once per calendar day and grow your streak.
              </p>
            </div>
            <span
              className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                data.dailyConsistencySummary.completedToday
                  ? 'bg-[#244B3C] text-[#FFFDF9]'
                  : 'bg-[#F3DEDC] text-[#594536]'
              }`}
            >
              {data.dailyConsistencySummary.completedToday
                ? 'Completed Today (+10 Coins Earned)'
                : `${data.dailyConsistencySummary.remainingFocusMinutes}m Remaining`}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Required Duration</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {data.dailyConsistencySummary.requiredFocusMinutes} min
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Completed Focus</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {data.dailyConsistencySummary.completedFocusMinutes} min
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Daily Reward</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                +{data.dailyConsistencySummary.dailyRewardCoins} Coins
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Current Streak</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {data.dailyConsistencySummary.streakDays} day(s)
              </p>
            </div>
          </div>

          {data.dailyConsistencySummary.tasks.length === 0 ? (
            <div className="rounded-2xl bg-[#F7F1E8] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[#594536]">
                No Daily Consistency tasks yet. Create one in Tasks and pair it with Focus Sessions!
              </span>
              <Link
                href="/tasks"
                className="rounded-xl bg-[#244B3C] px-3.5 py-2 font-bold text-[#FFFDF9]"
              >
                Create Daily Task
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {data.dailyConsistencySummary.tasks.map((dt) => (
                <div
                  key={dt.taskId}
                  className="rounded-2xl border border-[#D6BFA5]/60 bg-[#FFFDF9] p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-bold text-sm text-[#244B3C]">{dt.title}</p>
                    <p className="text-xs text-[#907B67]">
                      {dt.completedFocusMinutes}/{dt.requiredFocusMinutes}m · {dt.completedSessions}/
                      {dt.requiredSessions} sessions ·{' '}
                      {dt.completedToday ? 'Done Today' : `${dt.remainingMinutes}m left`}
                    </p>
                  </div>
                  {dt.completedToday ? (
                    <span className="rounded-full bg-[#A8B9A0]/30 px-2.5 py-1 text-[11px] font-bold text-[#19392E]">
                      Qualified
                    </span>
                  ) : (
                    <Link
                      href={`/focus?taskId=${dt.taskId}`}
                      className="rounded-xl bg-[#244B3C] px-3 py-1.5 text-xs font-bold text-[#FFFDF9]"
                    >
                      Start Focus
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Permanent Consistency Milestone Rewards */}
      <div className="habiterra-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#244B3C] inline-flex items-center gap-2">
              <Award className="h-5 w-5" />
              Permanent Consistency Milestones
            </h3>
            <p className="text-xs text-[#907B67]">
              Qualifying productive days require completing a planned priority task or a 10+ min focus session. Once unlocked, rewards remain in your Inventory forever.
            </p>
          </div>
          <span className="rounded-full bg-[#F7F1E8] px-3.5 py-1 text-xs font-bold text-[#244B3C]">
            Current Streak: {data.streakDays}d · Lifetime: {data.lifetimeProductiveDays}d
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.milestones.map((m) => (
            <div
              key={m.days}
              className={`rounded-2xl border p-4 flex flex-col justify-between ${
                m.unlocked
                  ? 'border-[#244B3C] bg-[#A8B9A0]/20'
                  : 'border-[#D6BFA5]/50 bg-[#F7F1E8]/65'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="rounded-full bg-[#FFFDF9] px-2.5 py-0.5 font-bold text-[#244B3C]">
                    {m.days} Days
                  </span>
                  {m.unlocked ? (
                    <span className="inline-flex items-center gap-1 font-bold text-[#19392E]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#907B67]">
                      <Lock className="h-3 w-3" />
                      {m.progressPercent}%
                    </span>
                  )}
                </div>

                <div className="mx-auto my-2 h-20 w-20 flex items-center justify-center">
                  <WorldAssetSprite spriteKey={m.slug} health="flourishing" />
                </div>

                <h4 className="font-bold text-sm text-[#244B3C] text-center">{m.name}</h4>
              </div>

              <div className="mt-3">
                <div className="h-1.5 w-full rounded-full bg-[#FFFDF9] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#244B3C]"
                    style={{ width: `${m.progressPercent}%` }}
                  />
                </div>
                {m.unlocked && (
                  <Link
                    href="/inventory"
                    className="mt-2 block text-center text-[11px] font-bold text-[#244B3C] hover:underline"
                  >
                    Place from Inventory →
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Optional Daily Energy & Recovery Check-In */}
      <div className="habiterra-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-[#244B3C] inline-flex items-center gap-2">
              <BatteryCharging className="h-5 w-5" />
              Daily Energy & Recovery Check-In (Optional)
            </h3>
            <p className="text-xs text-[#907B67]">
              Share how you feel today so HABITERRA can recommend sustainable breaks or recovery pacing — resting never removes permanent rewards.
            </p>
          </div>
          {data.todayCheckIn?.energyLevel && (
            <span className="rounded-full bg-[#A8B9A0]/30 px-3 py-1 text-xs font-bold text-[#19392E]">
              Logged today (Energy {data.todayCheckIn.energyLevel}/5)
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
            <label className="font-bold text-[#244B3C]">Energy Level: {energyLevel}/5</label>
            <input
              type="range"
              min={1}
              max={5}
              value={energyLevel}
              onChange={(e) => setEnergyLevel(Number(e.target.value))}
              className="mt-2 w-full accent-[#244B3C]"
            />
          </div>
          <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
            <label className="font-bold text-[#244B3C]">Sleep Duration: {sleepHours} hrs</label>
            <input
              type="range"
              min={3}
              max={12}
              step={0.5}
              value={sleepHours}
              onChange={(e) => setSleepHours(Number(e.target.value))}
              className="mt-2 w-full accent-[#244B3C]"
            />
          </div>
          <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
            <label className="font-bold text-[#244B3C]">Stress Level: {stressLevel}/5</label>
            <input
              type="range"
              min={1}
              max={5}
              value={stressLevel}
              onChange={(e) => setStressLevel(Number(e.target.value))}
              className="mt-2 w-full accent-[#244B3C]"
            />
          </div>
          <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
            <label className="font-bold text-[#244B3C]">Workload Feel: {workloadLevel}/5</label>
            <input
              type="range"
              min={1}
              max={5}
              value={workloadLevel}
              onChange={(e) => setWorkloadLevel(Number(e.target.value))}
              className="mt-2 w-full accent-[#244B3C]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={checkInNote}
            onChange={(e) => setCheckInNote(e.target.value)}
            placeholder="Optional reflection (e.g., exam week tiredness, slept late)..."
            className="flex-1 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2.5 text-sm"
          />
          <button
            onClick={() => checkInMutation.mutate()}
            disabled={checkInMutation.isPending}
            className="rounded-2xl bg-[#244B3C] px-5 py-2.5 text-xs font-bold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
          >
            Save Daily Check-In
          </button>
        </div>

        {data.checkInGuidance && (
          <div className="rounded-2xl bg-[#F3DEDC]/65 border border-[#EBC8C8] p-4 space-y-1.5 text-xs text-[#594536]">
            <p className="font-bold text-[#244B3C] capitalize">
              Recommended Pacing: {data.checkInGuidance.suggestedMode} day
            </p>
            {data.checkInGuidance.recommendations.map((r, i) => (
              <p key={i}>• {r}</p>
            ))}
          </div>
        )}
      </div>

      {/* Disclaimer */}
      <p className="text-xs text-[#907B67] px-1">{data.disclaimer}</p>

      {/* Recovery Mode & Missions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 habiterra-panel p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3DEDC] text-[#244B3C]">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#244B3C]">
                  {data.recoveryModeActive
                    ? 'Your town has slowed down. Let’s bring it back to life.'
                    : 'Recovery Missions & Gentle Resilience'}
                </h3>
                <p className="text-xs text-[#907B67]">
                  {data.recoveryModeActive
                    ? 'Complete any small achievable mission below to restore energy and brighten your village.'
                    : 'Recovery missions automatically activate when multiple days are missed — zero shame, no lost items.'}
                </p>
              </div>
            </div>
          </div>

          {data.recoveryMissions.length === 0 ? (
            <div className="rounded-2xl bg-[#A8B9A0]/20 p-6 text-center space-y-2">
              <Sparkles className="mx-auto h-7 w-7 text-[#244B3C]" />
              <p className="font-bold text-sm text-[#19392E]">
                Your town is healthy — no recovery missions needed right now!
              </p>
              <p className="text-xs text-[#594536]">
                Want to test or demonstrate how HABITERRA handles missed commitments? Use the simulation panel.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.recoveryMissions.map((mission) => (
                <div
                  key={mission._id}
                  className="rounded-2xl border border-[#D6BFA5]/60 bg-[#F7F1E8]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#FFFDF9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#244B3C]">
                        {mission.missionType}
                      </span>
                      <h4 className="font-bold text-sm text-[#244B3C]">{mission.title}</h4>
                    </div>
                    <p className="mt-1 text-xs text-[#594536]">{mission.description}</p>
                    <p className="mt-1 text-[11px] font-semibold text-[#907B67]">
                      Restores +{mission.energyRestore}% energy · +{mission.rewardCoins} coins
                    </p>
                  </div>
                  <button
                    disabled={completeRecoveryMutation.isPending}
                    onClick={() => completeRecoveryMutation.mutate(mission._id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#244B3C] px-4 py-2.5 text-xs font-bold text-[#FFFDF9] hover:bg-[#19392E] shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Complete Recovery
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#D6BFA5]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#907B67]">
              <span className="font-bold text-[#594536]">Demo & Verification Control:</span>{' '}
              Simulate 3 missed commitment days to observe slowed world state & recovery flow.
            </div>
            <button
              onClick={() => simulateMissMutation.mutate()}
              disabled={simulateMissMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2 text-xs font-bold text-[#594536] hover:bg-[#F3DEDC]/60 cursor-pointer"
            >
              <CloudRain className="h-3.5 w-3.5" />
              Simulate Missed Commitments
            </button>
          </div>
        </div>

        {/* World Condition Rules */}
        <div className="lg:col-span-5 habiterra-panel p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#244B3C]" />
            <h3 className="text-base font-bold text-[#244B3C]">World Condition Rules</h3>
          </div>
          <div className="space-y-2.5">
            {WORLD_RULES.map(([behavior, effect]) => (
              <div
                key={behavior}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#F7F1E8] px-4 py-3 text-xs"
              >
                <span className="font-bold text-[#244B3C]">{behavior}</span>
                <span className="text-right text-[#594536]">{effect}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
