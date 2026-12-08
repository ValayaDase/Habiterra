import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { ITask } from '../models/Task';
import { IUser } from '../models/User';
import { daysBetween } from '../utils/appHelpers';

export interface PrioritizedTaskInsight {
  taskId: string;
  priorityScore: number;
  suggestedPriority: 'low' | 'medium' | 'high';
  effectivePriority: 'low' | 'medium' | 'high';
  priorityReason: string;
  blockedByTitle?: string;
}

const GOAL_CATEGORY_MAP: Record<string, string[]> = {
  Academics: ['academics'],
  DSA: ['dsa and coding', 'placement preparation'],
  Development: ['web development', 'projects'],
  Aptitude: ['aptitude', 'placement preparation'],
  Projects: ['projects', 'web development'],
  Personal: ['personal habits', 'reading'],
};

export function scoreAndPrioritizeTasks(
  tasks: ITask[],
  user: Pick<IUser, 'goals'>,
  now: Date = new Date()
): Map<string, PrioritizedTaskInsight> {
  const result = new Map<string, PrioritizedTaskInsight>();
  const taskMap = new Map(tasks.map((t) => [t._id.toString(), t]));

  // Count how many pending tasks depend on each task (prerequisite unlock boost)
  const unlocksCount = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === 'pending' && t.dependsOnTaskId) {
      const depId = t.dependsOnTaskId.toString();
      unlocksCount.set(depId, (unlocksCount.get(depId) || 0) + 1);
    }
  }

  const userGoalsLower = (user.goals || []).map((g) => g.toLowerCase());

  for (const t of tasks) {
    const id = t._id.toString();
    const reasons: string[] = [];

    // 1. Deadline urgency (max 38)
    const dueDelta = daysBetween(now, new Date(t.dueDate));
    let urgencyScore = 6;
    if (dueDelta < 0) {
      urgencyScore = 38;
      reasons.push(`overdue by ${Math.abs(dueDelta)}d`);
    } else if (dueDelta === 0) {
      urgencyScore = 32;
      reasons.push('due today');
    } else if (dueDelta <= 2) {
      urgencyScore = 24;
      reasons.push(`due in ${dueDelta}d`);
    } else if (dueDelta <= 5) {
      urgencyScore = 15;
    }

    // 2. Task importance & postponements (max 36)
    let importanceScore = t.priority === 'high' ? 28 : t.priority === 'medium' ? 18 : 8;
    if (t.isProjectMilestone) {
      importanceScore += 6;
      reasons.push('project milestone');
    }
    if ((t.postponedCount || 0) >= 2) {
      importanceScore += 6;
      reasons.push(`postponed ${t.postponedCount}×`);
    }

    // 3. Effort feasibility (max 10)
    const effortScore = t.estimatedMinutes <= 25 ? 10 : t.estimatedMinutes <= 60 ? 7 : 4;
    if (t.estimatedMinutes <= 25) {
      reasons.push('quick win');
    }

    // 4. Goal relevance (max 12)
    const mappedGoals = GOAL_CATEGORY_MAP[t.category] || [];
    const goalMatched =
      userGoalsLower.some((g) => mappedGoals.includes(g)) ||
      userGoalsLower.some((g) => t.title.toLowerCase().includes(g.split(' ')[0] || ''));
    const goalScore = goalMatched ? 12 : 4;
    if (goalMatched) {
      reasons.push(`aligns with ${t.category} goal`);
    }

    // 5. Dependency graph (blocking vs prerequisite)
    let depScore = 0;
    let blockedByTitle: string | undefined;
    if (t.dependsOnTaskId) {
      const parent = taskMap.get(t.dependsOnTaskId.toString());
      if (parent && parent.status === 'pending') {
        depScore -= 18;
        blockedByTitle = parent.title;
        reasons.push(`waiting on "${parent.title}"`);
      }
    }
    const unlocks = unlocksCount.get(id) || 0;
    if (unlocks > 0) {
      depScore += Math.min(14, unlocks * 10);
      reasons.push(`unblocks ${unlocks} task${unlocks > 1 ? 's' : ''}`);
    }

    const rawScore = urgencyScore + importanceScore + effortScore + goalScore + depScore;
    const priorityScore = Math.max(5, Math.min(100, rawScore));

    const suggestedPriority: 'low' | 'medium' | 'high' =
      priorityScore >= 68 ? 'high' : priorityScore >= 42 ? 'medium' : 'low';

    const effectivePriority = t.userPriorityOverride ? t.priority : suggestedPriority;
    const priorityReason = t.userPriorityOverride
      ? `Manual priority (${t.priority.toUpperCase()}) · Score ${priorityScore} (${reasons.slice(0, 2).join(', ') || 'balanced'})`
      : `Score ${priorityScore}/100: ${reasons.slice(0, 3).join(' · ') || 'balanced queue item'}`;

    result.set(id, {
      taskId: id,
      priorityScore,
      suggestedPriority,
      effectivePriority,
      priorityReason,
      blockedByTitle,
    });
  }

  return result;
}

