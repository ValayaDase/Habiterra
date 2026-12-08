import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { ConsistencyLog } from '../models/ConsistencyLog';
import {
  completeRecoveryMission,
  getConsistencyOverview,
  simulateMissedDays,
  submitDailyCheckIn,
} from '../services/consistencyService';

export async function getConsistency(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const overview = await getConsistencyOverview(req.userId!);
    res.json({ success: true, ...overview });
  } catch (err) {
    next(err);
  }
}

export async function getConsistencyHistory(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const logs = await ConsistencyLog.find({ userId: req.userId! })
      .sort({ dateKey: -1 })
      .limit(30);
    res.json({ success: true, history: logs.reverse() });
  } catch (err) {
    next(err);
  }
}

export async function handleSimulateMiss(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const days = Number(req.body?.days) || 3;
    const result = await simulateMissedDays(req.userId!, Math.min(7, Math.max(1, days)));
    res.json({
      success: true,
      message:
        'Your world has slowed down due to missed commitments. Gentle recovery missions are ready.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

export async function handleCompleteRecovery(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const result = await completeRecoveryMission({
      userId: req.userId!,
      missionId: req.body.missionId,
    });
    res.json({
      success: true,
      message: `Recovery mission completed! Restored energy and earned ${result.coinsAwarded} coins.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

export async function handleDailyCheckIn(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await submitDailyCheckIn({
      userId: req.userId!,
      energyLevel: req.body.energyLevel,
      sleepHours: req.body.sleepHours,
      stressLevel: req.body.stressLevel,
      workloadLevel: req.body.workloadLevel,
      checkInNote: req.body.checkInNote,
    });
    res.json({
      success: true,
      message: 'Daily energy check-in recorded.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}
