import { NextFunction, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { ensureWallet } from '../services/rewardService';
import { getFullWorldState, initializeStarterWorld } from '../services/worldService';
import { AppError } from '../utils/appHelpers';

export async function getOnboarding(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { world, objects } = await getFullWorldState(user._id);
    res.json({
      success: true,
      onboarding: {
        step: user.onboardingStep,
        onboardingCompleted: user.onboardingCompleted,
        tutorialCompleted: user.tutorialCompleted,
        fullName: user.fullName,
        college: user.college,
        course: user.course,
        academicYear: user.academicYear,
        avatarUrl: user.avatarUrl || '/assets/profiles/profile1.png',
        goals: user.goals,
        availability: user.availability,
        worldTheme: user.worldTheme,
        worldName: world.name,
      },
      world,
      objects,
    });
  } catch (err) {
    next(err);
  }
}

export async function saveOnboarding(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.userId);
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const {
      step,
      fullName,
      college,
      course,
      academicYear,
      avatarUrl,
      goals,
      availability,
      firstGoals,
      worldTheme,
      worldName,
      onboardingCompleted,
      tutorialCompleted,
    } = req.body;

    if (fullName !== undefined) user.fullName = fullName;
    if (college !== undefined) user.college = college;
    if (course !== undefined) user.course = course;
    if (academicYear !== undefined) user.academicYear = academicYear;
    if (avatarUrl !== undefined) {
      user.avatarUrl = avatarUrl.trim() || '/assets/profiles/profile1.png';
    }
    if (goals !== undefined) user.goals = goals;
    if (availability !== undefined) user.availability = availability;
    if (worldTheme !== undefined) user.worldTheme = worldTheme;
    if (step !== undefined) user.onboardingStep = step;
    if (onboardingCompleted !== undefined) user.onboardingCompleted = onboardingCompleted;
    if (tutorialCompleted !== undefined) user.tutorialCompleted = tutorialCompleted;

    await user.save();

    if (firstGoals && Array.isArray(firstGoals) && firstGoals.length > 0) {
      const existingStarterTasks = await Task.countDocuments({ userId: user._id });
      if (existingStarterTasks === 0) {
        const now = new Date();
        await Task.insertMany(
          firstGoals.map((g: { title: string; category?: string; estimatedMinutes?: number }) => ({
            userId: user._id,
            title: g.title,
            description: 'Created during your HABITERRA onboarding setup.',
            category: g.category || 'Academics',
            priority: 'medium',
            status: 'pending',
            dueDate: now,
            estimatedMinutes: g.estimatedMinutes || 30,
          }))
        );
      }
    }

    await ensureWallet(user._id);
    const world = await initializeStarterWorld(user._id, {
      theme: worldTheme || user.worldTheme,
      name: worldName,
    });

    const fullWorld = await getFullWorldState(user._id);

    res.json({
      success: true,
      user: {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        avatarUrl: user.avatarUrl || '/assets/profiles/profile1.png',
        college: user.college,
        course: user.course,
        academicYear: user.academicYear,
        goals: user.goals,
        availability: user.availability,
        onboardingCompleted: user.onboardingCompleted,
        onboardingStep: user.onboardingStep,
        tutorialCompleted: user.tutorialCompleted,
        worldTheme: user.worldTheme,
      },
      world: fullWorld.world,
      objects: fullWorld.objects,
      worldName: world.name,
    });
  } catch (err) {
    next(err);
  }
}
