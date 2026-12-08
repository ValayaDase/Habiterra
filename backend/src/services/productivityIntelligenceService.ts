import { GoogleGenAI } from '@google/genai';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { ConsistencyLog } from '../models/ConsistencyLog';
import { FocusSession } from '../models/FocusSession';
import { LearningTopic } from '../models/LearningTopic';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { getDayKey } from '../utils/appHelpers';
import { analyzeRetention } from './learningService';

export interface IntelligenceInsight {
  id: string;
  title: string;
  method: string;
  detectedPattern: string;
  supportingEvidence: string;
  observationPeriod: string;
  observationCount: number;
  confidence: 'insufficient' | 'low' | 'medium' | 'high';
  sufficientData: boolean;
  recommendedAction: string;
}

export function movingAverage(values: number[], windowSize = 7): number[] {
  if (values.length === 0) return [];
  const res: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - windowSize + 1);
    const slice = values.slice(start, i + 1);
    res.push(Number((slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(2)));
  }
  return res;
}

export function exponentialMovingAverage(values: number[], alpha = 0.35): number[] {
  if (values.length === 0) return [];
  const res: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    const prev = res[i - 1];
    res.push(Number((alpha * values[i] + (1 - alpha) * prev).toFixed(2)));
  }
  return res;
}

export function linearRegression(points: Array<{ x: number; y: number }>): {
  slope: number;
  intercept: number;
} {
  if (points.length < 2) return { slope: 1, intercept: 0 };
  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return { slope: 1, intercept: 0 };
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope: Number(slope.toFixed(3)), intercept: Number(intercept.toFixed(2)) };
}

export function kMeansCluster(
  points: number[][],
  k = 3,
  maxIter = 12
): { assignments: number[]; centroids: number[][] } {
  if (points.length === 0) return { assignments: [], centroids: [] };
  const actualK = Math.min(k, points.length);
  const dim = points[0].length;
  const centroids = points.slice(0, actualK).map((p) => [...p]);
  const assignments = new Array<number>(points.length).fill(0);

  const distSq = (a: number[], b: number[]) =>
    a.reduce((s, v, i) => s + (v - (b[i] ?? 0)) ** 2, 0);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < actualK; c++) {
        const d = distSq(points[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = c;
        }
      }
      if (assignments[i] !== bestIdx) {
        assignments[i] = bestIdx;
        changed = true;
      }
    }
    if (!changed) break;

    for (let c = 0; c < actualK; c++) {
      const members = points.filter((_, idx) => assignments[idx] === c);
      if (members.length === 0) continue;
      for (let d = 0; d < dim; d++) {
        centroids[c][d] = Number(
          (members.reduce((s, m) => s + m[d], 0) / members.length).toFixed(2)
        );
      }
    }
  }

  return { assignments, centroids };
}

export function dbscanAnomalies(
  points: number[][],
  eps = 22,
  minPts = 2
): { anomalyIndices: number[] } {
  if (points.length < 4) return { anomalyIndices: [] };
  const dist = (a: number[], b: number[]) =>
    Math.sqrt(a.reduce((s, v, i) => s + (v - (b[i] ?? 0)) ** 2, 0));

  const labels = new Array<number>(points.length).fill(0); // 0 unvisited, -1 noise, >0 cluster
  let clusterId = 0;

  const regionQuery = (idx: number) => {
    const neighbors: number[] = [];
    for (let j = 0; j < points.length; j++) {
      if (dist(points[idx], points[j]) <= eps) neighbors.push(j);
    }
    return neighbors;
  };

  for (let i = 0; i < points.length; i++) {
    if (labels[i] !== 0) continue;
    const neighbors = regionQuery(i);
    if (neighbors.length < minPts) {
      labels[i] = -1;
    } else {
      clusterId += 1;
      labels[i] = clusterId;
      const queue = [...neighbors];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (labels[cur] === -1) labels[cur] = clusterId;
        if (labels[cur] !== 0) continue;
        labels[cur] = clusterId;
        const curNeighbors = regionQuery(cur);
        if (curNeighbors.length >= minPts) {
          queue.push(...curNeighbors);
        }
      }
    }
  }

  const anomalyIndices = labels
    .map((lbl, idx) => (lbl === -1 ? idx : -1))
    .filter((idx) => idx !== -1);

  return { anomalyIndices };
}

