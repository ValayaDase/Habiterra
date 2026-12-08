import { Router } from 'express';
import { chatWithMentor, getRecommendations } from '../controllers/aiController';
import {
  getAnalyticsOverview,
  getCategoryAnalytics,
  getDashboardSummary,
  getWeeklyAnalytics,
} from '../controllers/analyticsController';
import {
  getConsistency,
  getConsistencyHistory,
  handleCompleteRecovery,
  handleSimulateMiss,
} from '../controllers/consistencyController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { mentorChatSchema } from '../validators/schemas';

export const consistencyRouter = Router();
consistencyRouter.use(requireAuth);
consistencyRouter.get('/', getConsistency);
consistencyRouter.get('/history', getConsistencyHistory);
consistencyRouter.post('/simulate-miss', handleSimulateMiss);

export const recoveryRouter = Router();
recoveryRouter.use(requireAuth);
recoveryRouter.post('/complete', handleCompleteRecovery);

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);
analyticsRouter.get('/overview', getAnalyticsOverview);
analyticsRouter.get('/weekly', getWeeklyAnalytics);
analyticsRouter.get('/categories', getCategoryAnalytics);
analyticsRouter.get('/dashboard', getDashboardSummary);

export const aiRouter = Router();
aiRouter.use(requireAuth);
aiRouter.post('/mentor', validateBody(mentorChatSchema), chatWithMentor);
aiRouter.post('/recommendations', getRecommendations);
