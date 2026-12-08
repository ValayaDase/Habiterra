import { Types } from 'mongoose';
import { ConsistencyLog } from '../models/ConsistencyLog';
import { FocusSession } from '../models/FocusSession';
import { InventoryItem } from '../models/InventoryItem';
import { MarketplaceItem } from '../models/MarketplaceItem';
import { RecoveryMission } from '../models/RecoveryMission';
import { Task } from '../models/Task';
import { IWorld, IslandHealth } from '../models/World';
import { AppError, daysBetween, getDayKey, startOfDay } from '../utils/appHelpers';
import { creditCoins, REWARD_CONFIG, unlockAchievement } from './rewardService';
import { initializeStarterWorld } from './worldService';

export const STREAK_MILESTONES = [
  { days: 15, slug: 'exclusive-cottage', name: 'Exclusive Cottage', badge: '15-Day Streak' },
  { days: 30, slug: 'grand-library', name: 'Grand Library', badge: '30-Day Streak' },
  { days: 60, slug: 'royal-garden', name: 'Royal Garden', badge: '60-Day Streak' },
  { days: 100, slug: 'grand-castle', name: 'Grand Castle', badge: '100-Day Streak' },
] as const;

function computeIslandHealth(
  energy: number,
  recoveryModeActive: boolean,
  score: number
): IslandHealth {
  if (recoveryModeActive && energy < 55) return 'slowed';
  if (recoveryModeActive && energy >= 55) return 'recovering';
  if (energy >= 80 && score >= 75) return 'flourishing';
  if (energy <= 45 || score < 45) return 'slowed';
  return 'steady';
}

export async function evaluateConsistencyMilestones(
  userId: string | Types.ObjectId,
  world: IWorld
) {
  const unlockedNow: Array<{ days: number; rewardSlug: string; rewardName: string }> = [];
  const claimed = new Set(world.claimedMilestones || []);

  for (const m of STREAK_MILESTONES) {
    if (world.streakDays >= m.days && !claimed.has(m.days)) {
      const item = await MarketplaceItem.findOne({ slug: m.slug });
      if (item) {
        await InventoryItem.findOneAndUpdate(
          { userId, itemSlug: item.slug },
          {
            $setOnInsert: {
              userId,
              itemId: item._id,
              itemSlug: item.slug,
              quantityPlaced: 0,
            },
            $inc: { quantityOwned: 1 },
            $set: { lastAcquiredAt: new Date() },
          },
          { upsert: true, returnDocument: 'after' }
        );
      }

      claimed.add(m.days);
      world.claimedMilestones = Array.from(claimed).sort((a, b) => a - b);
      world.milestoneHistory.push({
        days: m.days,
        rewardSlug: m.slug,
        rewardName: m.name,
        unlockedAt: new Date(),
      });
      unlockedNow.push({ days: m.days, rewardSlug: m.slug, rewardName: m.name });

      await unlockAchievement({
        userId,
        key: `streak_milestone_${m.days}`,
        title: `${m.days}-Day Milestone: ${m.name}`,
        description: `Unlocked permanent ${m.name} reward after ${m.days} consecutive productive days.`,
        badgeColor: 'pink',
        coinsAwarded: m.days * 2,
      });
    }
  }

  if (unlockedNow.length > 0) {
    await world.save();
  }
  return unlockedNow;
}

