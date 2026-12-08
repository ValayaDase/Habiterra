import { Router } from 'express';
import { getOnboarding, saveOnboarding } from '../controllers/onboardingController';
import { changePassword, deleteAccount, updateProfile } from '../controllers/userController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  changePasswordSchema,
  onboardingSchema,
  updateProfileSchema,
} from '../validators/schemas';

export const onboardingRouter = Router();
onboardingRouter.use(requireAuth);
onboardingRouter.get('/', getOnboarding);
onboardingRouter.post('/', validateBody(onboardingSchema), saveOnboarding);
onboardingRouter.patch('/', validateBody(onboardingSchema), saveOnboarding);

export const userRouter = Router();
userRouter.use(requireAuth);
userRouter.patch('/profile', validateBody(updateProfileSchema), updateProfile);
userRouter.post('/password', validateBody(changePasswordSchema), changePassword);
userRouter.delete('/account', deleteAccount);
