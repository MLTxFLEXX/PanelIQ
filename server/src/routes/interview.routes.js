import { Router } from 'express';
import { z } from 'zod';
import {
  handleCompleteInterview,
  handleInterviewTurn,
  handleWhiteboardSubmission,
} from '../controllers/interview.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { INTERVIEW_PHASES } from '../services/interviewOrchestrator.js';

const router = Router();

const turnSchema = z.object({
  userTranscript: z.string().max(6000).optional().default(''),
  wpm: z.number().min(0).max(500).nullable().optional(),
  fillerCount: z.number().int().min(0).max(500).nullable().optional(),
  currentPhase: z.enum(INTERVIEW_PHASES).optional(),
  whiteboardImageBase64: z.string().max(5_000_000).nullable().optional(),
  startSession: z.boolean().optional().default(false),
});

const whiteboardSchema = z.object({
  imageBase64: z.string().max(5_000_000).nullable().optional(),
  codeSnippet: z.string().max(25_000).optional().default(''),
  language: z.string().max(32).optional().default('javascript'),
  prompt: z.string().max(1000).optional().default(''),
});

router.use(requireAuth);
router.post('/:sessionId/turn', validateBody(turnSchema), handleInterviewTurn);
router.post('/:sessionId/whiteboard', validateBody(whiteboardSchema), handleWhiteboardSubmission);
router.post('/:sessionId/complete', handleCompleteInterview);

export default router;