export interface SubtaskSuggestion {
  title: string;
  category: ITask['category'];
  estimatedMinutes: number;
  priority: ITask['priority'];
}

function deterministicDecompose(
  title: string,
  category: ITask['category'],
  estimatedMinutes: number
): SubtaskSuggestion[] {
  const lower = title.toLowerCase();
  if (lower.includes('java') || lower.includes('spring')) {
    return [
      { title: 'Revise Core Java OOP & Collections', category: 'DSA', estimatedMinutes: 25, priority: 'high' },
      { title: 'Practice SQL Joins & Indexing Queries', category: 'Academics', estimatedMinutes: 25, priority: 'high' },
      { title: 'Implement REST API CRUD & Validation', category: 'Development', estimatedMinutes: 35, priority: 'medium' },
      { title: 'Revise Spring Boot DI & Transactions', category: 'Development', estimatedMinutes: 25, priority: 'medium' },
      { title: 'Practice Mock Interview Questions', category: 'Aptitude', estimatedMinutes: 30, priority: 'high' },
    ];
  }
  if (lower.includes('exam') || lower.includes('midterm') || lower.includes('study')) {
    return [
      { title: `Outline core syllabus topics for "${title}"`, category, estimatedMinutes: 20, priority: 'high' },
      { title: `Summarize key formulas & definitions`, category, estimatedMinutes: 25, priority: 'medium' },
      { title: `Solve timed practice set (no notes)`, category, estimatedMinutes: 30, priority: 'high' },
      { title: `Review weak questions & create flashcards`, category, estimatedMinutes: 20, priority: 'medium' },
    ];
  }
  const chunk = Math.max(15, Math.min(35, Math.round(estimatedMinutes / 4)));
  return [
    { title: `Scope & outline milestones for "${title}"`, category, estimatedMinutes: chunk, priority: 'high' },
    { title: `Core implementation / deep study block 1`, category, estimatedMinutes: chunk, priority: 'high' },
    { title: `Practice & verification pass`, category, estimatedMinutes: chunk, priority: 'medium' },
    { title: `Final review & cleanup`, category, estimatedMinutes: Math.max(15, chunk - 5), priority: 'low' },
  ];
}

