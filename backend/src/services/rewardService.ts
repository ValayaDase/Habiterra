import { Types } from 'mongoose';
import { Achievement } from '../models/Achievement';
import { Wallet, IWallet } from '../models/Wallet';
import { WalletTransaction, IWalletTransaction, TransactionType } from '../models/WalletTransaction';
import { AppError, getDayKey } from '../utils/appHelpers';

export const REWARD_CONFIG = {
  DAILY_COIN_CAP: 500,
  FOCUS_15_MIN: 10,
  FOCUS_25_MIN: 18,
  FOCUS_30_DSA: 25,
  FOCUS_50_MIN: 40,
  TASK_DEFAULT: 25,
  TASK_ASSIGNMENT: 30,
  PROJECT_MILESTONE: 50,
  DAILY_GOALS_BONUS: 40,
  SEVEN_DAY_STREAK_BONUS: 100,
  RECOVERY_MISSION_DEFAULT: 20,
} as const;

export async function ensureWallet(userId: string | Types.ObjectId): Promise<IWallet> {
  const existing = await Wallet.findOne({ userId });
  if (existing) {
    return existing;
  }
  return Wallet.create({
    userId,
    balance: 150, // Welcome starter pouch to lay roads or build your first house after your first task
    totalEarned: 150,
    totalSpent: 0,
    dailyEarnedDate: getDayKey(),
    dailyEarnedAmount: 0,
  });
}

export async function creditCoins(params: {
  userId: string | Types.ObjectId;
  amount: number;
  category: string;
  description: string;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
  type?: Exclude<TransactionType, 'spend'>;
  bypassDailyCap?: boolean;
}): Promise<{ wallet: IWallet; transaction: IWalletTransaction | null; awarded: number; capped: boolean }> {
  const {
    userId,
    amount,
    category,
    description,
    referenceType,
    referenceId,
    idempotencyKey,
    type = 'earn',
    bypassDailyCap = false,
  } = params;

  if (amount <= 0) {
    throw new AppError('Reward amount must be positive', 400, 'INVALID_AMOUNT');
  }

  if (idempotencyKey) {
    const existingTx = await WalletTransaction.findOne({ idempotencyKey });
    if (existingTx) {
      const wallet = await ensureWallet(userId);
      return { wallet, transaction: existingTx, awarded: 0, capped: false };
    }
  }

  let wallet = await ensureWallet(userId);
  const todayKey = getDayKey();

  if (wallet.dailyEarnedDate !== todayKey) {
    wallet = (await Wallet.findOneAndUpdate(
      { userId },
      { $set: { dailyEarnedDate: todayKey, dailyEarnedAmount: 0 } },
      { returnDocument: 'after' }
    ))!;
  }

  let actualAmount = Math.round(amount);
  let capped = false;
  if (!bypassDailyCap) {
    const remainingCap = Math.max(0, REWARD_CONFIG.DAILY_COIN_CAP - wallet.dailyEarnedAmount);
    if (remainingCap === 0) {
      return { wallet, transaction: null, awarded: 0, capped: true };
    }
    if (actualAmount > remainingCap) {
      actualAmount = remainingCap;
      capped = true;
    }
  }

  const incUpdate: Record<string, number> = {
    balance: actualAmount,
    totalEarned: actualAmount,
  };
  if (!bypassDailyCap) {
    incUpdate.dailyEarnedAmount = actualAmount;
  }

  const updatedWallet = await Wallet.findOneAndUpdate(
    { userId },
    { $inc: incUpdate },
    { returnDocument: 'after' }
  );

  if (!updatedWallet) {
    throw new AppError('Wallet not found', 404, 'WALLET_NOT_FOUND');
  }

  const tx = await WalletTransaction.create({
    userId,
    type,
    amount: actualAmount,
    balanceAfter: updatedWallet.balance,
    category,
    description,
    referenceType,
    referenceId,
    idempotencyKey,
  });

  return { wallet: updatedWallet, transaction: tx, awarded: actualAmount, capped };
}

export async function debitCoins(params: {
  userId: string | Types.ObjectId;
  amount: number;
  category: string;
  description: string;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
}): Promise<{ wallet: IWallet; transaction: IWalletTransaction; alreadyProcessed: boolean }> {
  const { userId, amount, category, description, referenceType, referenceId, idempotencyKey } =
    params;

  if (amount <= 0) {
    throw new AppError('Purchase amount must be positive', 400, 'INVALID_AMOUNT');
  }

  if (idempotencyKey) {
    const existingTx = await WalletTransaction.findOne({ idempotencyKey });
    if (existingTx) {
      const wallet = await ensureWallet(userId);
      return { wallet, transaction: existingTx, alreadyProcessed: true };
    }
  }

  await ensureWallet(userId);

  const updatedWallet = await Wallet.findOneAndUpdate(
    { userId, balance: { $gte: amount } },
    { $inc: { balance: -amount, totalSpent: amount } },
    { returnDocument: 'after' }
  );

  if (!updatedWallet) {
    throw new AppError(
      'Insufficient HABITERRA Coins for this purchase. Complete tasks or focus sessions to earn more!',
      400,
      'INSUFFICIENT_BALANCE'
    );
  }

  const tx = await WalletTransaction.create({
    userId,
    type: 'spend',
    amount,
    balanceAfter: updatedWallet.balance,
    category,
    description,
    referenceType,
    referenceId,
    idempotencyKey,
  });

  return { wallet: updatedWallet, transaction: tx, alreadyProcessed: false };
}

export async function unlockAchievement(params: {
  userId: string | Types.ObjectId;
  key: string;
  title: string;
  description: string;
  badgeColor?: 'pink' | 'sage' | 'brown' | 'forest';
  coinsAwarded?: number;
}) {
  const existing = await Achievement.findOne({ userId: params.userId, key: params.key });
  if (existing) {
    return { achievement: existing, newlyUnlocked: false };
  }

  const achievement = await Achievement.create({
    userId: params.userId,
    key: params.key,
    title: params.title,
    description: params.description,
    badgeColor: params.badgeColor || 'pink',
    coinsAwarded: params.coinsAwarded || 0,
  });

  if (params.coinsAwarded && params.coinsAwarded > 0) {
    await creditCoins({
      userId: params.userId,
      amount: params.coinsAwarded,
      category: 'Achievement',
      description: `Achievement unlocked: ${params.title}`,
      referenceType: 'Achievement',
      referenceId: achievement._id.toString(),
      idempotencyKey: `achievement:${params.userId.toString()}:${params.key}`,
      type: 'bonus',
      bypassDailyCap: true,
    });
  }

  return { achievement, newlyUnlocked: true };
}

export function calculateTaskReward(category: string, isProjectMilestone: boolean, estimatedMinutes: number): number {
  if (isProjectMilestone) return REWARD_CONFIG.PROJECT_MILESTONE;
  if (category === 'Academics') return REWARD_CONFIG.TASK_ASSIGNMENT;
  if (estimatedMinutes >= 45) return 30;
  return REWARD_CONFIG.TASK_DEFAULT;
}

export function calculateFocusReward(category: string, actualMinutes: number): number {
  if (actualMinutes < 10) return 0;
  if (category === 'DSA' && actualMinutes >= 28) {
    return REWARD_CONFIG.FOCUS_30_DSA;
  }
  if (actualMinutes >= 48) return REWARD_CONFIG.FOCUS_50_MIN;
  if (actualMinutes >= 24) return REWARD_CONFIG.FOCUS_25_MIN;
  if (actualMinutes >= 14) return REWARD_CONFIG.FOCUS_15_MIN;
  return 6;
}
