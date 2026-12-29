import { SessionStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { computeSessionTelemetry } from '../services/evaluationService.js';

/**
 * POST /api/sessions
 * Creates a new InterviewSession for the logged-in user and selected track.
 * Atomically checks and decrements 1 credit inside a Prisma transaction.
 */
export async function createSession(req, res, next) {
  try {
    const { trackId } = req.validatedBody;

    const track = await prisma.track.findUnique({
      where: { id: trackId },
    });

    if (!track) {
      return res.status(404).json({ error: 'Selected interview track does not exist.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.updateMany({
        where: {
          id: req.user.id,
          credits: { gt: 0 },
        },
        data: {
          credits: { decrement: 1 },
        },
      });

      if (updatedUser.count === 0) {
        const error = new Error('You have no mock interview credits remaining.');
        error.statusCode = 403;
        throw error;
      }

      const session = await tx.interviewSession.create({
        data: {
          userId: req.user.id,
          trackId: track.id,
          status: SessionStatus.CREATED,
        },
        include: {
          track: true,
          turns: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      const user = await tx.user.findUnique({
        where: { id: req.user.id },
        select: { credits: true },
      });

      return { session, remainingCredits: user?.credits ?? 0 };
    });

    return res.status(201).json({
      message: 'Interview session created.',
      session: result.session,
      remainingCredits: result.remainingCredits,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/sessions
 * Lists the authenticated user's real interview sessions ordered newest first,
 * enriched with speech telemetry computed from real InterviewTurn records.
 */
export async function listSessions(req, res, next) {
  try {
    const rawSessions = await prisma.interviewSession.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        track: {
          select: {
            id: true,
            title: true,
            domain: true,
            difficulty: true,
          },
        },
        turns: {
          select: {
            speaker: true,
            transcript: true,
            wpm: true,
            fillerCount: true,
            whiteboardImageBase64: true,
          },
        },
        _count: {
          select: { turns: true },
        },
      },
    });

    const sessions = rawSessions.map(({ turns, ...rest }) => ({
      ...rest,
      telemetry: computeSessionTelemetry(turns),
    }));

    return res.json({ sessions });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/sessions/:id
 * Returns a single session owned by the authenticated user along with its track and turns.
 */
export async function getSessionById(req, res, next) {
  try {
    const session = await prisma.interviewSession.findFirst({
      where: {
        id: req.params.id,
        userId: req.user.id,
      },
      include: {
        track: true,
        turns: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!session) {
      return res.status(404).json({ error: 'Interview session not found.' });
    }

    return res.json({ session });
  } catch (error) {
    return next(error);
  }
}
