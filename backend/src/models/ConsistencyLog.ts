import mongoose, { Document, Schema, Types } from 'mongoose';
import { IslandHealth } from './World';

export interface IConsistencyLog extends Document {
  userId: Types.ObjectId;
  dateKey: string;
  tasksCompleted: number;
  tasksMissed: number;
  focusMinutes: number;
  recoveryCompleted: number;
  consistencyScore: number;
  energy: number;
  islandHealth: IslandHealth;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const consistencyLogSchema = new Schema<IConsistencyLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dateKey: { type: String, required: true },
    tasksCompleted: { type: Number, default: 0 },
    tasksMissed: { type: Number, default: 0 },
    focusMinutes: { type: Number, default: 0 },
    recoveryCompleted: { type: Number, default: 0 },
    consistencyScore: { type: Number, default: 70 },
    energy: { type: Number, default: 75 },
    islandHealth: {
      type: String,
      enum: ['flourishing', 'steady', 'slowed', 'recovering'],
      default: 'steady',
    },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

consistencyLogSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

export const ConsistencyLog = mongoose.model<IConsistencyLog>(
  'ConsistencyLog',
  consistencyLogSchema
);
