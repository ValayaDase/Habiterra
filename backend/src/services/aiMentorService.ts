import { GoogleGenAI } from '@google/genai';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { FocusSession } from '../models/FocusSession';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { World } from '../models/World';

interface MentorHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

async function gatherStudentContext(userId: string | Types.ObjectId) {
  const [user, pendingTasks, completedTasks, missedTasks, recentFocus, world] =
    await Promise.all([
      User.findById(userId).lean(),
      Task.find({ userId, status: 'pending' }).sort({ dueDate: 1 }).limit(8).lean(),
      Task.find({ userId, status: 'completed' }).sort({ completedAt: -1 }).limit(6).lean(),
      Task.countDocuments({ userId, status: 'missed' }),
      FocusSession.find({ userId, status: 'completed' }).sort({ completedAt: -1 }).limit(6).lean(),
      World.findOne({ userId }).lean(),
    ]);

  const totalFocusMinutes = recentFocus.reduce((acc, s) => acc + (s.actualMinutes || 0), 0);

  return {
    name: user?.fullName || 'Student',
    course: user?.course || 'University studies',
    goals: user?.goals || [],
    availability: user?.availability,
    pendingTasks: pendingTasks.map((t) => ({
      title: t.title,
      category: t.category,
      priority: t.priority,
      estimatedMinutes: t.estimatedMinutes,
      dueDate: t.dueDate,
    })),
    completedCount: completedTasks.length,
    missedCount: missedTasks,
    recentFocusMinutes: totalFocusMinutes,
    world: world
      ? {
          name: world.name,
          islandHealth: world.islandHealth,
          energy: world.energy,
          consistencyScore: world.consistencyScore,
          streakDays: world.streakDays,
          recoveryModeActive: world.recoveryModeActive,
        }
      : null,
  };
}

function buildDeterministicFallbackReply(
  ctx: Awaited<ReturnType<typeof gatherStudentContext>>,
  userMessage: string
): { reply: string; suggestions: string[]; source: 'fallback' } {
  const lower = userMessage.toLowerCase();
  const topTask = ctx.pendingTasks[0];
  const highPriority = ctx.pendingTasks.find((t) => t.priority === 'high') || topTask;
  const focusLen = ctx.availability?.focusLength || 25;

  if (ctx.world?.recoveryModeActive || lower.includes('recover') || lower.includes('missed')) {
    return {
      source: 'fallback',
      reply: `Hey ${ctx.name} — missing a few days happens to every student, and ${ctx.world?.name || 'your island'} is simply waiting quietly for a gentle spark. Instead of catching up on everything at once, pick just ONE tiny win right now: a 10-minute focus session${topTask ? ` on "${topTask.title}"` : ''}. One calm step restores momentum without burnout.`,
      suggestions: [
        'Start a gentle 10-minute focus timer',
        highPriority ? `Break "${highPriority.title}" into a 15-min first step` : 'Add one 15-minute study task for today',
        'Complete 1 Recovery Mission to boost island energy',
      ],
    };
  }

  if (lower.includes('priorit') || lower.includes('what should') || lower.includes('today')) {
    if (highPriority) {
      return {
        source: 'fallback',
        reply: `Based on your current queue (${ctx.pendingTasks.length} pending tasks, ${ctx.recentFocusMinutes} recent focus mins), I recommend starting with "${highPriority.title}" (${highPriority.category}, ~${highPriority.estimatedMinutes}m). Pair it with a ${focusLen}-minute focus session so you earn both task and focus coins cleanly.`,
        suggestions: [
          `Focus for ${focusLen}m on "${highPriority.title}"`,
          'Tackle lighter personal/reading tasks after your main sprint',
          'Check your Consistency tab to keep your island flourishing',
        ],
      };
    }
    return {
      source: 'fallback',
      reply: `Your task list is wonderfully clear right now, ${ctx.name}! With a consistency score of ${ctx.world?.consistencyScore ?? 70}%, this is a great moment to add one meaningful goal in ${ctx.goals[0] || 'your core subject'} and run a ${focusLen}-minute deep focus sprint.`,
      suggestions: [
        `Create a ${focusLen}-minute ${ctx.goals[0] || 'Academics'} task`,
        'Visit the Marketplace to plan your next island build',
      ],
    };
  }

  return {
    source: 'fallback',
    reply: `You're building steady momentum, ${ctx.name}. Your island (${ctx.world?.name || 'Willowvale Isle'}) is at ${ctx.world?.energy ?? 75}% energy with a ${ctx.world?.consistencyScore ?? 70}% consistency score and ${ctx.recentFocusMinutes} recent focus minutes. ${
      topTask
        ? `A great next move is a ${focusLen}-minute session on "${topTask.title}" (${topTask.category}).`
        : 'Add one concrete study target for today and lock in a short focus sprint.'
    } Remember: small, repeatable days beat marathon cramming.`,
    suggestions: [
      topTask ? `Start ${focusLen}m focus on "${topTask.title}"` : 'Create today’s top study task',
      'Review weekly patterns in Analytics',
      'Set a calm stopping time for tonight',
    ],
  };
}