export async function generateRecoveryMissionsIfNeeded(userId: string | Types.ObjectId) {
  const existingActive = await RecoveryMission.find({ userId, status: 'active' });
  if (existingActive.length > 0) {
    return existingActive;
  }

  return RecoveryMission.create([
    {
      userId,
      title: '10-Minute Gentle Focus',
      description: 'Start small with just 10 quiet minutes of study or review.',
      missionType: 'focus',
      targetMinutes: 10,
      targetCount: 1,
      rewardCoins: 15,
      energyRestore: 18,
      status: 'active',
    },
    {
      userId,
      title: 'Finish One Pending Task',
      description: 'Pick your lightest pending task and check it off today.',
      missionType: 'task',
      targetMinutes: 15,
      targetCount: 1,
      rewardCoins: 20,
      energyRestore: 20,
      status: 'active',
    },
    {
      userId,
      title: '15-Minute Study Reset',
      description: 'Revisit notes or solve two practice questions without pressure.',
      missionType: 'study',
      targetMinutes: 15,
      targetCount: 1,
      rewardCoins: 20,
      energyRestore: 18,
      status: 'active',
    },
    {
      userId,
      title: 'Mindful Personal Habit',
      description: 'Tidy your desk, hydrate, and plan tomorrow’s top 1 priority.',
      missionType: 'personal',
      targetMinutes: 10,
      targetCount: 1,
      rewardCoins: 15,
      energyRestore: 15,
      status: 'active',
    },
  ]);
}

export async function evaluateConsistency(userId: string | Types.ObjectId) {
  const world = await initializeStarterWorld(userId);
  const today = new Date();
  const todayKey = getDayKey(today);

  if (world.lastActiveDate && world.lastActiveDate !== todayKey) {
    const lastDate = new Date(`${world.lastActiveDate}T00:00:00`);
    const gap = daysBetween(lastDate, today);
    if (gap === 1) {
      world.missedDaysCount = Math.max(world.missedDaysCount, 1);
    } else if (gap >= 2) {
      const penaltyDays = Math.min(gap - 1, 5);
      world.missedDaysCount = gap;
      world.streakDays = 0;
      world.energy = Math.max(20, world.energy - penaltyDays * 12);
      world.consistencyScore = Math.max(25, world.consistencyScore - penaltyDays * 8);
      if (world.energy <= 45 || gap >= 3) {
        world.recoveryModeActive = true;
        await generateRecoveryMissionsIfNeeded(userId);
      }
      world.lastActiveDate = todayKey;
    }
  }

  world.islandHealth = computeIslandHealth(
    world.energy,
    world.recoveryModeActive,
    world.consistencyScore
  );
  await world.save();

  const activeMissions = await RecoveryMission.find({ userId, status: 'active' }).sort({
    createdAt: 1,
  });

  return { world, recoveryMissions: activeMissions };
}

