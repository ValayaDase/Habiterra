import { Types } from 'mongoose';
import { IFlashcard, ILearningTopic, LearningTopic } from '../models/LearningTopic';
import { AppError } from '../utils/appHelpers';

export interface Sm2Result {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: Date;
}

/**
 * Standard SM-2 Spaced Repetition Algorithm
 * quality: 0 (blackout) .. 5 (perfect recall)
 */
export function computeSm2Update(
  params: { repetitions: number; intervalDays: number; easeFactor: number },
  quality: number,
  now: Date = new Date()
): Sm2Result {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let { repetitions, intervalDays, easeFactor } = params;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))
  );

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return { repetitions, intervalDays, easeFactor, nextReviewAt };
}

export function computeTopicMastery(topic: Pick<ILearningTopic, 'flashcards' | 'quizAttempts'>): number {
  const cards = topic.flashcards || [];
  const quizzes = topic.quizAttempts || [];

  let cardScore = 40;
  if (cards.length > 0) {
    const avgRep = cards.reduce((s, c) => s + Math.min(5, c.repetitions), 0) / cards.length;
    const avgQuality =
      cards.reduce((s, c) => s + (c.lastQuality ?? 3), 0) / cards.length;
    cardScore = Math.round(((avgRep / 5) * 0.5 + (avgQuality / 5) * 0.5) * 100);
  }

  let quizScore = cardScore;
  if (quizzes.length > 0) {
    const delayed = quizzes.filter((q) => q.quizType === 'delayed');
    const source = delayed.length > 0 ? delayed : quizzes;
    quizScore = Math.round(
      source.reduce((s, q) => s + q.scorePercent, 0) / source.length
    );
  }

  if (cards.length === 0 && quizzes.length === 0) return 25;
  return Math.max(0, Math.min(100, Math.round(cardScore * 0.45 + quizScore * 0.55)));
}

export function analyzeRetention(topics: ILearningTopic[]) {
  const immediateScores: number[] = [];
  const delayedScores: number[] = [];
  let dueCardsCount = 0;
  const now = Date.now();
  const recommendations: Array<{ topicId: string; subject: string; topic: string; reason: string }> = [];

  for (const t of topics) {
    const dueForTopic = t.flashcards.filter(
      (c) => new Date(c.nextReviewAt).getTime() <= now
    ).length;
    dueCardsCount += dueForTopic;

    const imm = t.quizAttempts.filter((q) => q.quizType === 'immediate');
    const del = t.quizAttempts.filter((q) => q.quizType === 'delayed');
    imm.forEach((q) => immediateScores.push(q.scorePercent));
    del.forEach((q) => delayedScores.push(q.scorePercent));

    const immAvg = imm.length
      ? imm.reduce((s, q) => s + q.scorePercent, 0) / imm.length
      : null;
    const delAvg = del.length
      ? del.reduce((s, q) => s + q.scorePercent, 0) / del.length
      : null;

    if (immAvg !== null && delAvg !== null && immAvg - delAvg >= 15) {
      recommendations.push({
        topicId: t._id.toString(),
        subject: t.subject,
        topic: t.topic,
        reason: `Retention dropped from ${Math.round(immAvg)}% (immediate) to ${Math.round(
          delAvg
        )}% (delayed). Schedule a quick spaced review.`,
      });
    } else if (dueForTopic > 0) {
      recommendations.push({
        topicId: t._id.toString(),
        subject: t.subject,
        topic: t.topic,
        reason: `${dueForTopic} flashcard${dueForTopic > 1 ? 's' : ''} due for SM-2 review today.`,
      });
    } else if (t.masteryScore < 60 && t.flashcards.length > 0) {
      recommendations.push({
        topicId: t._id.toString(),
        subject: t.subject,
        topic: t.topic,
        reason: `Mastery at ${t.masteryScore}% — try a delayed recall quiz to reinforce.`,
      });
    }
  }

  const immediateAvg = immediateScores.length
    ? Math.round(immediateScores.reduce((a, b) => a + b, 0) / immediateScores.length)
    : null;
  const delayedAvg = delayedScores.length
    ? Math.round(delayedScores.reduce((a, b) => a + b, 0) / delayedScores.length)
    : null;

  return {
    dueCardsCount,
    immediateAvg,
    delayedAvg,
    retentionDropDetected:
      immediateAvg !== null && delayedAvg !== null && immediateAvg - delayedAvg >= 15,
    recommendations,
  };
}

