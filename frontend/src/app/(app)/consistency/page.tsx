'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CloudRain,
  Flame,
  HeartHandshake,
  Loader2,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing, StatusPill } from '@/components/ui/UiElements';
import { consistencyApi, extractApiError } from '@/lib/api';

const WORLD_RULES = [
  ['Consistent activity', 'World flourishes & blossoms bloom'],
  ['Daily goals completed', 'Island energy increases'],
  ['One missed day', 'Growth pauses gently (no punishment)'],
  ['Repeated inactivity', 'Energy decreases & gentle mist appears'],
  ['Extended inactivity', 'Construction slows & Recovery Mode activates'],
  ['Recovery completed', 'World recovers & energy restores'],
];

export default function ConsistencyPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const consistencyQuery = useQuery({
    queryKey: ['consistency'],
    queryFn: consistencyApi.get,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['consistency'] });
    queryClient.invalidateQueries({ queryKey: ['world'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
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
              {data.streakDays} active day streak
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
                    ? 'Your world has slowed down. Let’s bring it back to life.'
                    : 'Recovery Missions & Gentle Resilience'}
                </h3>
                <p className="text-xs text-[#907B67]">
                  {data.recoveryModeActive
                    ? 'Complete any small achievable mission below to restore energy and brighten your island.'
                    : 'Recovery missions automatically activate when multiple days are missed — zero shame, no lost items.'}
                </p>
              </div>
            </div>
          </div>

          {data.recoveryMissions.length === 0 ? (
            <div className="rounded-2xl bg-[#A8B9A0]/20 p-6 text-center space-y-2">
              <Sparkles className="mx-auto h-7 w-7 text-[#244B3C]" />
              <p className="font-bold text-sm text-[#19392E]">
                Your island is healthy — no recovery missions needed right now!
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

          {/* Hackathon Demo Control for Testing Decline -> Recovery */}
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
