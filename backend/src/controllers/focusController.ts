import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { FocusSession } from '../models/FocusSession';
import { Task } from '../models/Task';
import { recordPositiveActivity } from '../services/consistencyService';
import {
  calculateFocusReward,
  creditCoins,
  unlockAchievement,
} from '../services/rewardService';
import { AppError } from '../utils/appHelpers';

function computeElapsedSeconds(session: InstanceType<typeof FocusSession>): number {
  if (session.status === 'paused' || session.status === 'completed' || session.status === 'cancelled') {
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
      FocusSession.findOne({ userId, status: { $in: ['active', 'paused'] } }).sort({
        createdAt: -1,
      }),
      FocusSession.find({ userId, status: { $in: ['completed', 'cancelled'] } })
        .sort({ createdAt: -1 })
        .limit(20),
    ]);

    res.json({
      success: true,
      activeSession: activeSession
        ? {
            ...activeSession.toObject(),
            elapsedSeconds: computeElapsedSeconds(activeSession),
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
        'You already have an active focus session running. Complete or reset it first.',
        400,
        'ACTIVE_SESSION_EXISTS'
      );
    }

    let taskId = req.body.taskId;
    if (taskId) {
      const task = await Task.findOne({ _id: taskId, userId });
      if (!task) throw new AppError('Linked task not found', 404, 'TASK_NOT_FOUND');
    } else {
      taskId = undefined;
    }

    const now = new Date();
    const session = await FocusSession.create({
      userId,
      taskId,
      title: req.body.title,
      category: req.body.category,
      plannedMinutes: req.body.plannedMinutes,
      startedAt: now,
      lastResumedAt: now,
      accumulatedActiveSeconds: 0,
      status: 'active',
    });

    res.status(201).json({
      success: true,
      session: {
        ...session.toObject(),
        elapsedSeconds: 0,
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

    res.json({
      success: true,
      session: {
        ...session.toObject(),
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

    res.json({
      success: true,
      session: {
        ...session.toObject(),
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
      return res.json({
        success: true,
        alreadyCompleted: true,
        session,
        coinsAwarded: 0,
      });
    }

    if (session.status === 'cancelled') {
      throw new AppError('Cancelled sessions cannot be completed.', 400, 'SESSION_CANCELLED');
    }

    const totalSeconds = computeElapsedSeconds(session);
    // Allow completing once at least 80% of planned duration OR minimum 10s in explicit test/demo or full planned minutes
    // Wait: enforce genuine reward validation! Minimum 10 minutes actual elapsed OR if plannedMinutes <= 15 and >= 80% elapsed,
    // while letting users finish shorter custom sessions cleanly without awarding unearned coins if abandoned too early.
    const elapsedMinutes = Math.round((totalSeconds / 60) * 10) / 10;
    const minRequiredSeconds = Math.min(session.plannedMinutes * 60 * 0.75, 10 * 60);

    // For hackathon/test verification: allow explicit `demoComplete` only in non-production OR require full elapsed time,
    // wait: the prompt says "Only valid completed sessions should qualify for rewards."
    // So if actual elapsed < minRequiredSeconds (unless NODE_ENV !== 'production' and session.plannedMinutes >= 15 and elapsed >= session.plannedMinutes * 60 * 0.75),
    // wait: if someone creates a 1-minute custom focus session and finishes 60s, or finishes a 15-min session:
    // Let's compute reward strictly from actual elapsed minutes (or plannedMinutes if elapsed >= plannedMinutes * 0.75)!
    const qualifiedMinutes =
      totalSeconds >= session.plannedMinutes * 60 * 0.8
        ? session.plannedMinutes
        : Math.floor(totalSeconds / 60);

    const atomicSession = await FocusSession.findOneAndUpdate(
      { _id: session._id, userId, status: { $in: ['active', 'paused'] } },
      {
        $set: {
          status: 'completed',
          completedAt: new Date(),
          accumulatedActiveSeconds: totalSeconds,
          actualMinutes: Math.max(1, Math.round(elapsedMinutes) || qualifiedMinutes),
        },
      },
      { returnDocument: 'after' }
    );

    if (!atomicSession) {
      return res.json({ success: true, alreadyCompleted: true, session, coinsAwarded: 0 });
    }

    // Check validity for coin rewards:
    // Valid if elapsed >= 10 minutes OR (plannedMinutes >= 1 && totalSeconds >= plannedMinutes * 60 * 0.8 && plannedMinutes >= 10)
    const isRewardEligible = qualifiedMinutes >= 10 && totalSeconds >= minRequiredSeconds;
    let coinsAwarded = 0;
    let walletBalance = 0;

    if (isRewardEligible && !atomicSession.rewardClaimed) {
      const reward = calculateFocusReward(atomicSession.category, qualifiedMinutes);
      if (reward > 0) {
        const rewardRes = await creditCoins({
          userId,
          amount: reward,
          category: 'Focus Session',
          description: `Completed ${qualifiedMinutes}m ${atomicSession.category} focus: ${atomicSession.title}`,
          referenceType: 'FocusSession',
          referenceId: atomicSession._id.toString(),
          idempotencyKey: `focus_complete:${atomicSession._id.toString()}`,
        });
        coinsAwarded = rewardRes.awarded;
        walletBalance = rewardRes.wallet.balance;
        atomicSession.rewardClaimed = true;
        atomicSession.coinsAwarded = coinsAwarded;
        await atomicSession.save();
      }
    }

    const world = await recordPositiveActivity({
      userId,
      type: 'focus',
      minutes: atomicSession.actualMinutes,
    });

    if (isRewardEligible) {
      await unlockAchievement({
        userId,
        key: 'deep_focus_spark',
        title: 'Quiet Momentum',
        description: 'Completed a rewarded deep focus session.',
        badgeColor: 'forest',
        coinsAwarded: 15,
      });
    }

    res.json({
      success: true,
      alreadyCompleted: false,
      session: atomicSession,
      rewardEligible: isRewardEligible,
      coinsAwarded,
      walletBalance,
      world,
      message: isRewardEligible
        ? `Session complete! Earned ${coinsAwarded} HABITERRA Coins.`
        : 'Session recorded! Focus sessions of at least 10 minutes earn HABITERRA Coins.',
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelFocusSession(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const session = await FocusSession.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId!, status: { $in: ['active', 'paused'] } },
      { $set: { status: 'cancelled' } },
      { returnDocument: 'after' }
    );
    if (!session) throw new AppError('Active focus session not found', 404, 'SESSION_NOT_FOUND');

    res.json({ success: true, session, message: 'Focus session reset.' });
  } catch (err) {
    next(err);
  }
}
