import { Types } from 'mongoose';
import { ConsistencyLog } from '../models/ConsistencyLog';
import { FocusSession } from '../models/FocusSession';
import { RecoveryMission } from '../models/RecoveryMission';
import { Task } from '../models/Task';
import { World, IslandHealth } from '../models/World';
import { AppError, daysBetween, getDayKey, startOfDay, endOfDay } from '../utils/appHelpers';
import { creditCoins, REWARD_CONFIG, unlockAchievement } from './rewardService';
import { initializeStarterWorld } from './worldService';

function computeIslandHealth(energy: number, recoveryModeActive: boolean, score: number): IslandHealth {
  if (recoveryModeActive && energy < 55) return 'slowed';
  if (recoveryModeActive && energy >= 55) return 'recovering';
  if (energy >= 80 && score >= 75) return 'flourishing';
  if (energy <= 45 || score < 45) return 'slowed';
  return 'steady';
}

export async function generateRecoveryMissionsIfNeeded(userId: string | Types.ObjectId) {
  const existingActive = await RecoveryMission.find({ userId, status: 'active' });
  if (existingActive.length > 0) {
    return existingActive;
  }

  const missions = await RecoveryMission.create([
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

  return missions;
}

export async function evaluateConsistency(userId: string | Types.ObjectId) {
  const world = await initializeStarterWorld(userId);
  const today = new Date();
  const todayKey = getDayKey(today);

  // Check inactivity gap since lastActiveDate
  if (world.lastActiveDate && world.lastActiveDate !== todayKey) {
    const lastDate = new Date(`${world.lastActiveDate}T00:00:00`);
    const gap = daysBetween(lastDate, today);
    if (gap === 1) {
      // One missed day: growth pauses gently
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
}) {
  const { userId, type, minutes = 0 } = params;
  const world = await initializeStarterWorld(userId);
  const todayKey = getDayKey();

  const isNewActiveDay = world.lastActiveDate !== todayKey;
  if (isNewActiveDay) {
    if (world.lastActiveDate) {
      const gap = daysBetween(new Date(`${world.lastActiveDate}T00:00:00`), new Date());
      if (gap <= 1) {
        world.streakDays += 1;
      } else {
        world.streakDays = 1;
      }
    } else {
      world.streakDays = Math.max(1, world.streakDays);
    }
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

  // Upsert today's ConsistencyLog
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
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  // Check 7-day streak milestone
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

  // Check daily goal completion bonus (3+ tasks completed today)
  const todayCompletedTasks = await Task.countDocuments({
    userId,
    status: 'completed',
    completedAt: { $gte: startOfDay(), $lte: endOfDay() },
  });

  if (todayCompletedTasks >= 3) {
    await creditCoins({
      userId,
      amount: REWARD_CONFIG.DAILY_GOALS_BONUS,
      category: 'Daily Bonus',
      description: `Completed daily commitment goal (${todayCompletedTasks} tasks today)`,
      referenceType: 'DailyGoal',
      referenceId: todayKey,
      idempotencyKey: `daily_goal:${userId.toString()}:${todayKey}`,
      type: 'bonus',
    });
  }

  return world;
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
        note: `Completed recovery mission: ${mission.title}`,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  await unlockAchievement({
    userId,
    key: 'gentle_return',
    title: 'Begin Again',
    description: 'Completed a recovery mission and restored life to your island.',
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

  const [completedWeek, missedWeek, focusWeek, logs] = await Promise.all([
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
  ]);

  const weeklyFocusMinutes = focusWeek.reduce((sum, s) => sum + (s.actualMinutes || 0), 0);

  return {
    score: world.consistencyScore,
    energy: world.energy,
    streakDays: world.streakDays,
    missedDaysCount: world.missedDaysCount,
    islandHealth: world.islandHealth,
    recoveryModeActive: world.recoveryModeActive,
    weeklySummary: {
      tasksCompleted: completedWeek,
      tasksMissed: missedWeek,
      focusMinutes: weeklyFocusMinutes,
      focusSessions: focusWeek.length,
    },
    recoveryMissions,
    history: logs.reverse(),
    disclaimer:
      'Consistency Score is a transparent reflection of your recent tasks, focus sessions, and recovery actions in HABITERRA — not a clinical or psychological measurement.',
  };
}