export async function decomposeTaskWithAI(params: {
  title: string;
  description?: string;
  category: ITask['category'];
  estimatedMinutes: number;
}): Promise<{ subtasks: SubtaskSuggestion[]; source: 'gemini' | 'deterministic' }> {
  const { title, description = '', category, estimatedMinutes } = params;

  if (!env.geminiApiKey) {
    return {
      subtasks: deterministicDecompose(title, category, estimatedMinutes),
      source: 'deterministic',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const prompt = `Break this student task into 3 to 5 smaller, concrete, actionable subtasks.
Return ONLY valid JSON array of objects with keys: "title" (string, <=80 chars), "estimatedMinutes" (number 10-45), "priority" ("low"|"medium"|"high").
Task: "${title}"
Description: "${description}"
Category: ${category}
Total Estimated Minutes: ${estimatedMinutes}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const raw = response.text?.trim() || '';
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      return {
        subtasks: deterministicDecompose(title, category, estimatedMinutes),
        source: 'deterministic',
      };
    }

    const parsed = JSON.parse(jsonMatch[0]) as Array<{
      title?: string;
      estimatedMinutes?: number;
      priority?: string;
    }>;

    const clean: SubtaskSuggestion[] = parsed
      .filter((s) => typeof s.title === 'string' && s.title.trim().length >= 3)
      .slice(0, 5)
      .map((s) => ({
        title: s.title!.trim().slice(0, 120),
        category,
        estimatedMinutes: Math.max(10, Math.min(60, Number(s.estimatedMinutes) || 25)),
        priority:
          s.priority === 'high' || s.priority === 'low' ? s.priority : 'medium',
      }));

    if (clean.length === 0) {
      return {
        subtasks: deterministicDecompose(title, category, estimatedMinutes),
        source: 'deterministic',
      };
    }

    return { subtasks: clean, source: 'gemini' };
  } catch {
    return {
      subtasks: deterministicDecompose(title, category, estimatedMinutes),
      source: 'deterministic',
    };
  }
}

export interface ProposedScheduleBlock {
  taskId: string;
  title: string;
  category: ITask['category'];
  priorityScore: number;
  scheduledStart: string;
  scheduledEnd: string;
  durationMinutes: number;
  breakMinutesAfter: number;
  reason: string;
}

const TIMING_START_HOUR: Record<string, number> = {
  morning: 8,
  afternoon: 13,
  evening: 18,
  night: 20,
  flexible: 10,
};

export function proposeSmartSchedule(params: {
  tasks: ITask[];
  user: Pick<IUser, 'goals' | 'availability'>;
  historicalDurationFactor?: number;
  targetDate?: Date;
}): {
  blocks: ProposedScheduleBlock[];
  unscheduled: Array<{ taskId: string; title: string; reason: string }>;
  totalScheduledMinutes: number;
  availableBudgetMinutes: number;
} {
  const { tasks, user, historicalDurationFactor = 1, targetDate = new Date() } = params;
  const availableBudgetMinutes = Math.round((user.availability?.dailyHours || 3) * 60);
  const startHour = TIMING_START_HOUR[user.availability?.preferredTiming || 'evening'] ?? 18;

  const dayStart = new Date(targetDate);
  dayStart.setHours(startHour, 0, 0, 0);
  const now = new Date();
  const cursorStartMin =
    dayStart.getTime() < now.getTime() &&
    dayStart.toDateString() === now.toDateString()
      ? now.getHours() * 60 + Math.ceil(now.getMinutes() / 15) * 15
      : startHour * 60;

  // Busy intervals from tasks that ALREADY have scheduledStart/scheduledEnd on targetDate
  const busyIntervals: Array<{ startMin: number; endMin: number }> = [];
  for (const t of tasks) {
    if (
      t.status === 'pending' &&
      t.scheduledStart &&
      t.scheduledEnd &&
      new Date(t.scheduledStart).toDateString() === dayStart.toDateString()
    ) {
      const s = new Date(t.scheduledStart);
      const e = new Date(t.scheduledEnd);
      busyIntervals.push({
        startMin: s.getHours() * 60 + s.getMinutes(),
        endMin: e.getHours() * 60 + e.getMinutes(),
      });
    }
  }
  busyIntervals.sort((a, b) => a.startMin - b.startMin);

  const priorityMap = scoreAndPrioritizeTasks(tasks, user, dayStart);

  // Eligible pending tasks without a schedule yet on this date, sorted by priorityScore desc
  const pending = tasks
    .filter((t) => t.status === 'pending')
    .sort((a, b) => {
      const pa = priorityMap.get(a._id.toString())?.priorityScore || 0;
      const pb = priorityMap.get(b._id.toString())?.priorityScore || 0;
      return pb - pa;
    });

  const blocks: ProposedScheduleBlock[] = [];
  const unscheduled: Array<{ taskId: string; title: string; reason: string }> = [];

  let cursor = cursorStartMin;
  let usedMinutes = 0;
  const breakMinutes = 10;

  const hasConflict = (s: number, e: number) =>
    busyIntervals.some((b) => s < b.endMin && e > b.startMin);

  for (const task of pending) {
    const insight = priorityMap.get(task._id.toString())!;
    if (insight.blockedByTitle) {
      unscheduled.push({
        taskId: task._id.toString(),
        title: task.title,
        reason: `Blocked by prerequisite "${insight.blockedByTitle}"`,
      });
      continue;
    }

    const adjustedDuration = Math.max(
      15,
      Math.min(
        120,
        Math.round((task.estimatedMinutes * Math.max(0.85, Math.min(1.4, historicalDurationFactor))) / 5) * 5
      )
    );

    if (usedMinutes + adjustedDuration > availableBudgetMinutes) {
      unscheduled.push({
        taskId: task._id.toString(),
        title: task.title,
        reason: `Exceeds daily study availability (${availableBudgetMinutes}m)`,
      });
      continue;
    }

    // Greedy interval search skipping any busy conflicts
    let slotStart = cursor;
    while (hasConflict(slotStart, slotStart + adjustedDuration) && slotStart < 23 * 60) {
      const clash = busyIntervals.find(
        (b) => slotStart < b.endMin && slotStart + adjustedDuration > b.startMin
      );
      slotStart = clash ? clash.endMin + breakMinutes : slotStart + 15;
    }

    if (slotStart + adjustedDuration > 23 * 60 + 30) {
      unscheduled.push({
        taskId: task._id.toString(),
        title: task.title,
        reason: 'No remaining conflict-free window before late night',
      });
      continue;
    }

    const startDt = new Date(dayStart);
    startDt.setHours(Math.floor(slotStart / 60), slotStart % 60, 0, 0);
    const endDt = new Date(startDt.getTime() + adjustedDuration * 60 * 1000);

    busyIntervals.push({ startMin: slotStart, endMin: slotStart + adjustedDuration });
    busyIntervals.sort((a, b) => a.startMin - b.startMin);

    blocks.push({
      taskId: task._id.toString(),
      title: task.title,
      category: task.category,
      priorityScore: insight.priorityScore,
      scheduledStart: startDt.toISOString(),
      scheduledEnd: endDt.toISOString(),
      durationMinutes: adjustedDuration,
      breakMinutesAfter: breakMinutes,
      reason: insight.priorityReason,
    });

    usedMinutes += adjustedDuration;
    cursor = slotStart + adjustedDuration + breakMinutes;
  }

  return {
    blocks,
    unscheduled,
    totalScheduledMinutes: usedMinutes,
    availableBudgetMinutes,
  };
}
