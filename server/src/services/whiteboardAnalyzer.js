import { Type } from '@google/genai';
import { z } from 'zod';
import { getGeminiClient, getGeminiModelName } from '../lib/gemini.js';
import { resolvePanelMember } from './interviewOrchestrator.js';

const WHITEBOARD_SPEAKERS = ['TECH_LEAD', 'DOMAIN_EXPERT'];

/**
 * Structured JSON schema for Gemini Vision review of a whiteboard diagram or code snippet.
 */
const WHITEBOARD_REVIEW_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    speaker: {
      type: Type.STRING,
      enum: WHITEBOARD_SPEAKERS,
      description: 'Best panelist to critique this diagram or code.',
    },
    visualCritique: {
      type: Type.STRING,
      description:
        'Specific technical critique referencing exact visual details, labels, arrows, components, or lines of code seen in the submission.',
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1 to 3 concrete things the candidate got right.',
    },
    gaps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1 to 3 missing labels, bottlenecks, edge cases, or design flaws.',
    },
    followUpQuestion: {
      type: Type.STRING,
      description: 'Exactly 1 sharp, specific follow-up question grounded in their diagram or code.',
    },
    speechText: {
      type: Type.STRING,
      description:
        'Natural spoken response (max 3-4 concise sentences) in realistic Indian corporate placement tone combining the key critique and the 1 follow-up question.',
    },
    internalCritique: {
      type: Type.STRING,
      description: 'Short private coaching note summarizing diagram/code clarity and depth.',
    },
  },
  required: [
    'speaker',
    'visualCritique',
    'strengths',
    'gaps',
    'followUpQuestion',
    'speechText',
    'internalCritique',
  ],
};

const whiteboardReviewSchema = z.object({
  speaker: z.enum(WHITEBOARD_SPEAKERS),
  visualCritique: z.string().trim().min(1).max(1500),
  strengths: z.array(z.string().trim().min(1)).max(5).default([]),
  gaps: z.array(z.string().trim().min(1)).max(5).default([]),
  followUpQuestion: z.string().trim().min(1).max(600),
  speechText: z.string().trim().min(1).max(1400),
  internalCritique: z.string().trim().min(1).max(600),
});

function parseInlineImagePart(dataUrl) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  return {
    inlineData: {
      mimeType: match[1],
      data: match[2],
    },
  };
}

function buildVisionSystemInstruction({ track, user, prompt, hasImage, hasCode }) {
  const techLead = resolvePanelMember(track, 'TECH_LEAD');
  const domainExpert = resolvePanelMember(track, 'DOMAIN_EXPERT');
  const modeLabel =
    hasImage && hasCode
      ? 'a whiteboard diagram AND a code snippet'
      : hasImage
        ? 'a hand-drawn whiteboard diagram (PNG image)'
        : 'a code snippet';

  return `You are a senior interviewer on a 3-member Indian college campus placement panel evaluating ${modeLabel}.

TRACK: ${track.title} (${track.domain} | ${track.difficulty})
CANDIDATE: ${user.name} (${user.branch})
PROMPT GIVEN TO CANDIDATE: ${prompt || 'Draw your architecture/diagram or write code for the problem discussed.'}

AVAILABLE PANELISTS:
- TECH_LEAD: ${techLead.name} (${techLead.role}) — Focus: ${techLead.focus}
- DOMAIN_EXPERT: ${domainExpert.name} (${domainExpert.role}) — Focus: ${domainExpert.focus}

CRITICAL EVALUATION RULES:
- Inspect the ACTUAL image pixels (shapes, boxes, arrows, labels, axes, phase boundaries, missing annotations, single points of failure) and/or exact lines of code (bugs, complexity, edge cases, race conditions, SQL/API flaws).
- If a diagram is sparse, unlabeled, or unreadable, call that out politely and concretely instead of pretending components are present.
- Return ONLY valid JSON matching the schema.
- Ask EXACTLY 1 sharp follow-up question in followUpQuestion (and weave it cleanly into speechText).
- Keep speechText concise (max 3–4 sentences), realistic Indian corporate interview tone, and ready to be read aloud via TTS.`;
}

/**
 * Sends a whiteboard PNG snapshot and/or code snippet to Gemini Vision and
 * returns a validated structured panelist critique.
 */
export async function analyzeWhiteboardSubmission({
  track,
  user,
  turns,
  imageBase64 = null,
  codeSnippet = '',
  language = 'text',
  prompt = '',
}) {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const imagePart = imageBase64 ? parseInlineImagePart(imageBase64) : null;
  const trimmedCode = (codeSnippet || '').trim();

  if (imageBase64 && !imagePart) {
    const error = new Error(
      'Invalid imageBase64 format. Expected a data:image/png;base64,... (or jpeg/webp) data URL.'
    );
    error.statusCode = 400;
    throw error;
  }

  if (!imagePart && !trimmedCode) {
    const error = new Error('Please draw on the whiteboard or enter code before submitting.');
    error.statusCode = 400;
    throw error;
  }

  const recentHistory = turns
    .slice(-8)
    .map((t) => `${t.speaker}: ${t.transcript}`)
    .join('\n');

  const resumeExcerpt = user.resumeText
    ? `RESUME CONTEXT (excerpt):\n${user.resumeText.slice(0, 2500)}`
    : 'No resume uploaded.';

  const textParts = [
    `RECENT CONVERSATION:\n${recentHistory || 'None yet.'}`,
    resumeExcerpt,
    `TASK PROMPT: ${prompt || 'Open-ended whiteboard / code round.'}`,
  ];

  if (trimmedCode) {
    textParts.push(`CANDIDATE CODE (${language || 'text'}):\n\`\`\`${language || ''}\n${trimmedCode}\n\`\`\``);
  }
  if (imagePart) {
    textParts.push('CANDIDATE WHITEBOARD IMAGE: Attached below. Inspect labels, connections, axes, and flaws carefully.');
  }

  textParts.push(
    'Provide a grounded critique of the actual submission and ask 1 sharp follow-up question.'
  );

  const userParts = [{ text: textParts.join('\n\n') }];
  if (imagePart) {
    userParts.push(imagePart);
  }

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: userParts }],
      config: {
        systemInstruction: buildVisionSystemInstruction({
          track,
          user,
          prompt,
          hasImage: Boolean(imagePart),
          hasCode: Boolean(trimmedCode),
        }),
        responseMimeType: 'application/json',
        responseSchema: WHITEBOARD_REVIEW_SCHEMA,
        temperature: 0.5,
      },
    });
  } catch (cause) {
    const error = new Error(
      `Gemini Vision review failed: ${cause.message || 'Upstream API error.'}`
    );
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(response.text);
  } catch (cause) {
    const error = new Error('Gemini Vision returned malformed JSON. Please retry submitting.');
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  const validated = whiteboardReviewSchema.safeParse(parsedJson);
  if (!validated.success) {
    const error = new Error('Gemini Vision response did not match the expected critique schema.');
    error.statusCode = 502;
    throw error;
  }

  const review = validated.data;
  return {
    review,
    panelMember: resolvePanelMember(track, review.speaker),
  };
}
