import { Router } from 'express';
import { z } from 'zod';
import {
  createSession,
  getSessionById,
  listSessions,
} from '../controllers/session.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const createSessionSchema = z.object({
  trackId: z.string().trim().min(1, 'Please select an interview track.'),
});

router.use(requireAuth);
router.get('/', listSessions);
router.post('/', validateBody(createSessionSchema), createSession);
router.get('/:id', getSessionById);

export default router;