export async function askMentor(params: {
  userId: string | Types.ObjectId;
  message: string;
  history?: MentorHistoryItem[];
}) {
  const ctx = await gatherStudentContext(params.userId);

  if (!env.geminiApiKey) {
    return buildDeterministicFallbackReply(ctx, params.message);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const systemPrompt = `You are the HABITERRA AI Accountability Mentor — warm, grounded, empathetic, and practical.
You help university students stay consistent without guilt or shame.
IMPORTANT RULES:
- Never claim you modified coins, wallet balances, inventory, or world state directly (you only advise).
- Keep advice concrete, concise (2-4 short paragraphs or bullets), and tied directly to the student's real context below.
- Never shame the student for missed days; encourage gentle recovery steps.

Student Context:
${JSON.stringify(ctx, null, 2)}`;

    const conversationText = (params.history || [])
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Student' : 'Mentor'}: ${m.content}`)
      .join('\n');

    const prompt = `${systemPrompt}\n\n${conversationText ? `Recent conversation:\n${conversationText}\n\n` : ''}Student: ${params.message}\nMentor:`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const text = response.text?.trim();
    if (!text) {
      return buildDeterministicFallbackReply(ctx, params.message);
    }

    return {
      source: 'gemini' as const,
      reply: text,
      suggestions: [
        ctx.pendingTasks[0]
          ? `Start focus on "${ctx.pendingTasks[0].title}"`
          : 'Create a 25-minute focus goal',
        'View your Consistency & Recovery status',
      ],
    };
  } catch (error) {
    console.warn('[HABITERRA AI] Gemini unavailable, using deterministic fallback:', error);
    return buildDeterministicFallbackReply(ctx, params.message);
  }
}

export async function getMentorRecommendations(userId: string | Types.ObjectId) {
  const ctx = await gatherStudentContext(userId);
  const topTask = ctx.pendingTasks[0];
  const focusLength = ctx.availability?.focusLength || 25;

  const recommendations = [
    {
      id: 'rec-priority',
      title: topTask ? `Focus next on "${topTask.title}"` : 'Define your anchor task today',
      reason: topTask
        ? `${topTask.category} · ${topTask.priority.toUpperCase()} priority · ~${topTask.estimatedMinutes}m`
        : 'Having one clear target increases follow-through without overwhelm.',
      actionLabel: topTask ? 'Open Focus Timer' : 'Add Task',
      actionHref: topTask ? `/focus?taskTitle=${encodeURIComponent(topTask.title)}` : '/tasks',
    },
    {
      id: 'rec-rhythm',
      title: ctx.world?.recoveryModeActive
        ? 'Gentle Recovery Sprint (10 min)'
        : `${focusLength}-Minute Rhythm Block`,
      reason: ctx.world?.recoveryModeActive
        ? `Your island energy is ${ctx.world.energy}%. One short recovery step brings life back.`
        : `Matches your preferred ${ctx.availability?.preferredTiming || 'evening'} study window.`,
      actionLabel: ctx.world?.recoveryModeActive ? 'View Recovery Missions' : 'Start Session',
      actionHref: ctx.world?.recoveryModeActive ? '/consistency' : '/focus',
    },
    {
      id: 'rec-pattern',
      title:
        ctx.missedCount > 2
          ? 'Trim daily task load by 20%'
          : `Keep ${ctx.goals[0] || 'Academics'} steady`,
      reason:
        ctx.missedCount > 2
          ? `You have ${ctx.missedCount} missed items recently. Smaller daily commitments protect consistency.`
          : `You have completed ${ctx.completedCount} recent tasks and ${ctx.recentFocusMinutes} focus minutes.`,
      actionLabel: 'Inspect Analytics',
      actionHref: '/analytics',
    },
  ];

  return {
    contextSummary: {
      consistencyScore: ctx.world?.consistencyScore ?? 70,
      energy: ctx.world?.energy ?? 75,
      islandHealth: ctx.world?.islandHealth ?? 'steady',
      pendingTasksCount: ctx.pendingTasks.length,
    },
    recommendations,
  };
}
