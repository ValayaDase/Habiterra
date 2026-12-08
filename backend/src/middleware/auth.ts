import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { IUser, User } from '../models/User';
import { AppError } from '../utils/appHelpers';

export interface AuthRequest extends Request {
  user?: IUser;
  userId?: string;
}

interface JwtPayload {
  userId: string;
  email: string;
}

export const AUTH_COOKIE_NAME = 'habiterra_token';

export function signAuthToken(userId: string, email: string, rememberMe = true): string {
  return jwt.sign({ userId, email }, env.jwtSecret, {
    expiresIn: rememberMe ? '14d' : '1d',
  });
}

export function setAuthCookie(res: Response, token: string, rememberMe = true): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: env.cookieSecure ? 'none' : 'lax',
    secure: env.cookieSecure,
    maxAge: rememberMe ? 14 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: env.cookieSecure ? 'none' : 'lax',
    secure: env.cookieSecure,
    path: '/',
  });
}

export async function requireAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const token = cookieToken || bearerToken;

    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const user = await User.findById(decoded.userId);
    if (!user) {
      return next(new AppError('Session invalid or user no longer exists', 401, 'UNAUTHORIZED'));
    }

    req.user = user;
    req.userId = user._id.toString();
    next();
  } catch {
    next(new AppError('Invalid or expired authentication session', 401, 'UNAUTHORIZED'));
  }
}