export async function listUserLearningTopics(userId: string | Types.ObjectId) {
  const topics = await LearningTopic.find({ userId }).sort({ updatedAt: -1 });
  const retention = analyzeRetention(topics);
  return { topics, retention };
}

export async function createLearningTopic(params: {
  userId: string | Types.ObjectId;
  subject: string;
  topic: string;
  notes?: string;
}) {
  const created = await LearningTopic.create({
    userId: params.userId,
    subject: params.subject.trim(),
    topic: params.topic.trim(),
    notes: params.notes?.trim() || '',
    masteryScore: 25,
  });
  return created;
}

export async function addFlashcardToTopic(params: {
  userId: string | Types.ObjectId;
  topicId: string;
  front: string;
  back: string;
}) {
  const topic = await LearningTopic.findOne({ _id: params.topicId, userId: params.userId });
  if (!topic) throw new AppError('Learning topic not found', 404, 'TOPIC_NOT_FOUND');

  topic.flashcards.push({
    _id: new Types.ObjectId(),
    front: params.front.trim(),
    back: params.back.trim(),
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    nextReviewAt: new Date(),
  } as IFlashcard);
  topic.masteryScore = computeTopicMastery(topic);
  await topic.save();
  return topic;
}

export async function reviewFlashcardSm2(params: {
  userId: string | Types.ObjectId;
  topicId: string;
  cardId: string;
  quality: number;
}) {
  const topic = await LearningTopic.findOne({ _id: params.topicId, userId: params.userId });
  if (!topic) throw new AppError('Learning topic not found', 404, 'TOPIC_NOT_FOUND');

  const card = topic.flashcards.find((c) => c._id.toString() === params.cardId);
  if (!card) throw new AppError('Flashcard not found', 404, 'CARD_NOT_FOUND');

  const sm2 = computeSm2Update(
    {
      repetitions: card.repetitions,
      intervalDays: card.intervalDays,
      easeFactor: card.easeFactor,
    },
    params.quality
  );

  card.repetitions = sm2.repetitions;
  card.intervalDays = sm2.intervalDays;
  card.easeFactor = sm2.easeFactor;
  card.nextReviewAt = sm2.nextReviewAt;
  card.lastQuality = Math.max(0, Math.min(5, Math.round(params.quality)));
  card.lastReviewedAt = new Date();

  topic.lastStudiedAt = new Date();
  topic.masteryScore = computeTopicMastery(topic);
  await topic.save();

  return { topic, card, sm2 };
}

export async function recordQuizAttempt(params: {
  userId: string | Types.ObjectId;
  topicId: string;
  quizType: 'immediate' | 'delayed';
  totalQuestions: number;
  correctCount: number;
}) {
  const topic = await LearningTopic.findOne({ _id: params.topicId, userId: params.userId });
  if (!topic) throw new AppError('Learning topic not found', 404, 'TOPIC_NOT_FOUND');

  const safeTotal = Math.max(1, params.totalQuestions);
  const safeCorrect = Math.max(0, Math.min(safeTotal, params.correctCount));
  const scorePercent = Math.round((safeCorrect / safeTotal) * 100);

  topic.quizAttempts.push({
    _id: new Types.ObjectId(),
    quizType: params.quizType,
    scorePercent,
    totalQuestions: safeTotal,
    correctCount: safeCorrect,
    takenAt: new Date(),
  });
  topic.lastStudiedAt = new Date();
  topic.masteryScore = computeTopicMastery(topic);
  await topic.save();

  return topic;
}
