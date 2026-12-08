import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { FocusSession } from '../models/FocusSession';
import { Task } from '../models/Task';
import { recordPositiveActivity } from '../services/consistencyService';
import {
  awardDailyConsistencyReward,
  ensureWallet,
  unlockAchievement,
} from '../services/rewardService';
import { AppError, getDayKey, startOfDay } from '../utils/appHelpers';

function computeElapsedSeconds(session: InstanceType<typeof FocusSession>): number {
  if (
    session.status === 'paused' ||
    session.status === 'completed' ||
    session.status === 'interrupted' ||
    session.status === 'cancelled'
  ) {
    return session.accumulatedActiveSeconds;
  }
  const now = Date.now();
  const delta = Math.max(0, Math.floor((now - session.lastResumedAt.getTime()) / 1000));
  return session.accumulatedActiveSeconds + delta;
}

export async function listFocusSessions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const [activeSession, history] = await Promise.all([
      FocusSession.findOne({ userId, status: { $in: ['active', 'paused'] } })
        .populate('taskId', 'title category taskType status requiredDailyFocusMinutes requiredDailySessions actualMinutes dailyCompletionHistory')
        .sort({ createdAt: -1 }),
      FocusSession.find({
        userId,
        status: { $in: ['completed', 'interrupted', 'cancelled'] },
      })
        .populate('taskId', 'title category taskType status')
        .sort({ createdAt: -1 })
        .limit(20),
    ]);

    res.json({
      success: true,
      activeSession: activeSession
        ? {
            ...activeSession.toObject(),
            elapsedSeconds: computeElapsedSeconds(activeSession),
            serverTimestamp: new Date().toISOString(),
          }
        : null,
      history,
    });
  } catch (err) {
    next(err);
  }
}

