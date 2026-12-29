import { Type } from '@google/genai';
import { z } from 'zod';
import { getGeminiClient, getGeminiModelName } from '../lib/gemini.js';

export const INTERVIEW_PHASES = [
  'INTRO',
  'RESUME_GRILL',
  'CORE_TECHNICAL',
  'WHITEBOARD_OR_CODE',
  'HR_WRAPUP',
  'COMPLETED',
];

export const SPEAKER_KEYS = ['TECH_LEAD', 'DOMAIN_EXPERT', 'HR_MANAGER'];

const SPEAKER_DEFAULT_INDEX = {
  TECH_LEAD: 0,
  DOMAIN_EXPERT: 1,
  HR_MANAGER: 2,
};

/**
 * Minimum number of candidate answers expected before advancing past a phase.
 * Prevents the LLM from skipping core sections or ending too early.
 */
const MIN_USER_TURNS_TO_ADVANCE = {
  INTRO: 1,
  RESUME_GRILL: 2,
  CORE_TECHNICAL: 2,
  WHITEBOARD_OR_CODE: 1,
  HR_WRAPUP: 1,
};

/**
 * Maximum candidate answers before the state machine forcibly advances to the
 * next phase so interviews keep crisp pacing like real campus placement rounds.
 */
const MAX_USER_TURNS_IN_PHASE = {
  INTRO: 2,
  RESUME_GRILL: 3,
  CORE_TECHNICAL: 3,
  WHITEBOARD_OR_CODE: 2,
  HR_WRAPUP: 2,
};

/**
 * Gemini Structured JSON Output schema matching Phase 2 contract.
 */
const TURN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    nextSpeaker: {
      type: Type.STRING,
      enum: SPEAKER_KEYS,
      description: 'Which of the 3 panelists speaks next.',
    },
    nextPhase: {
      type: Type.STRING,
      enum: INTERVIEW_PHASES,
      description: 'The interview phase after this response.',
    },
    triggerWhiteboard: {
      type: Type.BOOLEAN,
      description:
        'True only when asking the candidate to sketch a diagram, schema, flow, or write pseudocode.',
    },
    whiteboardPrompt: {
      type: Type.STRING,
      nullable: true,
      description: 'Concise whiteboard/code prompt when triggerWhiteboard is true, otherwise null.',
    },
    speechText: {
      type: Type.STRING,
      description:
        'Conversational, concise spoken response (max 3 sentences) in realistic Indian corporate placement tone.',
    },
    internalCritique: {
      type: Type.STRING,
      description: 'Short coaching note on what the candidate did well or missed in their last answer.',
    },
  },
  required: [
    'nextSpeaker',
    'nextPhase',
    'triggerWhiteboard',
    'whiteboardPrompt',
    'speechText',
    'internalCritique',
  ],
};

const turnDecisionSchema = z.object({
  nextSpeaker: z.enum(SPEAKER_KEYS),
  nextPhase: z.enum(INTERVIEW_PHASES),
  triggerWhiteboard: z.boolean(),
  whiteboardPrompt: z.string().nullable().optional().transform((val) => val || null),
  speechText: z.string().trim().min(1).max(1200),
  internalCritique: z.string().trim().min(1).max(600),
});

/**
 * Resolves the panel member metadata from Track.systemContextJson for a speaker key.
 */
export function resolvePanelMember(track, speakerKey) {
  const members = Array.isArray(track?.systemContextJson?.panelMembers)
    ? track.systemContextJson.panelMembers
    : [];

  const exact = members.find((m) => (m.id || '').toUpperCase() === speakerKey);
  if (exact) {
    return {
      key: speakerKey,
      name: exact.name,
      role: exact.role,
      focus: exact.focus,
      temperament: exact.temperament,
    };
  }

  const fallback = members[SPEAKER_DEFAULT_INDEX[speakerKey]] || null;
  if (fallback) {
    return {
      key: speakerKey,
      name: fallback.name,
      role: fallback.role,
      focus: fallback.focus,
      temperament: fallback.temperament,
    };
  }

  const labels = {
    TECH_LEAD: { name: 'Technical Lead', role: 'Panel Lead' },
    DOMAIN_EXPERT: { name: 'Domain Expert', role: 'Specialist' },
    HR_MANAGER: { name: 'HR Manager', role: 'Campus Hiring Manager' },
  };
  return { key: speakerKey, ...labels[speakerKey], focus: '', temperament: '' };
}

