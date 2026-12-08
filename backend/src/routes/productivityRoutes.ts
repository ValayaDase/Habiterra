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
  approveSubtasks,
  applySchedule,
  completeTask,
  createTask,
  decomposeTask,
  deleteTask,
  listTasks,
  postponeTask,
  proposeSchedule,
  updateTask,
} from '../controllers/taskController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  applyScheduleSchema,
  approveSubtasksSchema,
  createTaskSchema,
  interruptFocusSchema,
  startFocusSchema,
  updateTaskSchema,
} from '../validators/schemas';

export const taskRouter = Router();
taskRouter.use(requireAuth);
taskRouter.get('/', listTasks);
taskRouter.post('/', validateBody(createTaskSchema), createTask);
taskRouter.post('/schedule/propose', proposeSchedule);
taskRouter.post('/schedule/apply', validateBody(applyScheduleSchema), applySchedule);
taskRouter.patch('/:id', validateBody(updateTaskSchema), updateTask);
taskRouter.delete('/:id', deleteTask);
taskRouter.post('/:id/complete', completeTask);
taskRouter.post('/:id/postpone', postponeTask);
taskRouter.post('/:id/decompose', decomposeTask);
taskRouter.post('/:id/subtasks/approve', validateBody(approveSubtasksSchema), approveSubtasks);

export const focusRouter = Router();
focusRouter.use(requireAuth);
focusRouter.get('/', listFocusSessions);
focusRouter.post('/start', validateBody(startFocusSchema), startFocusSession);
focusRouter.post('/:id/pause', pauseFocusSession);
focusRouter.post('/:id/resume', resumeFocusSession);
focusRouter.post('/:id/complete', completeFocusSession);
focusRouter.post('/:id/cancel', validateBody(interruptFocusSchema), cancelFocusSession);
focusRouter.post('/:id/interrupt', validateBody(interruptFocusSchema), cancelFocusSession);
