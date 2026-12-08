import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { InventoryItem } from '../models/InventoryItem';
import { MarketplaceItem } from '../models/MarketplaceItem';
import { WalletTransaction } from '../models/WalletTransaction';
import { World } from '../models/World';
import { debitCoins, ensureWallet, unlockAchievement } from '../services/rewardService';
import { placeInventoryItemInWorld } from '../services/worldService';
import { AppError, getDayKey } from '../utils/appHelpers';

export async function getWallet(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const wallet = await ensureWallet(userId);
    const recentTransactions = await WalletTransaction.find({ userId })
      .sort({ createdAt: -1 })
      .limit(10);

    const todayKey = getDayKey();
    const earnedToday =
      wallet.dailyEarnedDate === todayKey ? wallet.dailyEarnedAmount : 0;

    res.json({
      success: true,
      wallet: {
        balance: wallet.balance,
        totalEarned: wallet.totalEarned,
        totalSpent: wallet.totalSpent,
        earnedToday,
      },
      recentTransactions,
    });
  } catch (err) {
    next(err);
  }
}

export async function getWalletTransactions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const transactions = await WalletTransaction.find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({ success: true, transactions });
  } catch (err) {
    next(err);
  }
}

export async function listMarketplace(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { category, search, maxPrice, sort } = req.query;
    const filter: Record<string, unknown> = { isMilestoneExclusive: { $ne: true } };
    if (category && category !== 'All') filter.category = category;
    if (maxPrice && Number(maxPrice) > 0) filter.price = { $lte: Number(maxPrice) };
    if (typeof search === 'string' && search.trim()) {
      filter.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } },
      ];
    }

    let sortObj: Record<string, 1 | -1> = { sortOrder: 1, price: 1 };
    if (sort === 'price-asc') sortObj = { price: 1 };
    if (sort === 'price-desc') sortObj = { price: -1 };

    const [items, wallet, inventory] = await Promise.all([
      MarketplaceItem.find(filter).sort(sortObj),
      ensureWallet(req.userId!),
      InventoryItem.find({ userId: req.userId! }),
    ]);

    const ownedMap = new Map(inventory.map((i) => [i.itemSlug, i.quantityOwned]));

    res.json({
      success: true,
      items: items.map((item) => ({
        ...item.toObject(),
        ownedCount: ownedMap.get(item.slug) || 0,
      })),
      balance: wallet.balance,
    });
  } catch (err) {
    next(err);
  }
}

export async function purchaseMarketplaceItem(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.userId!;
    const { itemSlug, quantity, idempotencyKey } = req.body;

    const item = await MarketplaceItem.findOne({ slug: itemSlug });
    if (!item) {
      throw new AppError('Marketplace item not found', 404, 'ITEM_NOT_FOUND');
    }
    if (item.isMilestoneExclusive) {
      throw new AppError(
        'This exclusive landmark can only be unlocked permanently via consistency streak milestones.',
        403,
        'MILESTONE_EXCLUSIVE'
      );
    }

    const world = await World.findOne({ userId });
    if (item.minCityLevel > 1 && (world?.expansionLevel || 1) < item.minCityLevel) {
      throw new AppError(
        `Requires City Expansion Level ${item.minCityLevel} to unlock.`,
        403,
        'ITEM_LOCKED'
      );
    }
    if (item.minConsistencyScore > 0 && (world?.consistencyScore || 0) < item.minConsistencyScore) {
      throw new AppError(
        `Requires a consistency score of ${item.minConsistencyScore}% to unlock.`,
        403,
        'ITEM_LOCKED'
      );
    }

    const totalCost = item.price * quantity;
    const debitResult = await debitCoins({
      userId,
      amount: totalCost,
      category: 'Marketplace',
      description: `Purchased ${quantity}× ${item.name}`,
      referenceType: 'MarketplaceItem',
      referenceId: item._id.toString(),
      idempotencyKey,
    });

    let inventoryItem = await InventoryItem.findOne({ userId, itemSlug: item.slug });
    if (!debitResult.alreadyProcessed) {
      inventoryItem = await InventoryItem.findOneAndUpdate(
        { userId, itemSlug: item.slug },
        {
          $setOnInsert: {
            userId,
            itemId: item._id,
            itemSlug: item.slug,
            quantityPlaced: 0,
          },
          $inc: { quantityOwned: quantity },
          $set: { lastAcquiredAt: new Date() },
        },
        { upsert: true, returnDocument: 'after' }
      );

      await unlockAchievement({
        userId,
        key: 'first_purchase',
        title: 'Island Patron',
        description: 'Made your first purchase from the HABITERRA Marketplace.',
        badgeColor: 'pink',
        coinsAwarded: 15,
      });
    }

    res.status(201).json({
      success: true,
      alreadyProcessed: debitResult.alreadyProcessed,
      item,
      quantity,
      totalCost,
      wallet: debitResult.wallet,
      inventoryItem,
      message: `Purchased ${quantity}× ${item.name}! Ready to place in your world.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function listInventory(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const items = await InventoryItem.find({ userId, quantityOwned: { $gt: 0 } })
      .populate('itemId')
      .sort({ lastAcquiredAt: -1 });

    const formatted = items
      .filter((inv) => Boolean(inv.itemId))
      .map((inv) => {
        const unplaced = Math.max(0, inv.quantityOwned - inv.quantityPlaced);
        return {
          _id: inv._id,
          itemSlug: inv.itemSlug,
          quantityOwned: inv.quantityOwned,
          quantityPlaced: inv.quantityPlaced,
          quantityAvailable: unplaced,
          lastAcquiredAt: inv.lastAcquiredAt,
          item: inv.itemId,
        };
      });

    res.json({ success: true, items: formatted });
  } catch (err) {
    next(err);
  }
}

export async function placeFromInventory(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { x, y, rotation } = req.body;
    const result = await placeInventoryItemInWorld({
      userId: req.userId!,
      inventoryId: String(req.params.id),
      x,
      y,
      rotation,
    });

    res.status(201).json({
      success: true,
      world: result.world,
      object: result.object,
      message: 'Placed object onto your island!',
    });
  } catch (err) {
    next(err);
  }
}