/**
 * Counts how many candidate turns occurred during the current phase based on
 * persisted phase history stored in session.reportJson.
 */
export function computePhaseProgress(existingReportJson, turns, currentPhase) {
  const phaseHistory = Array.isArray(existingReportJson?.phaseHistory)
    ? existingReportJson.phaseHistory
    : [];

  const candidateTurns = turns.filter((turn) => turn.speaker === 'CANDIDATE');
  const turnsInPhase = phaseHistory.filter((entry) => entry.phase === currentPhase).length;

  return {
    totalCandidateTurns: candidateTurns.length,
    turnsInCurrentPhase: turnsInPhase,
  };
}

/**
 * Computes which phase transitions are legally permitted by the state machine.
 */
export function getAllowedNextPhases(currentPhase, turnsInCurrentPhase, isOpeningTurn = false) {
  if (isOpeningTurn) {
    return ['INTRO'];
  }

  const currentIdx = INTERVIEW_PHASES.indexOf(currentPhase);
  if (currentIdx === -1 || currentPhase === 'COMPLETED') {
    return ['COMPLETED'];
  }

  const nextPhase = INTERVIEW_PHASES[Math.min(currentIdx + 1, INTERVIEW_PHASES.length - 1)];
  const minTurns = MIN_USER_TURNS_TO_ADVANCE[currentPhase] ?? 1;
  const maxTurns = MAX_USER_TURNS_IN_PHASE[currentPhase] ?? 2;

  // After counting the incoming candidate turn:
  const projectedTurnsInPhase = turnsInCurrentPhase + 1;

  if (projectedTurnsInPhase >= maxTurns) {
    return [nextPhase];
  }
  if (projectedTurnsInPhase >= minTurns) {
    return [currentPhase, nextPhase];
  }
  return [currentPhase];
}

/**
 * Strictly enforces phase transitions, speaker defaults for specific phases,
 * and whiteboard consistency even if the LLM deviates.
 */
export function enforceStateMachine(rawDecision, context) {
  const { currentPhase, allowedNextPhases, isOpeningTurn, hasResume, lastSpeaker } = context;

  let nextPhase = rawDecision.nextPhase;
  if (!allowedNextPhases.includes(nextPhase)) {
    nextPhase = allowedNextPhases[allowedNextPhases.length - 1];
  }

  let nextSpeaker = rawDecision.nextSpeaker;

  if (isOpeningTurn) {
    nextPhase = 'INTRO';
    nextSpeaker = 'HR_MANAGER';
  } else if (nextPhase === 'RESUME_GRILL' && hasResume) {
    // Requirement: Technical Lead must grill specific projects/skills from User.resumeText
    nextSpeaker = 'TECH_LEAD';
  } else if (nextPhase === 'HR_WRAPUP' || nextPhase === 'COMPLETED') {
    nextSpeaker = 'HR_MANAGER';
  } else if (nextPhase === 'CORE_TECHNICAL' && nextSpeaker === 'HR_MANAGER') {
    nextSpeaker = lastSpeaker === 'TECH_LEAD' ? 'DOMAIN_EXPERT' : 'TECH_LEAD';
  } else if (nextPhase === 'WHITEBOARD_OR_CODE' && nextSpeaker === 'HR_MANAGER') {
    nextSpeaker = lastSpeaker === 'DOMAIN_EXPERT' ? 'TECH_LEAD' : 'DOMAIN_EXPERT';
  }

  const isEnteringWhiteboard =
    nextPhase === 'WHITEBOARD_OR_CODE' && currentPhase !== 'WHITEBOARD_OR_CODE';

  const triggerWhiteboard =
    nextPhase === 'WHITEBOARD_OR_CODE' ? Boolean(rawDecision.triggerWhiteboard || isEnteringWhiteboard) : false;

  const whiteboardPrompt = triggerWhiteboard
    ? rawDecision.whiteboardPrompt ||
      'Sketch the core architecture, process flow, or free-body diagram for the problem discussed.'
    : null;

  // Keep speechText strictly concise (max ~3 sentences safety cleanup without breaking meaning)
  const speechText = rawDecision.speechText.replace(/\s+/g, ' ').trim();

  return {
    nextSpeaker,
    nextPhase,
    triggerWhiteboard,
    whiteboardPrompt,
    speechText,
    internalCritique: rawDecision.internalCritique.trim(),
  };
}

