import { Type } from '@google/genai';
import { z } from 'zod';
import { getGeminiClient, getGeminiModelName } from '../lib/gemini.js';

const scoreFieldSchema = {
  type: Type.INTEGER,
  description: 'Score from 0 to 100.',
};

const EVALUATION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    overallScore: {
      type: Type.INTEGER,
      description: 'Weighted overall placement readiness score from 0 to 100.',
    },
    summaryVerdict: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence placement hiring verdict (e.g. Strong Hire, Borderline, Needs Targeted Prep).',
    },
    scores: {
      type: Type.OBJECT,
      properties: {
        technicalDepth: scoreFieldSchema,
        communication: scoreFieldSchema,
        problemSolving: scoreFieldSchema,
        resumeAuthenticity: scoreFieldSchema,
        confidence: scoreFieldSchema,
      },
      required: [
        'technicalDepth',
        'communication',
        'problemSolving',
        'resumeAuthenticity',
        'confidence',
      ],
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Exactly 3 specific, evidence-backed strengths from the transcript.',
    },
    redFlags: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          issue: {
            type: Type.STRING,
            description: 'Specific weakness or red flag spotted.',
          },
          quote: {
            type: Type.STRING,
            description: 'Exact quote copied verbatim from the candidate transcript.',
          },
        },
        required: ['issue', 'quote'],
      },
      description: 'Exactly 3 specific weaknesses with exact verbatim quotes from the candidate answers.',
    },
    improvedAnswers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionContext: {
            type: Type.STRING,
            description: 'Brief summary of the panelist question being answered.',
          },
          whatYouSaid: {
            type: Type.STRING,
            description: 'What the candidate actually said (quoted or tightly paraphrased faithfully).',
          },
          strongCandidateAnswer: {
            type: Type.STRING,
            description: 'Crisp, realistic, high-scoring answer a strong campus candidate would give.',
          },
          whyBetter: {
            type: Type.STRING,
            description: 'One short sentence explaining why the strong answer scores higher.',
          },
        },
        required: ['questionContext', 'whatYouSaid', 'strongCandidateAnswer', 'whyBetter'],
      },
      description: 'For the 2 weakest candidate answers, show What you said vs What a strong candidate says.',
    },
  },
  required: [
    'overallScore',
    'summaryVerdict',
    'scores',
    'strengths',
    'redFlags',
    'improvedAnswers',
  ],
};

const clampScore = z.number().transform((val) => Math.max(0, Math.min(100, Math.round(val))));

const evaluationSchema = z.object({
  overallScore: clampScore,
  summaryVerdict: z.string().trim().min(1).max(600),
  scores: z.object({
    technicalDepth: clampScore,
    communication: clampScore,
    problemSolving: clampScore,
    resumeAuthenticity: clampScore,
    confidence: clampScore,
  }),
  strengths: z.array(z.string().trim().min(1)).min(1).max(5),
  redFlags: z
    .array(
      z.object({
        issue: z.string().trim().min(1),
        quote: z.string().trim().min(1),
      })
    )
    .min(1)
    .max(5),
  improvedAnswers: z
    .array(
      z.object({
        questionContext: z.string().trim().min(1),
        whatYouSaid: z.string().trim().min(1),
        strongCandidateAnswer: z.string().trim().min(1),
        whyBetter: z.string().trim().min(1),
      })
    )
    .min(1)
    .max(3),
});

/**
 * Computes real speech telemetry strictly from persisted InterviewTurn rows.
 */
export function computeSessionTelemetry(turns = []) {
  const candidateTurns = turns.filter((turn) => turn.speaker === 'CANDIDATE');
  const totalWords = candidateTurns.reduce((sum, turn) => {
    const words = (turn.transcript || '').trim().split(/\s+/).filter(Boolean).length;
    return sum + words;
  }, 0);

  const wpmValues = candidateTurns
    .map((turn) => turn.wpm)
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);

  const avgWpm = wpmValues.length
    ? Math.round(wpmValues.reduce((sum, v) => sum + v, 0) / wpmValues.length)
    : null;

  const totalFillers = candidateTurns.reduce(
    (sum, turn) => sum + (typeof turn.fillerCount === 'number' ? turn.fillerCount : 0),
    0
  );

  const fillerRatePer100Words =
    totalWords > 0 ? Number(((totalFillers / totalWords) * 100).toFixed(2)) : 0;

  const whiteboardCount = candidateTurns.filter((t) => Boolean(t.whiteboardImageBase64)).length;

  return {
    totalTurns: turns.length,
    candidateTurnCount: candidateTurns.length,
    totalWords,
    avgWpm,
    totalFillers,
    fillerRatePer100Words,
    whiteboardCount,
  };
}