export async function generateProductivityIntelligence(userId: string | Types.ObjectId) {
  const [user, tasks, sessions, logs, topics] = await Promise.all([
    User.findById(userId).lean(),
    Task.find({ userId }).lean(),
    FocusSession.find({ userId }).lean(),
    ConsistencyLog.find({ userId }).sort({ dateKey: 1 }).limit(30).lean(),
    LearningTopic.find({ userId }).lean(),
  ]);

  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const pendingTasks = tasks.filter((t) => t.status === 'pending');
  const postponedTasks = tasks.filter((t) => (t.postponedCount || 0) > 0);

  const completionRate =
    tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;
  const postponementRate =
    tasks.length > 0 ? Math.round((postponedTasks.length / tasks.length) * 100) : 0;

  // Average completion delay (hours past dueDate for completed tasks)
  const delaysHours = completedTasks
    .filter((t) => t.completedAt && t.dueDate)
    .map((t) => (new Date(t.completedAt!).getTime() - new Date(t.dueDate).getTime()) / (1000 * 60 * 60));
  const avgCompletionDelayHours = delaysHours.length
    ? Number((delaysHours.reduce((a, b) => a + b, 0) / delaysHours.length).toFixed(1))
    : null;

  // Focus metrics
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const avgFocusMinutes = completedSessions.length
    ? Math.round(
        completedSessions.reduce((s, f) => s + (f.actualMinutes || 0), 0) /
          completedSessions.length
      )
    : 0;
  const totalInterruptions = sessions.reduce(
    (s, f) => s + (f.interruptionsCount || 0),
    0
  );

  // Productivity by time of day
  const slots = {
    morning: { label: 'Morning (5am–12pm)', tasks: 0, focusMin: 0 },
    afternoon: { label: 'Afternoon (12pm–5pm)', tasks: 0, focusMin: 0 },
    evening: { label: 'Evening (5pm–9pm)', tasks: 0, focusMin: 0 },
    night: { label: 'Night (9pm–5am)', tasks: 0, focusMin: 0 },
  };
  const slotOf = (d: Date): keyof typeof slots => {
    const h = d.getHours();
    if (h >= 5 && h < 12) return 'morning';
    if (h >= 12 && h < 17) return 'afternoon';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  };
  for (const t of completedTasks) {
    if (t.completedAt) slots[slotOf(new Date(t.completedAt))].tasks += 1;
  }
  for (const s of completedSessions) {
    const ref = s.completedAt || s.startedAt;
    if (ref) slots[slotOf(new Date(ref))].focusMin += s.actualMinutes || 0;
  }
  const slotRanking = Object.entries(slots)
    .map(([key, v]) => ({ key, ...v, score: v.tasks * 25 + v.focusMin }))
    .sort((a, b) => b.score - a.score);

  // Workload ratio (pending tasks scheduled for today or total pending / dailyHours)
  const todayKey = getDayKey();
  const todayPendingMinutes = pendingTasks
    .filter((t) => getDayKey(new Date(t.dueDate)) <= todayKey)
    .reduce((s, t) => s + t.estimatedMinutes, 0);
  const availableMinutes = Math.round((user?.availability?.dailyHours || 3) * 60);
  const workloadRatio = Number((todayPendingMinutes / Math.max(30, availableMinutes)).toFixed(2));

  // Learning retention
  const retention = analyzeRetention(topics);

  // Daily series for Moving Averages, EMA, K-Means, DBSCAN
  const dailyScores = logs.map(
    (l) => l.tasksCompleted * 20 + Math.round((l.focusMinutes || 0) / 2)
  );
  const sma7 = movingAverage(dailyScores, 7);
  const ema = exponentialMovingAverage(dailyScores, 0.35);

  // Linear regression on task estimatedMinutes vs actualMinutes
  const regressionPoints = completedTasks
    .filter((t) => typeof t.actualMinutes === 'number' && t.actualMinutes > 0)
    .map((t) => ({ x: t.estimatedMinutes, y: t.actualMinutes! }));
  const durationRegression = linearRegression(regressionPoints);

  // K-Means & DBSCAN on daily feature vectors [tasksCompleted*15, focusMinutes, tasksMissed*20]
  const dayVectors = logs.map((l) => [
    (l.tasksCompleted || 0) * 15,
    l.focusMinutes || 0,
    (l.tasksMissed || 0) * 20,
  ]);
  const clusters = logs.length >= 6 ? kMeansCluster(dayVectors, 3) : null;
  const anomalies = logs.length >= 6 ? dbscanAnomalies(dayVectors, 35, 2) : null;

  // Latest daily check-in energy/stress
  const latestCheckIn = [...logs]
    .reverse()
    .find((l) => l.energyLevel !== undefined || l.stressLevel !== undefined);

  // Build explainable insights with strict data-sufficiency gating
  const insights: IntelligenceInsight[] = [];

  // 1. Moving Average + EMA Trend
  const trendEnough = logs.length >= 5;
  const trendDelta =
    ema.length >= 2 && sma7.length >= 2
      ? Number((ema[ema.length - 1] - sma7[sma7.length - 1]).toFixed(1))
      : 0;
  insights.push({
    id: 'momentum-ema',
    title: 'Productivity Momentum (SMA vs EMA)',
    method: '7-day Moving Average & Exponential Moving Average (α=0.35)',
    detectedPattern: !trendEnough
      ? 'Not enough data yet.'
      : trendDelta >= 5
      ? 'Upward momentum accelerating'
      : trendDelta <= -5
      ? 'Recent activity cooling below 7-day baseline'
      : 'Steady consistent rhythm',
    supportingEvidence: trendEnough
      ? `Recent EMA (${ema[ema.length - 1]}) vs 7-day SMA (${sma7[sma7.length - 1]}), Δ ${trendDelta > 0 ? '+' : ''}${trendDelta}.`
      : `Recorded ${logs.length} active day(s); need at least 5 days of logs.`,
    observationPeriod: `Last ${Math.max(1, logs.length)} day(s)`,
    observationCount: logs.length,
    confidence: !trendEnough ? 'insufficient' : logs.length >= 14 ? 'high' : 'medium',
    sufficientData: trendEnough,
    recommendedAction: !trendEnough
      ? 'Keep logging tasks and focus sprints for a few days to unlock trend detection.'
      : trendDelta <= -5
      ? 'Shrink tomorrow’s anchor goal to one 25-minute block to rebuild momentum gently.'
      : 'Maintain your current daily rhythm — your pace is sustainable.',
  });

  // 2. Statistical Overcommitment Threshold
  const workloadEnough = tasks.length >= 3;
  insights.push({
    id: 'overcommitment',
    title: 'Daily Workload Balance',
    method: 'Statistical Threshold (Workload Ratio > 1.25× available study time)',
    detectedPattern: !workloadEnough
      ? 'Not enough data yet.'
      : workloadRatio > 1.25
      ? 'Overcommitment detected for today'
      : 'Workload fits within available study hours',
    supportingEvidence: workloadEnough
      ? `${todayPendingMinutes}m queued vs ${availableMinutes}m daily availability (${workloadRatio}× ratio).`
      : `Only ${tasks.length} task(s) logged so far.`,
    observationPeriod: 'Current active queue',
    observationCount: tasks.length,
    confidence: !workloadEnough ? 'insufficient' : 'high',
    sufficientData: workloadEnough,
    recommendedAction:
      workloadRatio > 1.25
        ? 'Use Smart Schedule or defer low-priority tasks so your top 2 commitments fit comfortably.'
        : 'Your planned workload is realistic for your available study hours.',
  });

  // 3. Time-Slot Productivity Analysis
  const totalTimeObs = completedTasks.length + completedSessions.length;
  const timeEnough = totalTimeObs >= 4;
  const bestSlot = slotRanking[0];
  insights.push({
    id: 'peak-timeslot',
    title: 'Peak Productivity Time Window',
    method: 'Time-Slot Performance Aggregation',
    detectedPattern: !timeEnough
      ? 'Not enough data yet.'
      : `${bestSlot.label} is your strongest study window`,
    supportingEvidence: timeEnough
      ? `${bestSlot.tasks} tasks & ${bestSlot.focusMin} focus mins completed in ${bestSlot.label}.`
      : `${totalTimeObs} completed activity record(s); need at least 4.`,
    observationPeriod: 'All recorded sessions & completions',
    observationCount: totalTimeObs,
    confidence: !timeEnough ? 'insufficient' : totalTimeObs >= 10 ? 'high' : 'medium',
    sufficientData: timeEnough,
    recommendedAction: timeEnough
      ? `Schedule high-priority or DSA tasks during ${bestSlot.label}.`
      : 'Complete 4+ tasks or focus sprints across the day to identify your peak window.',
  });

  // 4. Postponement Frequency Analysis
  const postObs = tasks.length;
  const postEnough = postObs >= 4;
  const repeatPostponed = tasks.filter((t) => (t.postponedCount || 0) >= 2);
  insights.push({
    id: 'postponement-freq',
    title: 'Task Postponement Patterns',
    method: 'Postponement Frequency Analysis',
    detectedPattern: !postEnough
      ? 'Not enough data yet.'
      : repeatPostponed.length > 0
      ? `${repeatPostponed.length} task(s) repeatedly postponed (2+ times)`
      : `Low postponement rate (${postponementRate}%)`,
    supportingEvidence: postEnough
      ? `${postponedTasks.length} of ${tasks.length} tasks postponed (${postponementRate}%).`
      : `Need at least 4 tasks to detect postponement patterns.`,
    observationPeriod: 'Task lifecycle history',
    observationCount: postObs,
    confidence: !postEnough ? 'insufficient' : 'medium',
    sufficientData: postEnough,
    recommendedAction:
      repeatPostponed.length > 0
        ? `Break "${repeatPostponed[0].title}" into smaller 20-minute subtasks with Task Decomposition.`
        : 'Keep estimates realistic to avoid deferral buildup.',
  });

  // 5. Learning Retention Comparison
  const retentionObs =
    topics.reduce((s, t) => s + t.quizAttempts.length, 0);
  const retentionEnough = retention.immediateAvg !== null && retention.delayedAvg !== null;
  insights.push({
    id: 'retention-gap',
    title: 'Immediate vs Delayed Recall Retention',
    method: 'Immediate vs Delayed Quiz Comparison',
    detectedPattern: !retentionEnough
      ? 'Not enough data yet.'
      : retention.retentionDropDetected
      ? `Delayed recall dropped by ${(retention.immediateAvg || 0) - (retention.delayedAvg || 0)}%`
      : 'Strong long-term retention',
    supportingEvidence: retentionEnough
      ? `Immediate quiz avg ${retention.immediateAvg}% vs Delayed quiz avg ${retention.delayedAvg}%.`
      : `Logged ${retentionObs} quiz attempt(s); complete both an immediate and delayed quiz to compare.`,
    observationPeriod: 'Learning quiz history',
    observationCount: retentionObs,
    confidence: !retentionEnough ? 'insufficient' : retentionObs >= 4 ? 'high' : 'medium',
    sufficientData: retentionEnough,
    recommendedAction: retention.retentionDropDetected
      ? 'Review due SM-2 flashcards 24–48 hours after initial study.'
      : 'Continue mixing immediate checks with delayed recall quizzes.',
  });

  // 6. Linear Regression Duration Estimation + K-Means + DBSCAN summary
  const regEnough = regressionPoints.length >= 4;
  insights.push({
    id: 'duration-regression',
    title: 'Duration Estimation Calibration',
    method: 'Linear Regression (Actual vs Estimated Minutes)',
    detectedPattern: !regEnough
      ? 'Not enough data yet.'
      : durationRegression.slope > 1.15
      ? `Tasks typically take ~${Math.round((durationRegression.slope - 1) * 100)}% longer than estimated`
      : 'Your time estimates closely match actual duration',
    supportingEvidence: regEnough
      ? `Regression slope=${durationRegression.slope} across ${regressionPoints.length} timed completions.`
      : `Need at least 4 completions with actual time recorded (currently ${regressionPoints.length}).`,
    observationPeriod: 'Completed tasks with actual duration',
    observationCount: regressionPoints.length,
    confidence: !regEnough ? 'insufficient' : 'medium',
    sufficientData: regEnough,
    recommendedAction: regEnough
      ? 'Smart Scheduler automatically adjusts durations using your historical calibration factor.'
      : 'Log actual completion times or link Focus Sessions to tasks to calibrate estimates.',
  });

  // Explainable Decision Tree rule output
  const decisionRule =
    latestCheckIn?.energyLevel !== undefined && latestCheckIn.energyLevel <= 2
      ? 'Decision Rule: Low self-reported energy → Prioritize rest, light review, and 15m sprints.'
      : workloadRatio > 1.25
      ? 'Decision Rule: Workload ratio > 1.25× → Defer low-priority tasks and protect break intervals.'
      : retention.retentionDropDetected
      ? 'Decision Rule: Delayed retention gap ≥ 15% → Trigger SM-2 flashcard review before adding new topics.'
      : 'Decision Rule: Balanced load & healthy rhythm → Focus on highest-priority goal block.';

  // Optional Gemini explanation of ONLY verified numbers (never invents patterns)
  let narrativeSummary: string | null = null;
  if (env.geminiApiKey && (tasks.length >= 3 || completedSessions.length >= 2)) {
    try {
      const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
      const facts = {
        completionRate,
        postponementRate,
        avgFocusMinutes,
        workloadRatio,
        bestSlot: timeEnough ? bestSlot.label : 'insufficient data',
        decisionRule,
      };
      const res = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Summarize these verified student productivity metrics in 2 calm, practical sentences. Do not invent any numbers not listed here:\n${JSON.stringify(
          facts
        )}`,
      });
      narrativeSummary = res.text?.trim() || null;
    } catch {
      narrativeSummary = null;
    }
  }

  return {
    metrics: {
      completionRate,
      postponementRate,
      avgCompletionDelayHours,
      avgFocusMinutes,
      totalInterruptions,
      workloadRatio,
      availableMinutes,
      todayPendingMinutes,
      immediateRetentionAvg: retention.immediateAvg,
      delayedRetentionAvg: retention.delayedAvg,
      dueFlashcardsCount: retention.dueCardsCount,
      durationCalibrationSlope: regEnough ? durationRegression.slope : 1,
    },
    timeSlots: slotRanking,
    trends: logs.map((l, idx) => ({
      dateKey: l.dateKey,
      rawScore: dailyScores[idx],
      sma7: sma7[idx],
      ema: ema[idx],
    })),
    behavioralClusters: clusters
      ? {
          clusterCount: clusters.centroids.length,
          centroids: clusters.centroids,
          anomalyDays: (anomalies?.anomalyIndices || []).map((i) => logs[i]?.dateKey).filter(Boolean),
        }
      : null,
    decisionRule,
    narrativeSummary,
    insights,
  };
}
