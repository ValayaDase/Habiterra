import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Task } from '../models/Task';
import { recordPositiveActivity } from '../services/consistencyService';
import { generateProductivityIntelligence } from '../services/productivityIntelligenceService';
import {
  calculateTaskReward,
  creditCoins,
  unlockAchievement,
} from '../services/rewardService';
import {
  decomposeTaskWithAI,
  proposeSmartSchedule,
  scoreAndPrioritizeTasks,
} from '../services/taskIntelligenceService';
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

    const [tasks, allUserTasks] = await Promise.all([
      Task.find(filter).sort(sortObj),
      Task.find({ userId }),
    ]);

    const insights = scoreAndPrioritizeTasks(allUserTasks, req.user!);
    const enriched = tasks.map((t) => {
      const intel = insights.get(t._id.toString());
      return {
        ...t.toObject(),
        priorityScore: intel?.priorityScore ?? 50,
        suggestedPriority: intel?.suggestedPriority ?? t.priority,
        effectivePriority: intel?.effectivePriority ?? t.priority,
        priorityReason: intel?.priorityReason ?? '',
        blockedByTitle: intel?.blockedByTitle,
      };
    });

    if (sort === 'smart' || sort === 'priority') {
      enriched.sort((a, b) => b.priorityScore - a.priorityScore);
    }

    res.json({ success: true, tasks: enriched });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : new Date();

    if (req.body.dependsOnTaskId) {
      const dep = await Task.findOne({ _id: req.body.dependsOnTaskId, userId });
      if (!dep) throw new AppError('Dependency task not found', 404, 'TASK_NOT_FOUND');
    }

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
      dependsOnTaskId: req.body.dependsOnTaskId || undefined,
      userPriorityOverride: Boolean(req.body.userPriorityOverride),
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
      'userPriorityOverride',
      'actualMinutes',
    ] as const;

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        (task as unknown as Record<string, unknown>)[key] =
          key === 'dueDate' ? new Date(req.body[key]) : req.body[key];
      }
    }

    if (req.body.dependsOnTaskId !== undefined) {
      if (req.body.dependsOnTaskId === task._id.toString()) {
        throw new AppError('A task cannot depend on itself', 400, 'SELF_DEPENDENCY');
      }
      task.dependsOnTaskId = req.body.dependsOnTaskId || undefined;
    }
    if (req.body.scheduledStart !== undefined) {
      task.scheduledStart = req.body.scheduledStart ? new Date(req.body.scheduledStart) : undefined;
    }
    if (req.body.scheduledEnd !== undefined) {
      task.scheduledEnd = req.body.scheduledEnd ? new Date(req.body.scheduledEnd) : undefined;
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
    const actualMinutes = Number(req.body?.actualMinutes) || undefined;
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

    task.actualMinutes = actualMinutes || task.estimatedMinutes;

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
    }
    await task.save();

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

    const qualifiesForStreak =
      task.priority === 'high' ||
      task.priority === 'medium' ||
      task.isProjectMilestone ||
      task.estimatedMinutes >= 20;

    const world = await recordPositiveActivity({
      userId,
      type: 'task',
      qualifiesForStreak,
    });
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

export async function postponeTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const days = Math.max(1, Math.min(14, Number(req.body?.days) || 1));
    const task = await Task.findOne({ _id: req.params.id, userId, status: 'pending' });
    if (!task) throw new AppError('Pending task not found', 404, 'TASK_NOT_FOUND');

    const nextDue = new Date(Math.max(Date.now(), new Date(task.dueDate).getTime()));
    nextDue.setDate(nextDue.getDate() + days);

    task.dueDate = nextDue;
    task.postponedCount = (task.postponedCount || 0) + 1;
    task.scheduledStart = undefined;
    task.scheduledEnd = undefined;
    await task.save();

    res.json({
      success: true,
      task,
      message: `Moved due date by ${days} day(s) without penalty.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function decomposeTask(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const task = await Task.findOne({ _id: req.params.id, userId: req.userId! });
    if (!task) throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');

    const proposal = await decomposeTaskWithAI({
      title: task.title,
      description: task.description,
      category: task.category,
      estimatedMinutes: task.estimatedMinutes,
    });

    res.json({
      success: true,
      parentTaskId: task._id.toString(),
      parentTitle: task.title,
      ...proposal,
    });
  } catch (err) {
    next(err);
  }
}

export async function approveSubtasks(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const parent = await Task.findOne({ _id: req.params.id, userId });
    if (!parent) throw new AppError('Parent task not found', 404, 'TASK_NOT_FOUND');

    const created = await Task.insertMany(
      req.body.subtasks.map(
        (s: {
          title: string;
          category: string;
          estimatedMinutes: number;
          priority: string;
        }) => ({
          userId,
          title: s.title,
          description: `Subtask of: ${parent.title}`,
          category: s.category,
          priority: s.priority,
          dueDate: parent.dueDate,
          estimatedMinutes: s.estimatedMinutes,
          parentTaskId: parent._id,
        })
      )
    );

    res.status(201).json({
      success: true,
      subtasks: created,
      message: `Added ${created.length} approved subtasks to your task list.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function proposeSchedule(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const targetDate = req.body?.targetDate ? new Date(req.body.targetDate) : new Date();
    const [tasks, intel] = await Promise.all([
      Task.find({ userId }),
      generateProductivityIntelligence(userId),
    ]);

    const proposal = proposeSmartSchedule({
      tasks,
      user: req.user!,
      historicalDurationFactor: intel.metrics.durationCalibrationSlope || 1,
      targetDate,
    });

    res.json({ success: true, ...proposal });
  } catch (err) {
    next(err);
  }
}

export async function applySchedule(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const blocks: Array<{ taskId: string; scheduledStart: string; scheduledEnd: string }> =
      req.body.blocks;

    const updated = [];
    for (const block of blocks) {
      const task = await Task.findOneAndUpdate(
        { _id: block.taskId, userId, status: 'pending' },
        {
          $set: {
            scheduledStart: new Date(block.scheduledStart),
            scheduledEnd: new Date(block.scheduledEnd),
          },
        },
        { returnDocument: 'after' }
      );
      if (task) updated.push(task);
    }

    res.json({
      success: true,
      updatedCount: updated.length,
      tasks: updated,
      message: `Saved ${updated.length} scheduled study block(s).`,
    });
  } catch (err) {
    next(err);
  }
}
