import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimiter } from './middleware/rateLimit';
import { AppError } from './utils/appHelpers';
import authRoutes from './routes/authRoutes';
import {
  inventoryRouter,
  marketplaceRouter,
  walletRouter,
  worldRouter,
} from './routes/economyWorldRoutes';
import {
  aiRouter,
  analyticsRouter,
  consistencyRouter,
  learningRouter,
  recoveryRouter,
} from './routes/insightsRoutes';
import { focusRouter, taskRouter } from './routes/productivityRoutes';
import { onboardingRouter, userRouter } from './routes/userRoutes';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  const configuredOrigins = env.frontendUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const isAllowedOrigin = (origin: string) =>
    configuredOrigins.includes(origin) ||
    (env.nodeEnv !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (env.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // SameSite=None is needed when the frontend and API use separate HTTPS origins.
  // Reject cross-origin state changes explicitly to prevent CSRF through ambient cookies.
  app.use((req, _res, next) => {
    const origin = req.get('origin');
    const changesState = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (changesState && origin && !isAllowedOrigin(origin)) {
      return next(new AppError('Request origin is not allowed.', 403, 'ORIGIN_NOT_ALLOWED'));
    }
    next();
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (isAllowedOrigin(origin)) return callback(null, true);
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', createRateLimiter({ windowMs: 60 * 1000, max: 300, keyByIpOnly: true }));

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'HABITERRA API',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/onboarding', onboardingRouter);
  app.use('/api/users', userRouter);
  app.use('/api/tasks', taskRouter);
  app.use('/api/focus', focusRouter);
  app.use('/api/wallet', walletRouter);
  app.use('/api/marketplace', marketplaceRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/world', worldRouter);
  app.use('/api/consistency', consistencyRouter);
  app.use('/api/recovery', recoveryRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/learning', learningRouter);
  app.use('/api/ai', aiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
