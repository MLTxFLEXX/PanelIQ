import { SessionStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import {
  INTERVIEW_PHASES,
  orchestrateInterviewTurn,
} from '../services/interviewOrchestrator.js';
import { analyzeWhiteboardSubmission } from '../services/whiteboardAnalyzer.js';
import { generateFinalEvaluation } from '../services/evaluationService.js';

/**
 * POST /api/interview/:sessionId/turn
 * Runs the 3-panelist backend state machine, calls Gemini Structured JSON Output,
 * and persists both the candidate's turn and the AI panelist's turn to PostgreSQL.
 */
export async function handleInterviewTurn(req, res, next) {
  try {
    const { sessionId } = req.params;
    const {
      userTranscript = '',
      wpm = null,
      fillerCount = null,
      currentPhase,
      whiteboardImageBase64 = null,
      startSession = false,
    } = req.validatedBody;

    const session = await prisma.interviewSession.findFirst({
      where: {
        id: sessionId,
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

    if (session.status === SessionStatus.CANCELLED) {
      return res.status(409).json({ error: 'This interview session was cancelled.' });
    }

    if (session.status === SessionStatus.COMPLETED) {
      return res.status(409).json({ error: 'This interview session is already completed.' });
    }

    const isOpeningTurn = Boolean(startSession) && session.turns.length === 0;
    const trimmedTranscript = userTranscript.trim();

    if (!isOpeningTurn && !trimmedTranscript) {
      return res.status(400).json({
        error: 'Please speak or type your response before sending a turn.',
      });
    }

    const existingReport =
      session.reportJson && typeof session.reportJson === 'object' ? session.reportJson : {};

    const resolvedCurrentPhase = INTERVIEW_PHASES.includes(currentPhase)
      ? currentPhase
      : existingReport.currentPhase || 'INTRO';

    const { decision, effectiveCurrentPhase, panelMember } = await orchestrateInterviewTurn({
      track: session.track,
      user: req.user,
      turns: session.turns,
      existingReportJson: existingReport,
      currentPhase: resolvedCurrentPhase,
      userTranscript: trimmedTranscript,
      wpm,
      fillerCount,
      whiteboardImageBase64,
      isOpeningTurn,
    });

    const nextStatus =
      decision.nextPhase === 'COMPLETED' ? SessionStatus.COMPLETED : SessionStatus.IN_PROGRESS;

    const updatedCritiques = [
      ...(Array.isArray(existingReport.critiques) ? existingReport.critiques : []),
      {
        phase: effectiveCurrentPhase,
        speaker: decision.nextSpeaker,
        note: decision.internalCritique,
        createdAt: new Date().toISOString(),
      },
    ];

    const updatedPhaseHistory = [
      ...(Array.isArray(existingReport.phaseHistory) ? existingReport.phaseHistory : []),
      ...(isOpeningTurn
        ? []
        : [
            {
              phase: effectiveCurrentPhase,
              wpm,
              fillerCount,
              createdAt: new Date().toISOString(),
            },
          ]),
    ];

    const nextReportJson = {
      ...existingReport,
      currentPhase: decision.nextPhase,
      lastSpeaker: decision.nextSpeaker,
      triggerWhiteboard: decision.triggerWhiteboard,
      whiteboardPrompt: decision.whiteboardPrompt,
      critiques: updatedCritiques,
      phaseHistory: updatedPhaseHistory,
      completedAt:
        decision.nextPhase === 'COMPLETED' ? new Date().toISOString() : existingReport.completedAt || null,
    };

    const result = await prisma.$transaction(async (tx) => {
      let userTurn = null;
      if (!isOpeningTurn) {
        userTurn = await tx.interviewTurn.create({
          data: {
            sessionId: session.id,
            speaker: 'CANDIDATE',
            transcript: trimmedTranscript,
            wpm: typeof wpm === 'number' ? wpm : null,
            fillerCount: typeof fillerCount === 'number' ? Math.max(0, Math.round(fillerCount)) : null,
            whiteboardImageBase64: whiteboardImageBase64 || null,
          },
        });
      }

      const aiTurn = await tx.interviewTurn.create({
        data: {
          sessionId: session.id,
          speaker: decision.nextSpeaker,
          transcript: decision.speechText,
        },
      });

      const updatedSession = await tx.interviewSession.update({
        where: { id: session.id },
        data: {
          status: nextStatus,
          reportJson: nextReportJson,
        },
        select: {
          id: true,
          status: true,
          reportJson: true,
          updatedAt: true,
        },
      });

      return { userTurn, aiTurn, updatedSession };
    });

    return res.json({
      decision,
      panelMember,
      userTurn: result.userTurn,
      aiTurn: result.aiTurn,
      sessionState: {
        id: result.updatedSession.id,
        status: result.updatedSession.status,
        currentPhase: decision.nextPhase,
        triggerWhiteboard: decision.triggerWhiteboard,
        whiteboardPrompt: decision.whiteboardPrompt,
        critiques: updatedCritiques,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/interview/:sessionId/whiteboard
 * Sends the candidate's whiteboard canvas PNG (base64) and/or code snippet to
 * Gemini Vision, returns a grounded critique + 1 sharp follow-up question,
 * and persists both turns (with whiteboardImageBase64) in PostgreSQL.
 */
export async function handleWhiteboardSubmission(req, res, next) {
  try {
    const { sessionId } = req.params;
    const {
      imageBase64 = null,
      codeSnippet = '',
      language = 'javascript',
      prompt = '',
    } = req.validatedBody;

    const trimmedCode = (codeSnippet || '').trim();
    if (!imageBase64 && !trimmedCode) {
      return res.status(400).json({
        error: 'Please draw on the whiteboard or write code before submitting to the panel.',
      });
    }

    const session = await prisma.interviewSession.findFirst({
      where: {
        id: sessionId,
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

    if (session.status === SessionStatus.CANCELLED) {
      return res.status(409).json({ error: 'This interview session was cancelled.' });
    }

    if (session.status === SessionStatus.COMPLETED) {
      return res.status(409).json({ error: 'This interview session is already completed.' });
    }

    const existingReport =
      session.reportJson && typeof session.reportJson === 'object' ? session.reportJson : {};

    const effectivePrompt = (prompt || existingReport.whiteboardPrompt || '').trim();

    const { review, panelMember } = await analyzeWhiteboardSubmission({
      track: session.track,
      user: req.user,
      turns: session.turns,
      imageBase64,
      codeSnippet: trimmedCode,
      language,
      prompt: effectivePrompt,
    });

    const submissionParts = [];
    if (imageBase64) {
      submissionParts.push('[Submitted Whiteboard Diagram]');
    }
    if (trimmedCode) {
      submissionParts.push(`[Submitted Code (${language})]\n${trimmedCode}`);
    }
    const candidateTranscript = effectivePrompt
      ? `Prompt: ${effectivePrompt}\n\n${submissionParts.join('\n\n')}`
      : submissionParts.join('\n\n');

    const nowIso = new Date().toISOString();
    const activePhase = existingReport.currentPhase || 'WHITEBOARD_OR_CODE';

    const updatedCritiques = [
      ...(Array.isArray(existingReport.critiques) ? existingReport.critiques : []),
      {
        phase: activePhase,
        speaker: review.speaker,
        note: review.internalCritique,
        createdAt: nowIso,
      },
    ];

    const updatedReviews = [
      ...(Array.isArray(existingReport.whiteboardReviews) ? existingReport.whiteboardReviews : []),
      {
        prompt: effectivePrompt || null,
        speaker: review.speaker,
        visualCritique: review.visualCritique,
        strengths: review.strengths,
        gaps: review.gaps,
        followUpQuestion: review.followUpQuestion,
        hadImage: Boolean(imageBase64),
        hadCode: Boolean(trimmedCode),
        language: trimmedCode ? language : null,
        createdAt: nowIso,
      },
    ];

    const updatedPhaseHistory = [
      ...(Array.isArray(existingReport.phaseHistory) ? existingReport.phaseHistory : []),
      {
        phase: activePhase,
        type: 'whiteboard_submission',
        createdAt: nowIso,
      },
    ];

    const nextReportJson = {
      ...existingReport,
      currentPhase: activePhase,
      lastSpeaker: review.speaker,
      whiteboardPrompt: effectivePrompt || existingReport.whiteboardPrompt || null,
      critiques: updatedCritiques,
      whiteboardReviews: updatedReviews,
      phaseHistory: updatedPhaseHistory,
    };

    const result = await prisma.$transaction(async (tx) => {
      const userTurn = await tx.interviewTurn.create({
        data: {
          sessionId: session.id,
          speaker: 'CANDIDATE',
          transcript: candidateTranscript,
          whiteboardImageBase64: imageBase64 || null,
        },
      });

      const aiTurn = await tx.interviewTurn.create({
        data: {
          sessionId: session.id,
          speaker: review.speaker,
          transcript: review.speechText,
        },
      });

      const updatedSession = await tx.interviewSession.update({
        where: { id: session.id },
        data: {
          status: SessionStatus.IN_PROGRESS,
          reportJson: nextReportJson,
        },
        select: {
          id: true,
          status: true,
          reportJson: true,
          updatedAt: true,
        },
      });

      return { userTurn, aiTurn, updatedSession };
    });

    return res.json({
      review,
      panelMember,
      userTurn: result.userTurn,
      aiTurn: result.aiTurn,
      sessionState: {
        id: result.updatedSession.id,
        status: result.updatedSession.status,
        currentPhase: activePhase,
        critiques: updatedCritiques,
        whiteboardReviews: updatedReviews,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/interview/:sessionId/complete
 * Evaluates all persisted InterviewTurn rows + internal critiques with Gemini,
 * saves overallScore and strict rubric JSON to InterviewSession.reportJson,
 * and marks the session COMPLETED.
 */
export async function handleCompleteInterview(req, res, next) {
  try {
    const { sessionId } = req.params;

    const session = await prisma.interviewSession.findFirst({
      where: {
        id: sessionId,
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

    if (session.status === SessionStatus.CANCELLED) {
      return res.status(409).json({ error: 'Cancelled sessions cannot be evaluated.' });
    }

    const existingReport =
      session.reportJson && typeof session.reportJson === 'object' ? session.reportJson : {};

    // Return cached evaluation if already generated unless force=true is sent
    const forceRegenerate = Boolean(req.body?.force);
    if (existingReport.evaluation && session.overallScore != null && !forceRegenerate) {
      return res.json({
        message: 'Evaluation report already generated.',
        session,
        evaluation: existingReport.evaluation,
        telemetry: existingReport.telemetry || null,
      });
    }

    const { evaluation, telemetry } = await generateFinalEvaluation({
      track: session.track,
      user: req.user,
      turns: session.turns,
      reportJson: existingReport,
    });

    const completedAt = existingReport.completedAt || new Date().toISOString();
    const nextReportJson = {
      ...existingReport,
      currentPhase: 'COMPLETED',
      evaluation,
      telemetry,
      evaluatedAt: new Date().toISOString(),
      completedAt,
    };

    const updatedSession = await prisma.interviewSession.update({
      where: { id: session.id },
      data: {
        status: SessionStatus.COMPLETED,
        overallScore: evaluation.overallScore,
        reportJson: nextReportJson,
      },
      include: {
        track: true,
        turns: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return res.json({
      message: 'Evaluation report generated successfully.',
      session: updatedSession,
      evaluation,
      telemetry,
    });
  } catch (error) {
    return next(error);
  }
}
