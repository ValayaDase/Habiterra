import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { askMentor, getMentorRecommendations } from '../services/aiMentorService';

export async function chatWithMentor(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await askMentor({
      userId: req.userId!,
      message: req.body.message,
      history: req.body.history,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendations(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await getMentorRecommendations(req.userId!);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}
