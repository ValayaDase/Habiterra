import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAchievement extends Document {
  userId: Types.ObjectId;
  key: string;
  title: string;
  description: string;
  badgeColor: 'pink' | 'sage' | 'brown' | 'forest';
  coinsAwarded: number;
  unlockedAt: Date;
}

const achievementSchema = new Schema<IAchievement>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    key: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    badgeColor: {
      type: String,
      enum: ['pink', 'sage', 'brown', 'forest'],
      default: 'pink',
    },
    coinsAwarded: { type: Number, default: 0 },
    unlockedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

achievementSchema.index({ userId: 1, key: 1 }, { unique: true });

export const Achievement = mongoose.model<IAchievement>('Achievement', achievementSchema);
