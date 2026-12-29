import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let clientInstance = null;

/**
 * Lazily initialize the Google Gemini SDK client so Phase 1 routes boot
 * cleanly even before GEMINI_API_KEY is configured.
 * Ready for Phase 2 real-time 3-member AI panel orchestration.
 */
export function getGeminiClient() {
  if (!env.geminiApiKey) {
    const error = new Error('GEMINI_API_KEY is not configured in server/.env.');
    error.statusCode = 500;
    throw error;
  }

  if (!clientInstance) {
    clientInstance = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }

  return clientInstance;
}

export function getGeminiModelName() {
  return env.geminiModel;
}
