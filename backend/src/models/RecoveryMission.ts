import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IRecoveryMission extends Document {
  userId: Types.ObjectId;
  title: string;
  description: string;
  missionType: 'focus' | 'task' | 'study' | 'personal';
  targetMinutes: number;
  targetCount: number;
  rewardCoins: number;
  energyRestore: number;
  status: 'active' | 'completed';
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const recoveryMissionSchema = new Schema<IRecoveryMission>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    missionType: {
      type: String,
      enum: ['focus', 'task', 'study', 'personal'],
      required: true,
    },
    targetMinutes: { type: Number, default: 10 },
    targetCount: { type: Number, default: 1 },
    rewardCoins: { type: Number, default: 15 },
    energyRestore: { type: Number, default: 15 },
    status: {
      type: String,
      enum: ['active', 'completed'],
      default: 'active',
      index: true,
    },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

export const RecoveryMission = mongoose.model<IRecoveryMission>(
  'RecoveryMission',
  recoveryMissionSchema
);
