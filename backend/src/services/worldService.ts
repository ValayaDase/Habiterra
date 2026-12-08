import { Types } from 'mongoose';
import { InventoryItem } from '../models/InventoryItem';
import { MarketplaceItem } from '../models/MarketplaceItem';
import { World, IWorld } from '../models/World';
import { WorldObject, IWorldObject } from '../models/WorldObject';
import { AppError, getDayKey } from '../utils/appHelpers';
import { evaluateCitySimulation } from './cityEngineService';
import { debitCoins, unlockAchievement } from './rewardService';

function buildBlockedShoreline(width: number, height: number) {
  return [
    { x: 0, y: 0, terrain: 'water' as const },
    { x: 1, y: 0, terrain: 'water' as const },
    { x: 0, y: 1, terrain: 'water' as const },
    { x: width - 1, y: height - 1, terrain: 'pond' as const },
    { x: width - 2, y: height - 1, terrain: 'pond' as const },
    { x: width - 1, y: height - 2, terrain: 'pond' as const },
    { x: width - 2, y: height - 2, terrain: 'pond' as const },
    { x: width - 1, y: 0, terrain: 'cliff' as const },
    { x: 0, y: height - 1, terrain: 'cliff' as const },
  ];
}

export async function initializeStarterWorld(
  userId: string | Types.ObjectId,
  options?: { theme?: string; name?: string }
): Promise<IWorld> {
  const existing = await World.findOne({ userId });
  if (existing) {
    let migrated = false;
    if (existing.gridWidth < 24 || !existing.unlockedBounds || existing.unlockedBounds.maxX === undefined) {
      // Migrate older 8x8 or 16x12 worlds cleanly to the 24x18 city map
      const oldObjects = await WorldObject.find({ worldId: existing._id }).populate('itemId');
      const hasLegacyBrokenRefs = oldObjects.some((o) => !o.itemId);
      existing.gridWidth = 24;
      existing.gridHeight = 18;
      existing.expansionLevel = Math.max(1, existing.expansionLevel || 1);
      existing.unlockedBounds = { minX: 2, minY: 2, maxX: 21, maxY: 15 };
      existing.cityCenter = { x: 11, y: 8, width: 2, height: 2 };
      existing.blockedTiles = buildBlockedShoreline(24, 18);
      migrated = true;

      if (hasLegacyBrokenRefs) {
        await WorldObject.deleteMany({ worldId: existing._id });
        const validIds = await MarketplaceItem.distinct('_id');
        await InventoryItem.deleteMany({ userId, itemId: { $nin: validIds } });
        await InventoryItem.updateMany({ userId }, { $set: { quantityPlaced: 0 } });
      }
    }
    if (options?.theme) {
      existing.theme = options.theme;
      migrated = true;
    }
    if (options?.name) {
      existing.name = options.name;
      migrated = true;
    }
    if (migrated) {
      await existing.save();
    }

    const objCount = await WorldObject.countDocuments({ worldId: existing._id });
    if (objCount === 0) {
      await seedStarterObjectsForWorld(userId, existing);
    }
    return existing;
  }

  // Full 24x18 terrain map; initial unlocked buildable area is 20x14 (2..21, 2..15)
  // Expanding adds 1 row up & down and 1 column left & right per level!
  const gridWidth = 24;
  const gridHeight = 18;

  const world = await World.create({
    userId,
    name: options?.name || 'Willowvale Town',
    theme: options?.theme || 'cozy-pixel-city',
    gridWidth,
    gridHeight,
    expansionLevel: 1,
    unlockedBounds: { minX: 2, minY: 2, maxX: 21, maxY: 15 },
    cityCenter: { x: 11, y: 8, width: 2, height: 2 },
    islandHealth: 'steady',
    energy: 78,
    consistencyScore: 72,
    streakDays: 1,
    lastActiveDate: getDayKey(),
    missedDaysCount: 0,
    recoveryModeActive: false,
    blockedTiles: buildBlockedShoreline(gridWidth, gridHeight),
  });

  await seedStarterObjectsForWorld(userId, world);
  return world;
}

