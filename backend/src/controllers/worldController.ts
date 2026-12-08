import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import {
  expandWorldIsland,
  getFullWorldState,
  removeWorldObjectToInventory,
  saveWorldLayout,
} from '../services/worldService';

export async function getWorld(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const data = await getFullWorldState(req.userId!);
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function updateWorldLayout(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const data = await saveWorldLayout({
      userId: req.userId!,
      worldName: req.body.worldName,
      objects: req.body.objects,
    });
    res.json({ success: true, message: 'World layout saved!', ...data });
  } catch (err) {
    next(err);
  }
}

export async function removeWorldObject(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await removeWorldObjectToInventory({
      userId: req.userId!,
      objectId: String(req.params.objectId),
    });
    const data = await getFullWorldState(req.userId!);
    res.json({
      success: true,
      message: 'Object returned safely to your inventory.',
      ...data,
    });
  } catch (err) {
    next(err);
  }
}

export async function expandWorld(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const data = await expandWorldIsland(req.userId!);
    res.json({
      success: true,
      message: 'Your island horizons expanded!',
      ...data,
    });
  } catch (err) {
    next(err);
  }
}
