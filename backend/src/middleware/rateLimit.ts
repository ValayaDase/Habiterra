import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appHelpers';

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message?: string;
  keyByIpOnly?: boolean;
}) {
  const buckets = new Map<string, Bucket>();
  let nextCleanupAt = 0;

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    if (now >= nextCleanupAt) {
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey);
      }
      nextCleanupAt = now + Math.min(options.windowMs, 60 * 1000);
    }
    const bucketKey = options.keyByIpOnly ? req.ip || 'unknown' : key;
    const existing = buckets.get(bucketKey);

    if (!existing || existing.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (existing.count >= options.max) {
      return next(
        new AppError(
          options.message || 'Too many requests, please try again shortly.',
          429,
          'RATE_LIMITED'
        )
      );
    }

    existing.count += 1;
    next();
  };
}
