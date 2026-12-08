import { Types } from 'mongoose';
import { Achievement } from '../models/Achievement';
import { Wallet, IWallet } from '../models/Wallet';
import {
  IWalletTransaction,
  RewardType,
  TransactionType,
  WalletTransaction,
} from '../models/WalletTransaction';
import { AppError, getDayKey } from '../utils/appHelpers';

export const REWARD_CONFIG = {
  DAILY_COIN_CAP: 500,
  NORMAL_TASK_COINS: 2,
  DAILY_CONSISTENCY_COINS: 10,
  FOCUS_STANDALONE_COINS: 0,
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
  taskId?: string | Types.ObjectId;
  focusSessionId?: string | Types.ObjectId;
  rewardType?: RewardType;
  rewardDate?: string;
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
    taskId,
    focusSessionId,
    rewardType = 'other',
    rewardDate,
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

  // Reserve idempotencyKey in WalletTransaction FIRST before crediting wallet so concurrent
  // simultaneous requests cannot both pass and double-credit the wallet.
  let tx: IWalletTransaction;
  try {
    tx = await WalletTransaction.create({
      userId,
      type,
      amount: actualAmount,
      balanceAfter: wallet.balance + actualAmount,
      category,
      description,
      referenceType,
      referenceId,
      taskId: taskId ? new Types.ObjectId(taskId) : undefined,
      focusSessionId: focusSessionId ? new Types.ObjectId(focusSessionId) : undefined,
      rewardType,
      rewardDate,
      idempotencyKey,
    });
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000 && idempotencyKey) {
      const existingTx = await WalletTransaction.findOne({ idempotencyKey });
      const latestWallet = await ensureWallet(userId);
      return { wallet: latestWallet, transaction: existingTx, awarded: 0, capped: false };
    }
    throw err;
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

  if (tx.balanceAfter !== updatedWallet.balance) {
    tx.balanceAfter = updatedWallet.balance;
    await tx.save();
  }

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

export async function awardNormalTaskReward(params: {
  userId: string | Types.ObjectId;
  taskId: string | Types.ObjectId;
  taskTitle: string;
}) {
  const { userId, taskId, taskTitle } = params;
  return creditCoins({
    userId,
    amount: REWARD_CONFIG.NORMAL_TASK_COINS,
    category: 'Normal Task',
    description: `Completed normal task: ${taskTitle}`,
    referenceType: 'Task',
    referenceId: taskId.toString(),
    taskId,
    rewardType: 'normal_task',
    rewardDate: getDayKey(),
    idempotencyKey: `normal_task:${taskId.toString()}`,
  });
}

export async function awardDailyConsistencyReward(params: {
  userId: string | Types.ObjectId;
  taskId: string | Types.ObjectId;
  taskTitle: string;
  focusSessionId?: string | Types.ObjectId;
  dateKey?: string;
}) {
  const { userId, taskId, taskTitle, focusSessionId, dateKey = getDayKey() } = params;
  return creditCoins({
    userId,
    amount: REWARD_CONFIG.DAILY_CONSISTENCY_COINS,
    category: 'Daily Consistency',
    description: `Completed daily consistency task (${dateKey}): ${taskTitle}`,
    referenceType: 'DailyConsistency',
    referenceId: `${taskId.toString()}:${dateKey}`,
    taskId,
    focusSessionId,
    rewardType: 'daily_consistency',
    rewardDate: dateKey,
    idempotencyKey: `daily_consistency:${userId.toString()}:${dateKey}`,
  });
}

export function calculateTaskReward(taskType: 'normal' | 'consistency' = 'normal'): number {
  return taskType === 'consistency'
    ? REWARD_CONFIG.DAILY_CONSISTENCY_COINS
    : REWARD_CONFIG.NORMAL_TASK_COINS;
}

export function calculateFocusReward(): number {
  return REWARD_CONFIG.FOCUS_STANDALONE_COINS;
}