export async function startFocusSession(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const existingActive = await FocusSession.findOne({
      userId,
      status: { $in: ['active', 'paused'] },
    });

    if (existingActive) {
      throw new AppError(
        'You already have an active focus session running. Complete or exit it first.',
        400,
        'ACTIVE_SESSION_EXISTS'
      );
    }

    const taskId = req.body.taskId;
    if (!taskId) {
      throw new AppError('Please select a task before starting a focus session.', 400, 'TASK_REQUIRED');
    }

    const task = await Task.findOne({ _id: taskId, userId });
    if (!task) {
      throw new AppError('Selected task not found', 404, 'TASK_NOT_FOUND');
    }

    const duration = Number(req.body.plannedMinutes ?? req.body.selectedDuration);
    if (!Number.isFinite(duration) || duration < 1 || duration > 180) {
      throw new AppError('Focus duration must be between 1 and 180 minutes.', 400, 'INVALID_DURATION');
    }

    const now = new Date();
    const session = await FocusSession.create({
      userId,
      taskId: task._id,
      title: req.body.title?.trim() || task.title,
      category: req.body.category || task.category,
      plannedMinutes: duration,
      selectedDuration: duration,
      startedAt: now,
      lastResumedAt: now,
      accumulatedActiveSeconds: 0,
      actualMinutes: 0,
      actualDuration: 0,
      status: 'active',
      rewardType: task.taskType === 'consistency' ? 'daily_consistency' : 'none',
    });

    const populated = await FocusSession.findById(session._id).populate(
      'taskId',
      'title category taskType status requiredDailyFocusMinutes requiredDailySessions actualMinutes dailyCompletionHistory'
    );

    res.status(201).json({
      success: true,
      session: {
        ...(populated || session).toObject(),
        elapsedSeconds: 0,
        serverTimestamp: now.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function pauseFocusSession(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const session = await FocusSession.findOne({
      _id: req.params.id,
      userId: req.userId!,
      status: 'active',
    });
    if (!session) throw new AppError('Active focus session not found', 404, 'SESSION_NOT_FOUND');

    const now = new Date();
    const delta = Math.max(0, Math.floor((now.getTime() - session.lastResumedAt.getTime()) / 1000));
    session.accumulatedActiveSeconds += delta;
    session.interruptionsCount = (session.interruptionsCount || 0) + 1;
    session.pausedAt = now;
    session.status = 'paused';
    await session.save();

    const populated = await FocusSession.findById(session._id).populate(
      'taskId',
      'title category taskType status requiredDailyFocusMinutes requiredDailySessions actualMinutes dailyCompletionHistory'
    );

    res.json({
      success: true,
      session: {
        ...(populated || session).toObject(),
        elapsedSeconds: session.accumulatedActiveSeconds,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function resumeFocusSession(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const session = await FocusSession.findOne({
      _id: req.params.id,
      userId: req.userId!,
      status: 'paused',
    });
    if (!session) throw new AppError('Paused focus session not found', 404, 'SESSION_NOT_FOUND');

    session.lastResumedAt = new Date();
    session.pausedAt = undefined;
    session.status = 'active';
    await session.save();

    const populated = await FocusSession.findById(session._id).populate(
      'taskId',
      'title category taskType status requiredDailyFocusMinutes requiredDailySessions actualMinutes dailyCompletionHistory'
    );

    res.json({
      success: true,
      session: {
        ...(populated || session).toObject(),
        elapsedSeconds: session.accumulatedActiveSeconds,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function completeFocusSession(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const session = await FocusSession.findOne({ _id: req.params.id, userId });
    if (!session) throw new AppError('Focus session not found', 404, 'SESSION_NOT_FOUND');

    if (session.status === 'completed') {
      const wallet = await ensureWallet(userId);
      return res.json({
        success: true,
        alreadyCompleted: true,
        session,
        rewardEligible: session.coinsAwarded > 0,
        coinsAwarded: 0,
        walletBalance: wallet.balance,
        message: 'Focus session already completed.',
      });
    }

    if (session.status === 'interrupted' || session.status === 'cancelled') {
      throw new AppError(
        'Interrupted or cancelled sessions cannot be completed.',
        400,
        'SESSION_INTERRUPTED'
      );
    }

    // Strict backend timestamp verification: full selectedDuration / plannedMinutes must elapse
    const totalSeconds = computeElapsedSeconds(session);
    const targetMinutes = session.selectedDuration || session.plannedMinutes;
    const requiredSeconds = targetMinutes * 60;

    if (totalSeconds < requiredSeconds) {
      const remaining = requiredSeconds - totalSeconds;
      throw new AppError(
        `Timer still has ${remaining}s remaining. Complete the full ${targetMinutes}-minute duration before finishing.`,
        400,
        'TIMER_NOT_COMPLETE'
      );
    }

    const completedAt = new Date();
    const actualDurationMinutes = Math.max(targetMinutes, Math.floor(totalSeconds / 60));

    const atomicSession = await FocusSession.findOneAndUpdate(
      { _id: session._id, userId, status: { $in: ['active', 'paused'] } },
      {
        $set: {
          status: 'completed',
          completedAt,
          accumulatedActiveSeconds: totalSeconds,
          actualMinutes: actualDurationMinutes,
          actualDuration: actualDurationMinutes,
        },
      },
      { returnDocument: 'after' }
    );

    if (!atomicSession) {
      const latest = await FocusSession.findById(session._id);
      const wallet = await ensureWallet(userId);
      return res.json({
        success: true,
        alreadyCompleted: true,
        session: latest || session,
        rewardEligible: false,
        coinsAwarded: 0,
        walletBalance: wallet.balance,
        message: 'Focus session already processed.',
      });
    }

    const linkedTask = atomicSession.taskId
      ? await Task.findOne({ _id: atomicSession.taskId, userId })
      : null;

    let coinsAwarded = 0;
    let walletBalance = (await ensureWallet(userId)).balance;
    let dailyConsistencyQualified = false;
    let dailyProgress: {
      focusMinutesToday: number;
      requiredFocusMinutes: number;
      sessionsToday: number;
      requiredSessions: number;
      completedToday: boolean;
    } | null = null;

    if (linkedTask) {
      // Update cumulative focus minutes logged on the task WITHOUT marking a normal task complete
      linkedTask.actualMinutes = (linkedTask.actualMinutes || 0) + actualDurationMinutes;
      await linkedTask.save();

      if (linkedTask.taskType === 'consistency') {
        const todayKey = getDayKey(completedAt);
        const dayStart = startOfDay(completedAt);
        const dayEnd = new Date(dayStart);
        dayEnd.setHours(23, 59, 59, 999);

        const completedTodaySessions = await FocusSession.find({
          userId,
          taskId: linkedTask._id,
          status: 'completed',
          completedAt: { $gte: dayStart, $lte: dayEnd },
        });

        const focusMinutesToday = completedTodaySessions.reduce(
          (sum, s) => sum + (s.actualDuration || s.actualMinutes || 0),
          0
        );
        const requiredFocusMinutes = linkedTask.requiredDailyFocusMinutes || 15;
        const requiredSessions = linkedTask.requiredDailySessions || 1;
        const alreadyInHistory = (linkedTask.dailyCompletionHistory || []).some(
          (h) => h.dateKey === todayKey
        );

        const meetsRequirement =
          completedTodaySessions.length >= requiredSessions &&
          focusMinutesToday >= requiredFocusMinutes;

        dailyProgress = {
          focusMinutesToday,
          requiredFocusMinutes,
          sessionsToday: completedTodaySessions.length,
          requiredSessions,
          completedToday: alreadyInHistory || meetsRequirement,
        };

        if (meetsRequirement && !alreadyInHistory) {
          dailyConsistencyQualified = true;
          const rewardRes = await awardDailyConsistencyReward({
            userId,
            taskId: linkedTask._id,
            taskTitle: linkedTask.title,
            focusSessionId: atomicSession._id,
            dateKey: todayKey,
          });
          coinsAwarded = rewardRes.awarded;
          walletBalance = rewardRes.wallet.balance;

          linkedTask.dailyCompletionHistory.push({
            dateKey: todayKey,
            completedAt,
            focusMinutes: focusMinutesToday,
            sessionsCount: completedTodaySessions.length,
            rewardClaimed: coinsAwarded > 0,
            coinsAwarded,
            focusSessionIds: completedTodaySessions.map((s) => s._id.toString()),
          });
          linkedTask.completedAt = completedAt;
          linkedTask.coinsAwarded = (linkedTask.coinsAwarded || 0) + coinsAwarded;
          await linkedTask.save();

          atomicSession.rewardType = 'daily_consistency';
          atomicSession.rewardClaimed = coinsAwarded > 0;
          atomicSession.coinsAwarded = coinsAwarded;
          await atomicSession.save();
        }
      }
    }

    // Normal task focus sessions never award daily consistency reward or increment streak
    const world = await recordPositiveActivity({
      userId,
      type: 'focus',
      minutes: actualDurationMinutes,
      qualifiesForStreak: dailyConsistencyQualified,
      dateKey: getDayKey(completedAt),
    });

    await unlockAchievement({
      userId,
      key: 'deep_focus_spark',
      title: 'Quiet Momentum',
      description: 'Completed a full verified focus session.',
      badgeColor: 'forest',
      coinsAwarded: 0,
    });

    const populatedSession = await FocusSession.findById(atomicSession._id).populate(
      'taskId',
      'title category taskType status requiredDailyFocusMinutes requiredDailySessions actualMinutes dailyCompletionHistory'
    );

    let message = `Completed ${actualDurationMinutes}m focus session on "${linkedTask?.title || atomicSession.title}".`;
    if (linkedTask?.taskType === 'consistency') {
      if (coinsAwarded > 0) {
        message = `Daily Consistency requirement met! Earned +${coinsAwarded} HABITERRA Coins.`;
      } else if (dailyProgress && !dailyProgress.completedToday) {
        message = `Progress saved: ${dailyProgress.focusMinutesToday}/${dailyProgress.requiredFocusMinutes}m (${dailyProgress.sessionsToday}/${dailyProgress.requiredSessions} sessions) toward today's +10 coin reward.`;
      } else {
        message = `Focus session complete! Today's +10 Daily Consistency reward was already claimed.`;
      }
    } else if (linkedTask) {
      message = `Focus complete (${actualDurationMinutes}m logged on "${linkedTask.title}"). Mark the task done when finished to earn +2 coins.`;
    }

    res.json({
      success: true,
      alreadyCompleted: false,
      session: populatedSession || atomicSession,
      task: linkedTask,
      dailyProgress,
      rewardEligible: coinsAwarded > 0,
      coinsAwarded,
      walletBalance,
      world,
      message,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelFocusSession(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const existing = await FocusSession.findOne({
      _id: req.params.id,
      userId: req.userId!,
      status: { $in: ['active', 'paused'] },
    });
    if (!existing) throw new AppError('Active focus session not found', 404, 'SESSION_NOT_FOUND');

    const totalSeconds = computeElapsedSeconds(existing);
    const actualMinutes = Math.floor(totalSeconds / 60);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Exited before completing selected focus duration';

    const session = await FocusSession.findOneAndUpdate(
      { _id: existing._id, userId: req.userId!, status: { $in: ['active', 'paused'] } },
      {
        $set: {
          status: 'interrupted',
          accumulatedActiveSeconds: totalSeconds,
          actualMinutes,
          actualDuration: actualMinutes,
          interruptionReason: reason,
          rewardClaimed: false,
          coinsAwarded: 0,
          rewardType: 'none',
        },
      },
      { returnDocument: 'after' }
    );

    res.json({
      success: true,
      session,
      coinsAwarded: 0,
      message: 'Focus session interrupted early. 0 coins awarded; task status unchanged.',
    });
  } catch (err) {
    next(err);
  }
}
