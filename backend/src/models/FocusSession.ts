import mongoose, { Document, Schema, Types } from 'mongoose';
import { TaskCategory } from './Task';

export type FocusSessionStatus = 'active' | 'paused' | 'completed' | 'interrupted' | 'cancelled';

export interface IFocusSession extends Document {
  userId: Types.ObjectId;
  taskId?: Types.ObjectId;
  title: string;
  category: TaskCategory;
  plannedMinutes: number;
  selectedDuration: number;
  startedAt: Date;
  lastResumedAt: Date;
  pausedAt?: Date;
  accumulatedActiveSeconds: number;
  interruptionsCount: number;
  completedAt?: Date;
  actualMinutes: number;
  actualDuration: number;
  status: FocusSessionStatus;
  interruptionReason?: string;
  rewardType?: 'daily_consistency' | 'none';
  rewardClaimed: boolean;
  coinsAwarded: number;
  createdAt: Date;
  updatedAt: Date;
}

const focusSessionSchema = new Schema<IFocusSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: {
      type: String,
      enum: ['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'],
      default: 'Academics',
    },
    plannedMinutes: { type: Number, required: true, min: 1, max: 180 },
    selectedDuration: { type: Number, default: 25, min: 1, max: 180 },
    startedAt: { type: Date, required: true, default: Date.now },
    lastResumedAt: { type: Date, required: true, default: Date.now },
    pausedAt: { type: Date },
    accumulatedActiveSeconds: { type: Number, default: 0, min: 0 },
    interruptionsCount: { type: Number, default: 0, min: 0 },
    completedAt: { type: Date },
    actualMinutes: { type: Number, default: 0, min: 0 },
    actualDuration: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['active', 'paused', 'completed', 'interrupted', 'cancelled'],
      default: 'active',
      index: true,
    },
    interruptionReason: { type: String, trim: true, maxlength: 240 },
    rewardType: {
      type: String,
      enum: ['daily_consistency', 'none'],
      default: 'none',
    },
    rewardClaimed: { type: Boolean, default: false },
    coinsAwarded: { type: Number, default: 0 },
  },
  { timestamps: true }
);

focusSessionSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const FocusSession = mongoose.model<IFocusSession>('FocusSession', focusSessionSchema);
