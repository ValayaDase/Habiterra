import mongoose, { Document, Schema, Types } from 'mongoose';

export type TransactionType = 'earn' | 'spend' | 'bonus' | 'refund';
export type RewardType = 'normal_task' | 'daily_consistency' | 'other';

export interface IWalletTransaction extends Document {
  userId: Types.ObjectId;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  category: string;
  description: string;
  referenceType?: string;
  referenceId?: string;
  taskId?: Types.ObjectId;
  focusSessionId?: Types.ObjectId;
  rewardType?: RewardType;
  rewardDate?: string;
  idempotencyKey?: string;
  createdAt: Date;
}

const walletTransactionSchema = new Schema<IWalletTransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['earn', 'spend', 'bonus', 'refund'],
      required: true,
    },
    amount: { type: Number, required: true, min: 1 },
    balanceAfter: { type: Number, required: true, min: 0 },
    category: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    referenceType: { type: String },
    referenceId: { type: String },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', index: true },
    focusSessionId: { type: Schema.Types.ObjectId, ref: 'FocusSession', index: true },
    rewardType: {
      type: String,
      enum: ['normal_task', 'daily_consistency', 'other'],
    },
    rewardDate: { type: String, index: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

walletTransactionSchema.index({ userId: 1, createdAt: -1 });

export const WalletTransaction = mongoose.model<IWalletTransaction>(
  'WalletTransaction',
  walletTransactionSchema
);
