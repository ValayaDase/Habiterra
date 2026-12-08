import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IFlashcard {
  _id: Types.ObjectId;
  front: string;
  back: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: Date;
  lastQuality?: number;
  lastReviewedAt?: Date;
}

export interface IQuizAttempt {
  _id: Types.ObjectId;
  quizType: 'immediate' | 'delayed';
  scorePercent: number;
  totalQuestions: number;
  correctCount: number;
  takenAt: Date;
}

export interface ILearningTopic extends Document {
  userId: Types.ObjectId;
  subject: string;
  topic: string;
  notes: string;
  masteryScore: number;
  flashcards: IFlashcard[];
  quizAttempts: IQuizAttempt[];
  lastStudiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const flashcardSchema = new Schema<IFlashcard>({
  front: { type: String, required: true, trim: true, maxlength: 300 },
  back: { type: String, required: true, trim: true, maxlength: 1000 },
  repetitions: { type: Number, default: 0, min: 0 },
  intervalDays: { type: Number, default: 0, min: 0 },
  easeFactor: { type: Number, default: 2.5, min: 1.3 },
  nextReviewAt: { type: Date, default: Date.now },
  lastQuality: { type: Number, min: 0, max: 5 },
  lastReviewedAt: { type: Date },
});

const quizAttemptSchema = new Schema<IQuizAttempt>({
  quizType: { type: String, enum: ['immediate', 'delayed'], required: true },
  scorePercent: { type: Number, required: true, min: 0, max: 100 },
  totalQuestions: { type: Number, required: true, min: 1 },
  correctCount: { type: Number, required: true, min: 0 },
  takenAt: { type: Date, default: Date.now },
});

const learningTopicSchema = new Schema<ILearningTopic>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 80 },
    topic: { type: String, required: true, trim: true, maxlength: 140 },
    notes: { type: String, default: '', trim: true, maxlength: 2000 },
    masteryScore: { type: Number, default: 25, min: 0, max: 100 },
    flashcards: { type: [flashcardSchema], default: [] },
    quizAttempts: { type: [quizAttemptSchema], default: [] },
    lastStudiedAt: { type: Date },
  },
  { timestamps: true }
);

learningTopicSchema.index({ userId: 1, subject: 1, topic: 1 }, { unique: true });

export const LearningTopic = mongoose.model<ILearningTopic>(
  'LearningTopic',
  learningTopicSchema
);