function formatTranscriptHistory(turns, track) {
  if (!turns.length) {
    return 'No conversation yet. This is the opening turn of the interview.';
  }

  return turns
    .slice(-16)
    .map((turn) => {
      if (turn.speaker === 'CANDIDATE') {
        const metrics = [];
        if (turn.wpm != null) metrics.push(`${Math.round(turn.wpm)} WPM`);
        if (turn.fillerCount != null) metrics.push(`${turn.fillerCount} fillers`);
        const meta = metrics.length ? ` [${metrics.join(', ')}]` : '';
        const wb = turn.whiteboardImageBase64 ? ' [attached whiteboard sketch]' : '';
        return `CANDIDATE${meta}${wb}: ${turn.transcript}`;
      }
      const member = resolvePanelMember(track, turn.speaker);
      return `${turn.speaker} (${member.name}, ${member.role}): ${turn.transcript}`;
    })
    .join('\n');
}

function buildSystemInstruction({
  track,
  user,
  currentPhase,
  allowedNextPhases,
  turnsInCurrentPhase,
  isOpeningTurn,
}) {
  const ctx = track.systemContextJson || {};
  const panelLines = SPEAKER_KEYS.map((key) => {
    const m = resolvePanelMember(track, key);
    return `- ${key}: ${m.name} (${m.role}) — Focus: ${m.focus}. Style: ${m.temperament}`;
  }).join('\n');

  const resumeBlock = user.resumeText
    ? `CANDIDATE RESUME (extracted plain text from ${user.resumeFileName || 'PDF'}):\n"""\n${user.resumeText.slice(0, 8000)}\n"""`
    : 'CANDIDATE RESUME: Not uploaded yet. Ask about their academic coursework, branch fundamentals, or final-year project instead.';

  const phaseInstructions = {
    INTRO: 'Welcome the candidate warmly, introduce the 3-member panel briefly, and ask them to introduce themselves.',
    RESUME_GRILL:
      'MUST assign nextSpeaker = "TECH_LEAD". Ask sharp, specific follow-up questions naming exact projects, tools, internships, or quantified claims from CANDIDATE RESUME. Challenge assumptions and probe their individual contribution.',
    CORE_TECHNICAL:
      'Alternate naturally between TECH_LEAD and DOMAIN_EXPERT. Test first-principles fundamentals relevant to the track (e.g., DSA/DB/OS for Tech, Thermodynamics/SOM/Machines/Fe-C/Lean for Core). Cross-question based on their previous answer.',
    WHITEBOARD_OR_CODE:
      'Assign TECH_LEAD or DOMAIN_EXPERT. Set triggerWhiteboard=true with a crisp diagram/schema/pseudocode/free-body diagram task in whiteboardPrompt (or review their submitted sketch if they just answered with one).',
    HR_WRAPUP:
      'Assign HR_MANAGER. Ask a realistic Indian campus HR question (STAR scenario, teamwork, conflict, relocation/shift flexibility for Core, or career clarity).',
    COMPLETED:
      'Assign HR_MANAGER. Thank the candidate professionally, close the panel, and mention their performance notes are ready.',
  };

  return `You are orchestrating a realistic 3-member AI mock interview panel for Indian college campus placements on PanelIQ.

TRACK: ${track.title}
DOMAIN: ${track.domain} | DIFFICULTY: ${track.difficulty}
FOCUS AREAS: ${(ctx.focusAreas || []).join(', ') || 'Role fundamentals'}

PANEL MEMBERS:
${panelLines}

CANDIDATE PROFILE:
- Name: ${user.name}
- Branch: ${user.branch}

${resumeBlock}

STATE MACHINE RULES:
- Current phase: ${currentPhase}
- Candidate turns already completed in this phase: ${turnsInCurrentPhase}
- Is opening turn: ${isOpeningTurn ? 'YES' : 'NO'}
- Allowed nextPhase values (you MUST choose one of these): ${allowedNextPhases.join(', ')}

PHASE GUIDANCE:
${allowedNextPhases.map((p) => `- If ${p}: ${phaseInstructions[p]}`).join('\n')}

RESPONSE STYLE RULES:
- Return ONLY valid JSON matching the schema.
- speechText MUST be conversational, natural, and MAX 3 concise sentences in a realistic Indian corporate/campus interview tone (respectful, crisp, direct—never robotic or overly sycophantic).
- Dynamically hand off between panelists when switching speakers (e.g., "Good point. Arjun, would you like to dig into their caching choice?").
- internalCritique must be 1–2 concise coaching sentences evaluating the candidate's last answer (and noting WPM/filler words if notably fast, slow, or filler-heavy). On the opening turn, write a brief encouragement note.`;
}

