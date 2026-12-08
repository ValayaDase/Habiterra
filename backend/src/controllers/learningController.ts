import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import {
  addFlashcardToTopic,
  createLearningTopic,
  listUserLearningTopics,
  recordQuizAttempt,
  reviewFlashcardSm2,
} from '../services/learningService';

export async function getLearningTopics(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const data = await listUserLearningTopics(req.userId!);
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function postLearningTopic(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const topic = await createLearningTopic({
      userId: req.userId!,
      subject: req.body.subject,
      topic: req.body.topic,
      notes: req.body.notes,
    });
    res.status(201).json({ success: true, topic });
  } catch (err) {
    next(err);
  }
}

export async function postFlashcard(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const topic = await addFlashcardToTopic({
      userId: req.userId!,
      topicId: String(req.params.id),
      front: req.body.front,
      back: req.body.back,
    });
    res.status(201).json({ success: true, topic });
  } catch (err) {
    next(err);
  }
}

export async function postFlashcardReview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await reviewFlashcardSm2({
      userId: req.userId!,
      topicId: String(req.params.id),
      cardId: String(req.params.cardId),
      quality: req.body.quality,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postQuizAttempt(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const topic = await recordQuizAttempt({
      userId: req.userId!,
      topicId: String(req.params.id),
      quizType: req.body.quizType,
      totalQuestions: req.body.totalQuestions,
      correctCount: req.body.correctCount,
    });
    res.status(201).json({ success: true, topic });
  } catch (err) {
    next(err);
  }
}
