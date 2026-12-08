'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Award,
  Brain,
  Coins,
  Flame,
  Loader2,
  Timer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi } from '@/lib/api';

const PIE_COLORS = ['#244B3C', '#A8B9A0', '#D6BFA5', '#EBC8C8', '#594536', '#907B67'];

export default function AnalyticsPage() {
  const overviewQuery = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: analyticsApi.getOverview,
  });

  const weeklyQuery = useQuery({
    queryKey: ['analytics-weekly'],
    queryFn: analyticsApi.getWeekly,
  });

  const categoriesQuery = useQuery({
    queryKey: ['analytics-categories'],
    queryFn: analyticsApi.getCategories,
  });

  const intelligenceQuery = useQuery({
    queryKey: ['analytics-intelligence'],
    queryFn: analyticsApi.getIntelligence,
  });

  if (
    overviewQuery.isLoading ||
    weeklyQuery.isLoading ||
    categoriesQuery.isLoading ||
    intelligenceQuery.isLoading
  ) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
      </div>
    );
  }

  const overview = overviewQuery.data;
  const weekly = weeklyQuery.data?.weekly || [];
  const heatmap = weeklyQuery.data?.heatmap || [];
  const categories = (categoriesQuery.data || []).filter(
    (c) => c.totalTasks > 0 || c.focusMinutes > 0
  );
  const intel = intelligenceQuery.data;

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Total Focus Time',
            val: `${overview?.totalFocusHours ?? 0} hrs`,
            sub: `${overview?.focusSessionCount ?? 0} completed sessions`,
            icon: Timer,
          },
          {
            label: 'Completion Rate',
            val: `${overview?.completionRate ?? 0}%`,
            sub: `${overview?.completedTasks ?? 0} of ${overview?.totalTasks ?? 0} tasks`,
            icon: Flame,
          },
          {
            label: 'Coins Earned / Spent',
            val: `${overview?.wallet.totalEarned ?? 0}`,
            sub: `${overview?.wallet.totalSpent ?? 0} invested in town`,
            icon: Coins,
          },
          {
            label: 'World Objects',
            val: `${overview?.worldObjectsCount ?? 0}`,
            sub: `${overview?.achievements.length ?? 0} achievements unlocked`,
            icon: Award,
          },
        ].map((card) => (
          <div key={card.label} className="habiterra-card p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[#907B67]">
              <span>{card.label}</span>
              <card.icon className="h-4 w-4 text-[#244B3C]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#244B3C]">{card.val}</p>
            <p className="mt-0.5 text-xs text-[#594536]">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Productivity Intelligence Engine Section */}
      {intel && (
        <div className="habiterra-panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3DEDC] px-3 py-1 text-[11px] font-bold text-[#594536]">
                <Brain className="h-3.5 w-3.5 text-[#244B3C]" />
                Productivity Intelligence Engine
              </span>
              <h2 className="mt-2 text-xl font-bold text-[#244B3C]">
                Statistical Pattern Detection & Behavioral Analytics
              </h2>
              <p className="text-xs text-[#907B67]">
                Calculated deterministically from your real tasks, focus durations, postponements, and quiz logs.
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] px-4 py-2.5 text-xs text-[#594536]">
              <strong>Workload Ratio:</strong> {intel.metrics.workloadRatio}× ({intel.metrics.todayPendingMinutes}m / {intel.metrics.availableMinutes}m)
            </div>
          </div>

          {/* Decision Tree Rule + Verified Narrative */}
          <div className="rounded-2xl bg-[#19392E] p-4 text-[#FFFDF9] space-y-1.5">
            <p className="text-xs font-bold text-[#EBC8C8]">{intel.decisionRule}</p>
            {intel.narrativeSummary && (
              <p className="text-xs text-[#F7F1E8]/90 leading-relaxed">
                {intel.narrativeSummary}
              </p>
            )}
          </div>

          {/* Fine-grained Statistical Metrics */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Postponement Rate</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {intel.metrics.postponementRate}%
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Avg Completion Delay</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {intel.metrics.avgCompletionDelayHours === null
                  ? 'N/A'
                  : `${intel.metrics.avgCompletionDelayHours}h`}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Avg Focus & Interrupts</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {intel.metrics.avgFocusMinutes}m · {intel.metrics.totalInterruptions} int
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Quiz Retention (Imm/Del)</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {intel.metrics.immediateRetentionAvg ?? '—'}% / {intel.metrics.delayedRetentionAvg ?? '—'}%
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5">
              <p className="text-[#907B67]">Duration Slope</p>
              <p className="mt-1 text-lg font-extrabold text-[#244B3C]">
                {intel.metrics.durationCalibrationSlope}×
              </p>
            </div>
          </div>

          {/* Moving Average (SMA7) vs EMA Chart + Time Slot Analysis */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-[#D6BFA5]/50 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#244B3C] mb-2 inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5" />
                7-Day Moving Average (SMA) vs Exponential Moving Average (EMA)
              </p>
              {intel.trends.length < 2 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[#907B67]">
                  Not enough data yet — log at least 2 active days to plot SMA/EMA curves.
                </div>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={intel.trends}>
                      <XAxis dataKey="dateKey" stroke="#907B67" fontSize={10} tickLine={false} />
                      <YAxis stroke="#907B67" fontSize={10} tickLine={false} />
                      <Tooltip />
                      <Line type="monotone" dataKey="sma7" name="7-Day SMA" stroke="#A8B9A0" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="ema" name="EMA (α=0.35)" stroke="#244B3C" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[#D6BFA5]/50 bg-[#FFFDF9] p-4 space-y-2.5">
              <p className="text-xs font-bold text-[#244B3C]">Productivity by Time of Day</p>
              {intel.timeSlots.map((slot) => (
                <div key={slot.key} className="rounded-xl bg-[#F7F1E8] px-3 py-2 text-xs flex justify-between">
                  <span className="font-semibold text-[#594536]">{slot.label}</span>
                  <span className="font-bold text-[#244B3C]">
                    {slot.tasks} tasks · {slot.focusMin}m
                  </span>
                </div>
              ))}
              {intel.behavioralClusters && (
                <div className="rounded-xl bg-[#A8B9A0]/20 px-3 py-2 text-[11px] text-[#19392E]">
                  <strong>K-Means & DBSCAN:</strong> {intel.behavioralClusters.clusterCount} behavioral study clusters detected
                  {intel.behavioralClusters.anomalyDays.length > 0
                    ? ` · Outlier day(s): ${intel.behavioralClusters.anomalyDays.join(', ')}`
                    : ' · No anomaly days flagged.'}
                </div>
              )}
            </div>
          </div>

          {/* 6 Explainable Statistical Pattern Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {intel.insights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-2xl border border-[#D6BFA5]/60 bg-[#F7F1E8]/65 p-4 flex flex-col justify-between space-y-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase">
                    <span className="text-[#907B67]">{ins.observationPeriod}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        ins.sufficientData
                          ? 'bg-[#A8B9A0]/35 text-[#19392E]'
                          : 'bg-[#F3DEDC] text-[#594536]'
                      }`}
                    >
                      {ins.confidence} ({ins.observationCount} obs)
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold text-[#244B3C]">{ins.title}</h4>
                  <p className="text-[11px] text-[#907B67]">{ins.method}</p>
                  <p className="mt-2 text-xs font-bold text-[#594536]">{ins.detectedPattern}</p>
                  <p className="mt-1 text-xs text-[#594536]">{ins.supportingEvidence}</p>
                </div>
                <p className="pt-2 border-t border-[#D6BFA5]/40 text-[11px] font-semibold text-[#244B3C]">
                  Action: {ins.recommendedAction}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing Weekly Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="habiterra-panel p-6">
          <h3 className="text-base font-bold text-[#244B3C] mb-1">
            Daily Focus Duration & Task Completions
          </h3>
          <p className="text-xs text-[#907B67] mb-4">Last 7 days from MongoDB records</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly}>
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
                <Bar dataKey="tasksCompleted" name="Tasks Completed" fill="#A8B9A0" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="habiterra-panel p-6">
          <h3 className="text-base font-bold text-[#244B3C] mb-1">
            Consistency Score & Coin Flow
          </h3>
          <p className="text-xs text-[#907B67] mb-4">7-day earning vs spending momentum</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weekly}>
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
                <Line
                  type="monotone"
                  dataKey="consistencyScore"
                  name="Consistency %"
                  stroke="#244B3C"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="coinsEarned"
                  name="Coins Earned"
                  stroke="#A8B9A0"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="coinsSpent"
                  name="Coins Spent"
                  stroke="#D6BFA5"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Pie Chart + 28-Day Heatmap */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 habiterra-panel p-6">
          <h3 className="text-base font-bold text-[#244B3C] mb-1">Category Distribution</h3>
          <p className="text-xs text-[#907B67] mb-4">Tasks & focus effort across subjects</p>
          {categories.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-[#907B67]">
              Complete tasks or focus sessions to see category breakdown.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="totalTasks"
                    nameKey="category"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {categories.map((entry, index) => (
                      <Cell
                        key={entry.category}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 habiterra-panel p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#244B3C]">28-Day Activity Heatmap</h3>
            <p className="text-xs text-[#907B67]">
              Each rounded tile represents a day’s completed tasks and focus rhythm.
            </p>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {heatmap.map((cell) => {
              const intensity =
                cell.count >= 3 || cell.focusMinutes >= 45
                  ? 'bg-[#244B3C] text-[#FFFDF9]'
                  : cell.count >= 1 || cell.focusMinutes >= 15
                  ? 'bg-[#A8B9A0] text-[#19392E]'
                  : 'bg-[#F7F1E8] text-[#907B67]';
              return (
                <div
                  key={cell.dateKey}
                  title={`${cell.dateKey}: ${cell.count} activities, ${cell.focusMinutes}m focus`}
                  className={`aspect-square rounded-2xl flex flex-col items-center justify-center text-[10px] font-bold ${intensity}`}
                >
                  <span>{cell.dateKey.slice(-2)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Unlocked Achievements */}
      {(overview?.achievements?.length || 0) > 0 && (
        <div className="habiterra-panel p-6">
          <h3 className="text-base font-bold text-[#244B3C] mb-3">Unlocked Achievements</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {overview?.achievements.map((ach) => (
              <div
                key={ach._id}
                className="rounded-2xl bg-[#F3DEDC]/60 border border-[#EBC8C8] p-4 flex items-start gap-3"
              >
                <Award className="h-5 w-5 text-[#244B3C] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-[#244B3C]">{ach.title}</p>
                  <p className="text-xs text-[#594536] mt-0.5">{ach.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