/**
 * Invokes Gemini with Structured JSON Output and enforces the backend state machine.
 */
export async function orchestrateInterviewTurn({
  track,
  user,
  turns,
  existingReportJson,
  currentPhase,
  userTranscript,
  wpm,
  fillerCount,
  whiteboardImageBase64,
  isOpeningTurn = false,
}) {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const effectiveCurrentPhase = INTERVIEW_PHASES.includes(currentPhase)
    ? currentPhase
    : existingReportJson?.currentPhase && INTERVIEW_PHASES.includes(existingReportJson.currentPhase)
      ? existingReportJson.currentPhase
      : 'INTRO';

  const { turnsInCurrentPhase } = computePhaseProgress(
    existingReportJson,
    turns,
    effectiveCurrentPhase
  );
  const allowedNextPhases = getAllowedNextPhases(
    effectiveCurrentPhase,
    turnsInCurrentPhase,
    isOpeningTurn
  );

  const lastAiTurn = [...turns].reverse().find((t) => t.speaker !== 'CANDIDATE');
  const lastSpeaker = lastAiTurn?.speaker || null;

  const systemInstruction = buildSystemInstruction({
    track,
    user,
    currentPhase: effectiveCurrentPhase,
    allowedNextPhases,
    turnsInCurrentPhase,
    isOpeningTurn,
  });

  const historyText = formatTranscriptHistory(turns, track);
  const latestMetrics = [];
  if (wpm != null) latestMetrics.push(`Speaking pace: ${Math.round(wpm)} WPM`);
  if (fillerCount != null) latestMetrics.push(`Filler words detected: ${fillerCount}`);
  if (whiteboardImageBase64) latestMetrics.push('Candidate attached a whiteboard sketch image.');

  const userPrompt = isOpeningTurn
    ? `Start the mock interview now for ${user.name}. Open in phase INTRO with HR_MANAGER welcoming them and inviting their introduction.`
    : `TRANSCRIPT SO FAR:\n${historyText}\n\nLATEST CANDIDATE RESPONSE:\n"${userTranscript}"\n${
        latestMetrics.length ? `DELIVERY METRICS: ${latestMetrics.join(' | ')}\n` : ''
      }\nRespond as the next appropriate panelist according to the state machine rules.`;

  // Build multimodal content parts if a whiteboard snapshot was submitted
  const contents = whiteboardImageBase64
    ? [
        {
          role: 'user',
          parts: [
            { text: userPrompt },
            ...parseInlineImagePart(whiteboardImageBase64),
          ],
        },
      ]
    : userPrompt;

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: TURN_RESPONSE_SCHEMA,
        temperature: 0.7,
      },
    });
  } catch (cause) {
    const error = new Error(
      `Gemini AI orchestration failed: ${cause.message || 'Upstream API error.'}`
    );
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(response.text);
  } catch (cause) {
    const error = new Error('Gemini returned malformed JSON. Please retry this turn.');
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  const validated = turnDecisionSchema.safeParse(parsedJson);
  if (!validated.success) {
    const error = new Error('Gemini response did not match the expected panel schema.');
    error.statusCode = 502;
    throw error;
  }

  const decision = enforceStateMachine(validated.data, {
    currentPhase: effectiveCurrentPhase,
    allowedNextPhases,
    isOpeningTurn,
    hasResume: Boolean(user.resumeText),
    lastSpeaker,
  });

  return {
    decision,
    effectiveCurrentPhase,
    panelMember: resolvePanelMember(track, decision.nextSpeaker),
  };
}

function parseInlineImagePart(dataUrl) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl || '');
  if (!match) return [];
  return [
    {
      inlineData: {
        mimeType: match[1],
        data: match[2],
      },
    },
  ];
}