function formatTranscriptForEvaluation(turns) {
  return turns
    .map((turn, index) => {
      const meta = [];
      if (turn.speaker === 'CANDIDATE') {
        if (turn.wpm != null) meta.push(`${Math.round(turn.wpm)} WPM`);
        if (turn.fillerCount != null) meta.push(`${turn.fillerCount} fillers`);
        if (turn.whiteboardImageBase64) meta.push('attached whiteboard diagram');
      }
      const suffix = meta.length ? ` [${meta.join(', ')}]` : '';
      return `#${index + 1} ${turn.speaker}${suffix}: ${turn.transcript}`;
    })
    .join('\n\n');
}

/**
 * Sends the complete session transcript, speech telemetry, and internal panel
 * critiques to Gemini to generate a strict scored placement evaluation report.
 */
export async function generateFinalEvaluation({ track, user, turns, reportJson }) {
  const telemetry = computeSessionTelemetry(turns);

  if (telemetry.candidateTurnCount === 0) {
    const error = new Error(
      'Answer at least one panel question before generating an evaluation report.'
    );
    error.statusCode = 400;
    throw error;
  }

  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const critiques = Array.isArray(reportJson?.critiques) ? reportJson.critiques : [];
  const whiteboardReviews = Array.isArray(reportJson?.whiteboardReviews)
    ? reportJson.whiteboardReviews
    : [];

  const critiqueBlock = critiques.length
    ? critiques.map((c, idx) => `${idx + 1}. [${c.phase} | ${c.speaker}] ${c.note}`).join('\n')
    : 'No internal critiques recorded.';

  const whiteboardBlock = whiteboardReviews.length
    ? whiteboardReviews
        .map(
          (w, idx) =>
            `${idx + 1}. Prompt: ${w.prompt || 'N/A'} | Visual Critique: ${w.visualCritique} | Gaps: ${(w.gaps || []).join('; ')}`
        )
        .join('\n')
    : 'No whiteboard/code reviews recorded.';

  const resumeBlock = user.resumeText
    ? user.resumeText.slice(0, 4000)
    : 'No resume uploaded.';

  const systemInstruction = `You are a Principal Placement Hiring Committee Chair evaluating an Indian college student's completed 3-member mock interview.

TRACK: ${track.title} (${track.domain} | ${track.difficulty})
CANDIDATE: ${user.name} (${user.branch})

STRICT GRADING RULES:
- Return ONLY valid JSON matching the required schema.
- Be honest, calibrated, and tough like top Indian campus placement panels (do not inflate weak answers).
- overallScore and all 5 rubric scores must be integers between 0 and 100.
- strengths: Provide EXACTLY 3 specific, concrete points tied to the transcript.
- redFlags: Provide EXACTLY 3 specific weaknesses, each containing an EXACT verbatim quote from the CANDIDATE lines in the transcript.
- improvedAnswers: Pick the 2 weakest candidate answers (or 1 if only 1 candidate turn exists) and compare "whatYouSaid" vs "strongCandidateAnswer" with a crisp "whyBetter" note.
- Factor speech telemetry (WPM & filler rate) into communication and confidence scores.`;

  const promptText = `SPEECH TELEMETRY:
- Candidate turns: ${telemetry.candidateTurnCount}
- Total words spoken: ${telemetry.totalWords}
- Average WPM: ${telemetry.avgWpm ?? 'Not measured'}
- Total filler words: ${telemetry.totalFillers}
- Filler rate per 100 words: ${telemetry.fillerRatePer100Words}
- Whiteboard sketches submitted: ${telemetry.whiteboardCount}

RESUME EXCERPT:
${resumeBlock}

INTERNAL PANEL CRITIQUES:
${critiqueBlock}

WHITEBOARD / CODE REVIEWS:
${whiteboardBlock}

FULL INTERVIEW TRANSCRIPT:
${formatTranscriptForEvaluation(turns)}

Generate the strict JSON evaluation rubric now.`;

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: promptText,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: EVALUATION_RESPONSE_SCHEMA,
        temperature: 0.35,
      },
    });
  } catch (cause) {
    const error = new Error(
      `Gemini evaluation failed: ${cause.message || 'Upstream API error.'}`
    );
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(response.text);
  } catch (cause) {
    const error = new Error('Gemini returned malformed JSON for the evaluation report.');
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  const validated = evaluationSchema.safeParse(parsedJson);
  if (!validated.success) {
    const error = new Error('Evaluation response did not match the required rubric schema.');
    error.statusCode = 502;
    throw error;
  }

  return {
    evaluation: validated.data,
    telemetry,
  };
}
