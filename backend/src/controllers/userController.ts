import bcrypt from 'bcryptjs';
import { NextFunction, Response } from 'express';
import { AuthRequest, clearAuthCookie } from '../middleware/auth';
import { Achievement } from '../models/Achievement';
import { ConsistencyLog } from '../models/ConsistencyLog';
import { FocusSession } from '../models/FocusSession';
import { InventoryItem } from '../models/InventoryItem';
import { LearningTopic } from '../models/LearningTopic';
import { RecoveryMission } from '../models/RecoveryMission';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { Wallet } from '../models/Wallet';
import { WalletTransaction } from '../models/WalletTransaction';
import { World } from '../models/World';
import { WorldObject } from '../models/WorldObject';
import { AppError } from '../utils/appHelpers';

export async function updateProfile(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.userId);
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const fields = [
      'fullName',
      'avatarUrl',
      'college',
      'course',
      'academicYear',
      'goals',
      'availability',
      'notificationSettings',
      'themePreference',
    ] as const;

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        if (field === 'avatarUrl') {
          user.avatarUrl = String(req.body.avatarUrl).trim() || '/assets/profiles/profile1.png';
        } else {
          (user as unknown as Record<string, unknown>)[field] = req.body[field];
        }
      }
    }

    await user.save();
    res.json({
      success: true,
      message: 'Settings saved.',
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
        tutorialCompleted: user.tutorialCompleted,
        notificationSettings: user.notificationSettings,
        themePreference: user.themePreference,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.userId).select('+passwordHash');
    if (!user || !user.passwordHash) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError('Current password is incorrect.', 400, 'WRONG_PASSWORD');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ success: true, message: 'Password updated securely.' });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const { confirmation } = req.body || {};
    if (confirmation !== 'DELETE') {
      throw new AppError(
        'Please type DELETE to confirm permanent account deletion.',
        400,
        'CONFIRMATION_REQUIRED'
      );
    }

    await Promise.all([
      Task.deleteMany({ userId }),
      FocusSession.deleteMany({ userId }),
      Wallet.deleteMany({ userId }),
      WalletTransaction.deleteMany({ userId }),
      InventoryItem.deleteMany({ userId }),
      World.deleteMany({ userId }),
      WorldObject.deleteMany({ userId }),
      Achievement.deleteMany({ userId }),
      RecoveryMission.deleteMany({ userId }),
      ConsistencyLog.deleteMany({ userId }),
      LearningTopic.deleteMany({ userId }),
      User.deleteOne({ _id: userId }),
    ]);

    clearAuthCookie(res);
    res.json({ success: true, message: 'Your account and associated data have been deleted.' });
  } catch (err) {
    next(err);
  }
}
