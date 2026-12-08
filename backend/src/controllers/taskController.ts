import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Task } from '../models/Task';
import { recordPositiveActivity } from '../services/consistencyService';
import {
  calculateTaskReward,
  creditCoins,
  unlockAchievement,
} from '../services/rewardService';
import { AppError, endOfDay, startOfDay } from '../utils/appHelpers';

export async function listTasks(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const { view, category, priority, status, search, sort } = req.query;

    const filter: Record<string, unknown> = { userId };

    if (category && category !== 'All') filter.category = category;
    if (priority && priority !== 'All') filter.priority = priority;
    if (status && status !== 'All') filter.status = status;

    if (view === 'today') {
      filter.dueDate = { $gte: startOfDay(), $lte: endOfDay() };
    } else if (view === 'upcoming') {
      filter.dueDate = { $gt: endOfDay() };
      filter.status = 'pending';
    } else if (view === 'completed') {
      filter.status = 'completed';
    }

    if (typeof search === 'string' && search.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } },
      ];
    }

    let sortObj: Record<string, 1 | -1> = { dueDate: 1, createdAt: -1 };
    if (sort === 'priority') sortObj = { priority: 1, dueDate: 1 };
    if (sort === 'newest') sortObj = { createdAt: -1 };
    if (sort === 'duration') sortObj = { estimatedMinutes: -1 };

    const tasks = await Task.find(filter).sort(sortObj);
    res.json({ success: true, tasks });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : new Date();

    const task = await Task.create({
      userId,
      title: req.body.title,
      description: req.body.description || '',
      category: req.body.category,
      priority: req.body.priority,
      dueDate,
      estimatedMinutes: req.body.estimatedMinutes,
      isRecurring: Boolean(req.body.isRecurring),
      recurrencePattern: req.body.isRecurring
        ? req.body.recurrencePattern === 'none'
          ? 'daily'
          : req.body.recurrencePattern
        : 'none',
      isProjectMilestone: Boolean(req.body.isProjectMilestone),
    });

    res.status(201).json({ success: true, task });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const task = await Task.findOne({ _id: req.params.id, userId });
    if (!task) throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');

    const allowed = [
      'title',
      'description',
      'category',
      'priority',
      'dueDate',
      'estimatedMinutes',
      'isRecurring',
      'recurrencePattern',
      'isProjectMilestone',
    ] as const;

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        (task as unknown as Record<string, unknown>)[key] =
          key === 'dueDate' ? new Date(req.body[key]) : req.body[key];
      }
    }

    await task.save();
    res.json({ success: true, task });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const deleted = await Task.findOneAndDelete({ _id: req.params.id, userId: req.userId! });
    if (!deleted) throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    res.json({ success: true, message: 'Task removed.' });
  } catch (err) {
    next(err);
  }
}

export async function completeTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    // Atomic claim check to prevent duplicate rewards on concurrent requests
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId, status: { $ne: 'completed' } },
      {
        $set: {
          status: 'completed',
          completedAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    );

    if (!task) {
      const existing = await Task.findOne({ _id: req.params.id, userId });
      if (!existing) throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
      return res.json({
        success: true,
        alreadyCompleted: true,
        coinsAwarded: 0,
        task: existing,
      });
    }

    let coinsAwarded = 0;
    let walletBalance = 0;

    if (!task.rewardClaimed) {
      const reward = calculateTaskReward(
        task.category,
        task.isProjectMilestone,
        task.estimatedMinutes
      );
      const rewardRes = await creditCoins({
        userId,
        amount: reward,
        category: task.isProjectMilestone ? 'Project Milestone' : 'Task Completion',
        description: `Completed task: ${task.title}`,
        referenceType: 'Task',
        referenceId: task._id.toString(),
        idempotencyKey: `task_complete:${task._id.toString()}`,
      });
      coinsAwarded = rewardRes.awarded;
      walletBalance = rewardRes.wallet.balance;

      task.rewardClaimed = true;
      task.coinsAwarded = coinsAwarded;
      await task.save();
    }

    // Spawn next recurring occurrence if applicable
    if (task.isRecurring && task.recurrencePattern !== 'none') {
      const nextDue = new Date(task.dueDate);
      if (task.recurrencePattern === 'weekly') {
        nextDue.setDate(nextDue.getDate() + 7);
      } else if (task.recurrencePattern === 'weekdays') {
        nextDue.setDate(nextDue.getDate() + (nextDue.getDay() === 5 ? 3 : 1));
      } else {
        nextDue.setDate(nextDue.getDate() + 1);
      }
      await Task.create({
        userId,
        title: task.title,
        description: task.description,
        category: task.category,
        priority: task.priority,
        dueDate: nextDue,
        estimatedMinutes: task.estimatedMinutes,
        isRecurring: true,
        recurrencePattern: task.recurrencePattern,
        isProjectMilestone: false,
      });
    }

    const world = await recordPositiveActivity({ userId, type: 'task' });
    await unlockAchievement({
      userId,
      key: 'first_task_seed',
      title: 'First Seed Planted',
      description: 'Completed your first productivity task in HABITERRA.',
      badgeColor: 'pink',
      coinsAwarded: 15,
    });

    res.json({
      success: true,
      alreadyCompleted: false,
      task,
      coinsAwarded,
      walletBalance,
      world,
    });
  } catch (err) {
    next(err);
  }
}