export async function recordPositiveActivity(params: {
  userId: string | Types.ObjectId;
  type: 'task' | 'focus' | 'recovery';
  minutes?: number;
  qualifiesForStreak?: boolean;
  dateKey?: string;
}) {
  const { userId, type, minutes = 0, qualifiesForStreak = true, dateKey } = params;
  const world = await initializeStarterWorld(userId);
  const todayKey = dateKey || getDayKey();

  const existingTodayLog = await ConsistencyLog.findOne({ userId, dateKey: todayKey });
  const alreadyQualifiedToday = Boolean(existingTodayLog?.productiveDayQualified);

  const qualifiesNow =
    qualifiesForStreak &&
    (type === 'task' || type === 'recovery' || (type === 'focus' && minutes > 0));

  if (qualifiesNow && !alreadyQualifiedToday) {
    if (world.lastActiveDate && world.lastActiveDate !== todayKey) {
      const gap = daysBetween(new Date(`${world.lastActiveDate}T00:00:00`), new Date());
      world.streakDays = gap <= 1 ? world.streakDays + 1 : 1;
    } else {
      world.streakDays = Math.max(1, world.streakDays);
    }
    world.lifetimeProductiveDays = (world.lifetimeProductiveDays || 0) + 1;
    world.lastActiveDate = todayKey;
    world.missedDaysCount = 0;
  }

  const energyBoost = type === 'recovery' ? 18 : type === 'focus' ? 8 : 6;
  const scoreBoost = type === 'recovery' ? 6 : type === 'focus' ? 4 : 3;

  world.energy = Math.min(100, world.energy + energyBoost);
  world.consistencyScore = Math.min(100, world.consistencyScore + scoreBoost);

  if (world.recoveryModeActive && world.energy >= 65) {
    world.recoveryModeActive = false;
  }

  world.islandHealth = computeIslandHealth(
    world.energy,
    world.recoveryModeActive,
    world.consistencyScore
  );
  await world.save();

  await ConsistencyLog.findOneAndUpdate(
    { userId, dateKey: todayKey },
    {
      $inc: {
        tasksCompleted: type === 'task' ? 1 : 0,
        focusMinutes: type === 'focus' ? minutes : 0,
        recoveryCompleted: type === 'recovery' ? 1 : 0,
      },
      $set: {
        consistencyScore: world.consistencyScore,
        energy: world.energy,
        islandHealth: world.islandHealth,
        ...(qualifiesNow ? { productiveDayQualified: true } : {}),
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  if (world.streakDays >= 7) {
    await unlockAchievement({
      userId,
      key: 'seven_day_streak',
      title: 'Seven-Day Rhythm',
      description: 'Maintained 7 consecutive active days growing your habits.',
      badgeColor: 'pink',
      coinsAwarded: REWARD_CONFIG.SEVEN_DAY_STREAK_BONUS,
    });
  }

  // Evaluate 15 / 30 / 60 / 100-day permanent milestone rewards
  await evaluateConsistencyMilestones(userId, world);

  return world;
}

export function buildEnergyRecommendations(input: {
  energyLevel?: number;
  sleepHours?: number;
  stressLevel?: number;
  workloadLevel?: number;
}) {
  const recs: string[] = [];
  let suggestedMode: 'rest' | 'light' | 'balanced' | 'deep' = 'balanced';

  const energy = input.energyLevel ?? 3;
  const sleep = input.sleepHours ?? 7;
  const stress = input.stressLevel ?? 2;
  const workload = input.workloadLevel ?? 3;

  if (energy <= 2 || sleep < 6) {
    suggestedMode = 'rest';
    recs.push('Consider a gentle recovery day: cap focus blocks to 15 minutes with longer breaks.');
    recs.push('Defer non-urgent low-priority tasks — resting preserves long-term consistency.');
  } else if (stress >= 4 || workload >= 4) {
    suggestedMode = 'light';
    recs.push('Take a 10-minute screen-free break after every 25-minute sprint.');
    recs.push('Break large commitments into small subtasks so progress stays calm and manageable.');
  } else if (energy >= 4 && stress <= 2) {
    suggestedMode = 'deep';
    recs.push('Great energy today — tackle your highest-priority task first during your peak window.');
  } else {
    recs.push('Steady energy: stick to 25-minute blocks and a clear stopping time tonight.');
  }

  return { suggestedMode, recommendations: recs };
}

export async function submitDailyCheckIn(params: {
  userId: string | Types.ObjectId;
  energyLevel: number;
  sleepHours: number;
  stressLevel: number;
  workloadLevel: number;
  checkInNote?: string;
}) {
  const todayKey = getDayKey();
  const world = await initializeStarterWorld(params.userId);

  const log = await ConsistencyLog.findOneAndUpdate(
    { userId: params.userId, dateKey: todayKey },
    {
      $set: {
        energyLevel: params.energyLevel,
        sleepHours: params.sleepHours,
        stressLevel: params.stressLevel,
        workloadLevel: params.workloadLevel,
        checkInNote: params.checkInNote?.trim() || '',
        consistencyScore: world.consistencyScore,
        energy: world.energy,
        islandHealth: world.islandHealth,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  // If user reports severe fatigue or high stress, gently offer recovery missions without deducting rewards!
  const guidance = buildEnergyRecommendations(params);
  if (guidance.suggestedMode === 'rest') {
    await generateRecoveryMissionsIfNeeded(params.userId);
  }

  return { log, guidance };
}

export async function simulateMissedDays(userId: string | Types.ObjectId, days = 3) {
  const world = await initializeStarterWorld(userId);
  const todayKey = getDayKey();

  world.missedDaysCount = Math.max(days, world.missedDaysCount + days);
  world.streakDays = 0;
  world.energy = 32;
  world.consistencyScore = Math.max(38, world.consistencyScore - 22);
  world.recoveryModeActive = true;
  world.islandHealth = 'slowed';
  await world.save();

  await ConsistencyLog.findOneAndUpdate(
    { userId, dateKey: todayKey },
    {
      $inc: { tasksMissed: days },
      $set: {
        consistencyScore: world.consistencyScore,
        energy: world.energy,
        islandHealth: 'slowed',
        note: `Simulated ${days} missed commitment days — gentle recovery mode activated.`,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  const missions = await generateRecoveryMissionsIfNeeded(userId);
  return { world, recoveryMissions: missions };
}

export async function completeRecoveryMission(params: {
  userId: string | Types.ObjectId;
  missionId: string;
}) {
  const { userId, missionId } = params;
  const mission = await RecoveryMission.findOne({ _id: missionId, userId });
  if (!mission) {
    throw new AppError('Recovery mission not found', 404, 'MISSION_NOT_FOUND');
  }
  if (mission.status === 'completed') {
    throw new AppError('This recovery mission has already been completed', 400, 'ALREADY_COMPLETED');
  }

  mission.status = 'completed';
  mission.completedAt = new Date();
  await mission.save();

  const rewardResult = await creditCoins({
    userId,
    amount: mission.rewardCoins || REWARD_CONFIG.RECOVERY_MISSION_DEFAULT,
    category: 'Recovery Mission',
    description: `Recovery mission completed: ${mission.title}`,
    referenceType: 'RecoveryMission',
    referenceId: mission._id.toString(),
    idempotencyKey: `recovery:${mission._id.toString()}`,
    type: 'bonus',
  });

  const world = await initializeStarterWorld(userId);
  world.energy = Math.min(100, world.energy + mission.energyRestore);
  world.consistencyScore = Math.min(100, world.consistencyScore + 8);
  world.missedDaysCount = Math.max(0, world.missedDaysCount - 1);
  world.lastActiveDate = getDayKey();

  const remainingMissions = await RecoveryMission.countDocuments({
    userId,
    status: 'active',
  });

  if (world.energy >= 65 || remainingMissions === 0) {
    world.recoveryModeActive = false;
    world.streakDays = Math.max(1, world.streakDays);
    world.islandHealth = world.energy >= 80 ? 'flourishing' : 'steady';
  } else {
    world.islandHealth = 'recovering';
  }
  await world.save();

  await ConsistencyLog.findOneAndUpdate(
    { userId, dateKey: getDayKey() },
    {
      $inc: { recoveryCompleted: 1 },
      $set: {
        consistencyScore: world.consistencyScore,
        energy: world.energy,
        islandHealth: world.islandHealth,
        productiveDayQualified: true,
        note: `Completed recovery mission: ${mission.title}`,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  await unlockAchievement({
    userId,
    key: 'gentle_return',
    title: 'Begin Again',
    description: 'Completed a recovery mission and restored life to your town.',
    badgeColor: 'sage',
    coinsAwarded: 20,
  });

  return {
    mission,
    world,
    coinsAwarded: rewardResult.awarded,
    wallet: rewardResult.wallet,
    remainingMissions: await RecoveryMission.find({ userId, status: 'active' }),
  };
}

export async function getConsistencyOverview(userId: string | Types.ObjectId) {
  const { world, recoveryMissions } = await evaluateConsistency(userId);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const [completedWeek, missedWeek, focusWeek, logs, consistencyTasks, todaySessions] =
    await Promise.all([
      Task.countDocuments({
        userId,
        status: 'completed',
        completedAt: { $gte: startOfDay(sevenDaysAgo) },
      }),
      Task.countDocuments({
        userId,
        status: 'missed',
        updatedAt: { $gte: startOfDay(sevenDaysAgo) },
      }),
      FocusSession.find({
        userId,
        status: 'completed',
        completedAt: { $gte: startOfDay(sevenDaysAgo) },
      }),
      ConsistencyLog.find({ userId }).sort({ dateKey: -1 }).limit(30),
      Task.find({ userId, taskType: 'consistency' }).sort({ createdAt: 1 }),
      FocusSession.find({
        userId,
        status: 'completed',
        completedAt: { $gte: startOfDay() },
      }),
    ]);

  const weeklyFocusMinutes = focusWeek.reduce((sum, s) => sum + (s.actualMinutes || 0), 0);
  const todayKey = getDayKey();
  const todayLog = logs.find((l) => l.dateKey === todayKey) || null;

  const dailyTasksProgress = consistencyTasks.map((t) => {
    const tId = t._id.toString();
    const matchingSessions = todaySessions.filter((s) => s.taskId?.toString() === tId);
    const focusMinutesToday = matchingSessions.reduce(
      (sum, s) => sum + (s.actualDuration || s.actualMinutes || 0),
      0
    );
    const historyEntry = (t.dailyCompletionHistory || []).find((h) => h.dateKey === todayKey);
    const requiredMin = t.requiredDailyFocusMinutes || 15;
    const requiredSess = t.requiredDailySessions || 1;
    const completedToday = Boolean(historyEntry);

    return {
      taskId: tId,
      title: t.title,
      category: t.category,
      requiredFocusMinutes: requiredMin,
      requiredSessions: requiredSess,
      completedFocusMinutes: Math.max(focusMinutesToday, historyEntry?.focusMinutes || 0),
      completedSessions: Math.max(matchingSessions.length, historyEntry?.sessionsCount || 0),
      remainingMinutes: Math.max(
        0,
        requiredMin - Math.max(focusMinutesToday, historyEntry?.focusMinutes || 0)
      ),
      completedToday,
      rewardClaimedToday: Boolean(historyEntry?.rewardClaimed),
      dailyRewardCoins: REWARD_CONFIG.DAILY_CONSISTENCY_COINS,
    };
  });

  const requiredFocusMinutes = dailyTasksProgress.reduce((s, d) => s + d.requiredFocusMinutes, 0);
  const completedFocusMinutes = dailyTasksProgress.reduce((s, d) => s + d.completedFocusMinutes, 0);
  const dailyRewardEarnedToday = dailyTasksProgress.some((d) => d.rewardClaimedToday);
  const checkInGuidance = todayLog?.energyLevel
    ? buildEnergyRecommendations({
        energyLevel: todayLog.energyLevel,
        sleepHours: todayLog.sleepHours,
        stressLevel: todayLog.stressLevel,
        workloadLevel: todayLog.workloadLevel,
      })
    : null;

  const milestones = STREAK_MILESTONES.map((m) => ({
    ...m,
    unlocked: (world.claimedMilestones || []).includes(m.days),
    progressPercent: Math.min(100, Math.round((world.streakDays / m.days) * 100)),
  }));

  return {
    score: world.consistencyScore,
    energy: world.energy,
    streakDays: world.streakDays,
    lifetimeProductiveDays: world.lifetimeProductiveDays || world.streakDays,
    claimedMilestones: world.claimedMilestones || [],
    milestoneHistory: world.milestoneHistory || [],
    milestones,
    missedDaysCount: world.missedDaysCount,
    islandHealth: world.islandHealth,
    recoveryModeActive: world.recoveryModeActive,
    todayCheckIn: todayLog,
    checkInGuidance,
    weeklySummary: {
      tasksCompleted: completedWeek,
      tasksMissed: missedWeek,
      focusMinutes: weeklyFocusMinutes,
      focusSessions: focusWeek.length,
    },
    dailyConsistencySummary: {
      dateKey: todayKey,
      completedToday: dailyTasksProgress.some((d) => d.completedToday),
      requiredFocusMinutes: requiredFocusMinutes || 15,
      completedFocusMinutes,
      remainingFocusMinutes: Math.max(0, (requiredFocusMinutes || 15) - completedFocusMinutes),
      dailyRewardCoins: REWARD_CONFIG.DAILY_CONSISTENCY_COINS,
      dailyRewardEarnedToday,
      streakDays: world.streakDays,
      tasks: dailyTasksProgress,
    },
    recoveryMissions,
    history: logs.reverse(),
    disclaimer:
      'Consistency Score is a transparent reflection of your recent tasks, focus sessions, and recovery actions in HABITERRA — not a clinical or psychological measurement.',
  };
}
