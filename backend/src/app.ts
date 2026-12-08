import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimiter } from './middleware/rateLimit';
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

  const configuredOrigins = env.frontendUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (configuredOrigins.includes(origin)) return callback(null, true);
        if (
          env.nodeEnv !== 'production' &&
          /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', createRateLimiter({ windowMs: 60 * 1000, max: 300 }));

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
