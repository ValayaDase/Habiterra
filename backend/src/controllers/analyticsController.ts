import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Achievement } from '../models/Achievement';
import { ConsistencyLog } from '../models/ConsistencyLog';
import { FocusSession } from '../models/FocusSession';
import { Task } from '../models/Task';
import { WalletTransaction } from '../models/WalletTransaction';
import { WorldObject } from '../models/WorldObject';
import { getConsistencyOverview } from '../services/consistencyService';
import { generateProductivityIntelligence } from '../services/productivityIntelligenceService';
import { ensureWallet } from '../services/rewardService';
import { getFullWorldState } from '../services/worldService';
import { endOfDay, getDayKey, startOfDay } from '../utils/appHelpers';

export async function getAnalyticsOverview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const [
      totalTasks,
      completedTasks,
      missedTasks,
      focusSessions,
      wallet,
      transactions,
      worldObjectsCount,
      achievements,
      consistency,
    ] = await Promise.all([
      Task.countDocuments({ userId }),
      Task.countDocuments({ userId, status: 'completed' }),
      Task.countDocuments({ userId, status: 'missed' }),
      FocusSession.find({ userId, status: 'completed' }).sort({ completedAt: -1 }),
      ensureWallet(userId),
      WalletTransaction.find({ userId }).sort({ createdAt: -1 }).limit(30),
      WorldObject.countDocuments({ userId }),
      Achievement.find({ userId }).sort({ unlockedAt: -1 }),
      getConsistencyOverview(userId),
    ]);

    const totalFocusMinutes = focusSessions.reduce((s, f) => s + (f.actualMinutes || 0), 0);
    const completionRate =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    res.json({
      success: true,
      overview: {
        totalTasks,
        completedTasks,
        missedTasks,
        completionRate,
        totalFocusMinutes,
        totalFocusHours: Math.round((totalFocusMinutes / 60) * 10) / 10,
        focusSessionCount: focusSessions.length,
        wallet: {
          balance: wallet.balance,
          totalEarned: wallet.totalEarned,
          totalSpent: wallet.totalSpent,
        },
        worldObjectsCount,
        consistencyScore: consistency.score,
        islandHealth: consistency.islandHealth,
        streakDays: consistency.streakDays,
        achievements,
        recentTransactions: transactions,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getWeeklyAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const days: Array<{
      dateKey: string;
      label: string;
      focusMinutes: number;
      tasksCompleted: number;
      coinsEarned: number;
      coinsSpent: number;
      consistencyScore: number;
    }> = [];

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const rangeStart = startOfDay(sevenDaysAgo);

    const [tasks, sessions, transactions, logs] = await Promise.all([
      Task.find({ userId, status: 'completed', completedAt: { $gte: rangeStart } }),
      FocusSession.find({ userId, status: 'completed', completedAt: { $gte: rangeStart } }),
      WalletTransaction.find({ userId, createdAt: { $gte: rangeStart } }),
      ConsistencyLog.find({ userId }),
    ]);

    const logMap = new Map(logs.map((l) => [l.dateKey, l]));

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = getDayKey(d);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });

      const dayTasks = tasks.filter(
        (t) => t.completedAt && getDayKey(new Date(t.completedAt)) === dateKey
      ).length;
      const dayFocus = sessions
        .filter((s) => s.completedAt && getDayKey(new Date(s.completedAt)) === dateKey)
        .reduce((sum, s) => sum + (s.actualMinutes || 0), 0);
      const dayEarned = transactions
        .filter(
          (tx) =>
            (tx.type === 'earn' || tx.type === 'bonus') &&
            getDayKey(new Date(tx.createdAt)) === dateKey
        )
        .reduce((sum, tx) => sum + tx.amount, 0);
      const daySpent = transactions
        .filter((tx) => tx.type === 'spend' && getDayKey(new Date(tx.createdAt)) === dateKey)
        .reduce((sum, tx) => sum + tx.amount, 0);

      const log = logMap.get(dateKey);
      days.push({
        dateKey,
        label,
        focusMinutes: dayFocus,
        tasksCompleted: dayTasks,
        coinsEarned: dayEarned,
        coinsSpent: daySpent,
        consistencyScore: log?.consistencyScore ?? 70,
      });
    }

    // Also build 28-day heatmap
    const heatmap: Array<{ dateKey: string; count: number; focusMinutes: number }> = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = getDayKey(d);
      const log = logMap.get(dateKey);
      heatmap.push({
        dateKey,
        count: (log?.tasksCompleted || 0) + (log?.recoveryCompleted || 0),
        focusMinutes: log?.focusMinutes || 0,
      });
    }

    res.json({ success: true, weekly: days, heatmap });
  } catch (err) {
    next(err);
  }
}

export async function getCategoryAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const categories = ['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'];

    const [tasks, sessions] = await Promise.all([
      Task.find({ userId }),
      FocusSession.find({ userId, status: 'completed' }),
    ]);

    const breakdown = categories.map((cat) => {
      const catTasks = tasks.filter((t) => t.category === cat);
      const completed = catTasks.filter((t) => t.status === 'completed').length;
      const focusMinutes = sessions
        .filter((s) => s.category === cat)
        .reduce((sum, s) => sum + (s.actualMinutes || 0), 0);
      return {
        category: cat,
        totalTasks: catTasks.length,
        completedTasks: completed,
        focusMinutes,
      };
    });

    res.json({ success: true, categories: breakdown });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardSummary(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const todayStart = startOfDay();
    const todayEnd = endOfDay();

    const [todayTasks, allPending, wallet, recentTransactions, worldState, consistency] =
      await Promise.all([
        Task.find({
          userId,
          dueDate: { $gte: todayStart, $lte: todayEnd },
        }).sort({ status: 1, priority: 1 }),
        Task.find({ userId, status: 'pending' }).sort({ dueDate: 1 }).limit(6),
        ensureWallet(userId),
        WalletTransaction.find({ userId }).sort({ createdAt: -1 }).limit(5),
        getFullWorldState(userId),
        getConsistencyOverview(userId),
      ]);

    const completedToday = todayTasks.filter((t) => t.status === 'completed').length;
    const totalToday = todayTasks.length;
    const remainingToday = Math.max(0, totalToday - completedToday);
    const completionPercent =
      totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

    const todayKey = getDayKey();
    const coinsEarnedToday =
      wallet.dailyEarnedDate === todayKey ? wallet.dailyEarnedAmount : 0;

    res.json({
      success: true,
      todayProgress: {
        completed: completedToday,
        remaining: remainingToday,
        total: totalToday,
        percentage: completionPercent,
        dailyGoalTarget: 3,
      },
      wallet: {
        balance: wallet.balance,
        totalEarned: wallet.totalEarned,
        totalSpent: wallet.totalSpent,
        earnedToday: coinsEarnedToday,
        recentTransactions,
      },
      consistency: {
        score: consistency.score,
        energy: consistency.energy,
        streakDays: consistency.streakDays,
        islandHealth: consistency.islandHealth,
        recoveryModeActive: consistency.recoveryModeActive,
        weeklyFocusMinutes: consistency.weeklySummary.focusMinutes,
        recoveryMissionsCount: consistency.recoveryMissions.length,
      },
      commitments: todayTasks.length > 0 ? todayTasks : allPending,
      world: worldState.world,
      worldObjects: worldState.objects,
    });
  } catch (err) {
    next(err);
  }
}

export async function getProductivityIntelligence(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const intelligence = await generateProductivityIntelligence(req.userId!);
    res.json({ success: true, ...intelligence });
  } catch (err) {
    next(err);
  }
}
