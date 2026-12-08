import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import {
  AuthRequest,
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth';
import { IUser, User } from '../models/User';
import { ensureWallet } from '../services/rewardService';
import { initializeStarterWorld } from '../services/worldService';
import { AppError } from '../utils/appHelpers';

function sanitizeUser(user: IUser) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    avatarUrl: user.avatarUrl || '/assets/profiles/profile1.png',
    college: user.college || '',
    course: user.course || '',
    academicYear: user.academicYear || '',
    goals: user.goals || [],
    availability: user.availability,
    onboardingCompleted: user.onboardingCompleted,
    onboardingStep: user.onboardingStep,
    tutorialCompleted: user.tutorialCompleted,
    worldTheme: user.worldTheme,
    notificationSettings: user.notificationSettings,
    themePreference: user.themePreference,
    createdAt: user.createdAt,
  };
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { fullName, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError(
        'An account with this email already exists. Please sign in instead.',
        409,
        'EMAIL_EXISTS'
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      onboardingCompleted: false,
      onboardingStep: 1,
      tutorialCompleted: false,
    });

    await Promise.all([ensureWallet(user._id), initializeStarterWorld(user._id)]);

    const token = signAuthToken(user._id.toString(), user.email, true);
    setAuthCookie(res, token, true);

    res.status(201).json({
      success: true,
      message: 'Account created! Let’s personalize your HABITERRA journey.',
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password, rememberMe } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user || !user.passwordHash) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signAuthToken(user._id.toString(), user.email, rememberMe !== false);
    setAuthCookie(res, token, rememberMe !== false);

    res.json({
      success: true,
      message: 'Welcome back to HABITERRA!',
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req: Request, res: Response) {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Signed out safely.' });
}

export async function getMe(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401, 'UNAUTHORIZED');
    }
    res.json({
      success: true,
      user: sanitizeUser(req.user),
      googleAuthEnabled: Boolean(env.googleClientId),
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: email.toLowerCase().trim() });

    let devResetToken: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      user.resetPasswordTokenHash = tokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();

      if (env.nodeEnv !== 'production') {
        devResetToken = rawToken;
      }
    }

    res.json({
      success: true,
      message:
        'If an account exists for that email, a time-limited password reset link has been prepared.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, password } = req.body;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
    }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

    if (!user) {
      throw new AppError(
        'This reset token is invalid or has expired. Please request a new one.',
        400,
        'INVALID_RESET_TOKEN'
      );
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpiresAt = undefined;
    await user.save();

    res.json({
      success: true,
      message: 'Your password has been updated. You can now sign in.',
    });
  } catch (err) {
    next(err);
  }
}

export async function googleAuthStatus(_req: Request, res: Response) {
  res.json({
    success: true,
    enabled: Boolean(env.googleClientId),
    message: env.googleClientId
      ? 'Google authentication is configured.'
      : 'Google OAuth credentials are not configured in this environment. Please use email and password.',
  });
}