async function seedStarterObjectsForWorld(userId: string | Types.ObjectId, world: IWorld) {
  // Starter world: ONLY one house, one tree, and minimal road access from Town Hall
  const starterPlacements = [
    { slug: 'city-road', x: 10, y: 8 },
    { slug: 'city-road', x: 10, y: 9 },
    { slug: 'small-house', x: 8, y: 8 },
    { slug: 'small-tree', x: 14, y: 7 },
  ];

  const uniqueSlugs = Array.from(new Set(starterPlacements.map((p) => p.slug)));
  const items = await MarketplaceItem.find({ slug: { $in: uniqueSlugs } });
  const itemMap = new Map(items.map((item) => [item.slug, item]));

  const counts = new Map<string, number>();
  for (const p of starterPlacements) {
    const item = itemMap.get(p.slug);
    if (!item) continue;
    counts.set(p.slug, (counts.get(p.slug) || 0) + 1);
    await WorldObject.create({
      userId,
      worldId: world._id,
      itemId: item._id,
      itemSlug: item.slug,
      x: p.x,
      y: p.y,
      width: item.width,
      height: item.height,
      rotation: 0,
      isStarter: true,
    });
  }

  for (const [slug, qty] of counts.entries()) {
    const item = itemMap.get(slug);
    if (!item) continue;
    await InventoryItem.findOneAndUpdate(
      { userId, itemSlug: slug },
      {
        $setOnInsert: {
          userId,
          itemId: item._id,
          itemSlug: slug,
          quantityOwned: qty,
          quantityPlaced: qty,
          lastAcquiredAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
  }

  await evaluateCitySimulation(world);
}

export function checkTileAvailability(params: {
  world: IWorld;
  objects: Array<{ _id?: Types.ObjectId; x: number; y: number; width: number; height: number }>;
  x: number;
  y: number;
  width: number;
  height: number;
  ignoreObjectId?: string;
  allowWaterTerrain?: boolean;
}): void {
  const { world, objects, x, y, width, height, ignoreObjectId, allowWaterTerrain = false } = params;

  const bounds = world.unlockedBounds || {
    minX: 0,
    minY: 0,
    maxX: world.gridWidth - 1,
    maxY: world.gridHeight - 1,
  };

  if (
    x < bounds.minX ||
    y < bounds.minY ||
    x + width - 1 > bounds.maxX ||
    y + height - 1 > bounds.maxY
  ) {
    throw new AppError(
      'This spot is outside your currently unlocked city area. Expand your territory to build here!',
      400,
      'OUTSIDE_UNLOCKED_AREA'
    );
  }

  if (x < 0 || y < 0 || x + width > world.gridWidth || y + height > world.gridHeight) {
    throw new AppError('Placement is outside the available city boundary.', 400, 'OUT_OF_BOUNDS');
  }

  for (let dx = 0; dx < width; dx++) {
    for (let dy = 0; dy < height; dy++) {
      const tx = x + dx;
      const ty = y + dy;

      const cc = world.cityCenter;
      if (tx >= cc.x && tx < cc.x + cc.width && ty >= cc.y && ty < cc.y + cc.height) {
        throw new AppError(
          'Cannot place objects directly on top of the City Center Plaza.',
          400,
          'CITY_CENTER_OCCUPIED'
        );
      }

      const blocked = world.blockedTiles.find((t) => t.x === tx && t.y === ty);
      if (
        blocked &&
        !(allowWaterTerrain && (blocked.terrain === 'water' || blocked.terrain === 'pond'))
      ) {
        throw new AppError(
          `Coordinate (${tx}, ${ty}) is ${blocked.terrain} terrain and cannot hold structures.`,
          400,
          'BLOCKED_TERRAIN'
        );
      }

      for (const obj of objects) {
        if (ignoreObjectId && obj._id?.toString() === ignoreObjectId) {
          continue;
        }
        const overlapsX = tx >= obj.x && tx < obj.x + obj.width;
        const overlapsY = ty >= obj.y && ty < obj.y + obj.height;
        if (overlapsX && overlapsY) {
          throw new AppError(
            `Coordinate (${tx}, ${ty}) is already occupied by another object.`,
            400,
            'TILE_OCCUPIED'
          );
        }
      }
    }
  }
}

export async function getFullWorldState(userId: string | Types.ObjectId) {
  const world = await initializeStarterWorld(userId);
  await evaluateCitySimulation(world);
  const objects = await WorldObject.find({ worldId: world._id })
    .populate('itemId')
    .sort({ y: 1, x: 1, placedAt: 1 });
  return { world, objects };
}

export async function placeInventoryItemInWorld(params: {
  userId: string | Types.ObjectId;
  inventoryId: string;
  x: number;
  y: number;
  rotation?: 0 | 90 | 180 | 270;
}): Promise<{ world: IWorld; object: IWorldObject }> {
  const { userId, inventoryId, x, y, rotation = 0 } = params;

  const inventoryItem = await InventoryItem.findOne({ _id: inventoryId, userId });
  if (!inventoryItem) {
    throw new AppError('Inventory item not found', 404, 'INVENTORY_NOT_FOUND');
  }

  if (inventoryItem.quantityPlaced >= inventoryItem.quantityOwned) {
    throw new AppError(
      'All copies of this item are already placed in your city. Purchase another or move an existing one.',
      400,
      'NO_UNPLACED_COPIES'
    );
  }

  const catalogItem = await MarketplaceItem.findById(inventoryItem.itemId);
  if (!catalogItem) {
    throw new AppError('Catalog item missing', 404, 'ITEM_NOT_FOUND');
  }

  const world = await initializeStarterWorld(userId);
  const existingObjects = await WorldObject.find({ worldId: world._id });

  checkTileAvailability({
    world,
    objects: existingObjects,
    x,
    y,
    width: catalogItem.width,
    height: catalogItem.height,
    allowWaterTerrain: catalogItem.slug === 'wooden-bridge',
  });

  const updatedInv = await InventoryItem.findOneAndUpdate(
    {
      _id: inventoryItem._id,
      userId,
      $expr: { $lt: ['$quantityPlaced', '$quantityOwned'] },
    },
    { $inc: { quantityPlaced: 1 } },
    { returnDocument: 'after' }
  );

  if (!updatedInv) {
    throw new AppError('No unplaced item copy available', 400, 'NO_UNPLACED_COPIES');
  }

  const placedObject = await WorldObject.create({
    userId,
    worldId: world._id,
    itemId: catalogItem._id,
    itemSlug: catalogItem.slug,
    x,
    y,
    width: catalogItem.width,
    height: catalogItem.height,
    rotation: catalogItem.rotatable ? rotation : 0,
    isStarter: false,
  });

  await evaluateCitySimulation(world);
  const refreshedObject = await WorldObject.findById(placedObject._id).populate('itemId');

  const totalPlaced = await WorldObject.countDocuments({ worldId: world._id });
  if (totalPlaced >= 8) {
    await unlockAchievement({
      userId,
      key: 'world_architect',
      title: 'Town Planner',
      description: 'Built a connected neighborhood with roads, services, and greenery.',
      badgeColor: 'sage',
      coinsAwarded: 25,
    });
  }

  return { world, object: refreshedObject || placedObject };
}

export async function removeWorldObjectToInventory(params: {
  userId: string | Types.ObjectId;
  objectId: string;
}): Promise<void> {
  const { userId, objectId } = params;
  const worldObject = await WorldObject.findOne({ _id: objectId, userId });
  if (!worldObject) {
    throw new AppError('World object not found', 404, 'OBJECT_NOT_FOUND');
  }

  await WorldObject.deleteOne({ _id: worldObject._id, userId });

  await InventoryItem.findOneAndUpdate(
    { userId, itemSlug: worldObject.itemSlug, quantityPlaced: { $gt: 0 } },
    { $inc: { quantityPlaced: -1 } }
  );

  const world = await World.findOne({ _id: worldObject.worldId });
  if (world) {
    await evaluateCitySimulation(world);
  }
}

export async function saveWorldLayout(params: {
  userId: string | Types.ObjectId;
  worldName?: string;
  objects: Array<{ id: string; x: number; y: number; rotation: 0 | 90 | 180 | 270 }>;
}) {
  const { userId, worldName, objects } = params;
  const world = await initializeStarterWorld(userId);
  const existingObjects = await WorldObject.find({ worldId: world._id });
  const existingMap = new Map(existingObjects.map((o) => [o._id.toString(), o]));

  const virtualGridObjects: Array<{
    _id: Types.ObjectId;
    itemSlug: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }> = [];

  for (const existing of existingObjects) {
    const incoming = objects.find((o) => o.id === existing._id.toString());
    virtualGridObjects.push({
      _id: existing._id,
      itemSlug: existing.itemSlug,
      x: incoming ? incoming.x : existing.x,
      y: incoming ? incoming.y : existing.y,
      width: existing.width,
      height: existing.height,
    });
  }

  for (const candidate of virtualGridObjects) {
    checkTileAvailability({
      world,
      objects: virtualGridObjects,
      x: candidate.x,
      y: candidate.y,
      width: candidate.width,
      height: candidate.height,
      ignoreObjectId: candidate._id.toString(),
      allowWaterTerrain: candidate.itemSlug === 'wooden-bridge',
    });
  }

  if (worldName) {
    world.name = worldName;
    await world.save();
  }

  for (const update of objects) {
    const existing = existingMap.get(update.id);
    if (!existing) {
      throw new AppError(`World object ${update.id} not found`, 404, 'OBJECT_NOT_FOUND');
    }
    existing.x = update.x;
    existing.y = update.y;
    existing.rotation = update.rotation;
    await existing.save();
  }

  await evaluateCitySimulation(world);
  return getFullWorldState(userId);
}

export async function expandWorldIsland(userId: string | Types.ObjectId) {
  const world = await initializeStarterWorld(userId);
  if (world.expansionLevel >= 3) {
    throw new AppError('Your city territory is already at maximum expansion!', 400, 'MAX_EXPANSION');
  }

  const expansionCosts: Record<number, number> = {
    1: 250,
    2: 500,
  };
  const cost = expansionCosts[world.expansionLevel] || 500;

  await debitCoins({
    userId,
    amount: cost,
    category: 'City Expansion',
    description: `Expanded ${world.name} territory (+1 row up & down, +1 column left & right)`,
    referenceType: 'World',
    referenceId: world._id.toString(),
  });

  // Expand unlocked area 1 row up, 1 row down, 1 column left, 1 column right!
  world.expansionLevel += 1;
  const cur = world.unlockedBounds || { minX: 2, minY: 2, maxX: 21, maxY: 15 };
  world.unlockedBounds = {
    minX: Math.max(0, cur.minX - 1),
    minY: Math.max(0, cur.minY - 1),
    maxX: Math.min(world.gridWidth - 1, cur.maxX + 1),
    maxY: Math.min(world.gridHeight - 1, cur.maxY + 1),
  };
  await world.save();

  await evaluateCitySimulation(world);

  await unlockAchievement({
    userId,
    key: `island_expand_${world.expansionLevel}`,
    title: 'New Districts',
    description: `Expanded your city territory to level ${world.expansionLevel}.`,
    badgeColor: 'forest',
    coinsAwarded: 30,
  });

  return getFullWorldState(userId);
}
