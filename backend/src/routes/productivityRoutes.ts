import { Router } from 'express';
import {
  cancelFocusSession,
  completeFocusSession,
  listFocusSessions,
  pauseFocusSession,
  resumeFocusSession,
  startFocusSession,
} from '../controllers/focusController';
import {
  completeTask,
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from '../controllers/taskController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { createTaskSchema, startFocusSchema, updateTaskSchema } from '../validators/schemas';

export const taskRouter = Router();
taskRouter.use(requireAuth);
taskRouter.get('/', listTasks);
taskRouter.post('/', validateBody(createTaskSchema), createTask);
taskRouter.patch('/:id', validateBody(updateTaskSchema), updateTask);
taskRouter.delete('/:id', deleteTask);
taskRouter.post('/:id/complete', completeTask);

export const focusRouter = Router();
focusRouter.use(requireAuth);
focusRouter.get('/', listFocusSessions);
focusRouter.post('/start', validateBody(startFocusSchema), startFocusSession);
focusRouter.post('/:id/pause', pauseFocusSession);
focusRouter.post('/:id/resume', resumeFocusSession);
focusRouter.post('/:id/complete', completeFocusSession);
focusRouter.post('/:id/cancel', cancelFocusSession);
