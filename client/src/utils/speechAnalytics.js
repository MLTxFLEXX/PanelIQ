/**
 * Real-time speech analytics helpers for PanelIQ Live Studio.
 * Tracks speaking pace (WPM) and common campus-interview filler words.
 */

export const FILLER_WORDS = ['um', 'uh', 'like', 'basically', 'actually'];

const FILLER_REGEX = new RegExp(`\\b(${FILLER_WORDS.join('|')})\\b`, 'gi');

export function countWords(text) {
  if (!text || !text.trim()) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Counts occurrences of tracked filler words and returns total + breakdown map.
 */
export function analyzeFillers(text) {
  const breakdown = {};
  for (const word of FILLER_WORDS) {
    breakdown[word] = 0;
  }

  if (!text) {
    return { total: 0, breakdown };
  }

  let total = 0;
  const matches = text.match(FILLER_REGEX);
  if (matches) {
    for (const raw of matches) {
      const key = raw.toLowerCase();
      breakdown[key] = (breakdown[key] || 0) + 1;
      total += 1;
    }
  }

  return { total, breakdown };
}

/**
 * Calculates live Words Per Minute (WPM) given word count and speaking duration (ms).
 * Clamps very short intervals (< 2s) so initial words don't spike to unrealistic numbers.
 */
export function calculateWpm(wordCount, elapsedMs) {
  if (!wordCount || elapsedMs <= 0) return 0;
  const effectiveMinutes = Math.max(elapsedMs / 60000, 2 / 60);
  return Math.min(350, Math.round(wordCount / effectiveMinutes));
}

export function getPaceFeedback(wpm) {
  if (!wpm || wpm <= 0) {
    return {
      label: 'Waiting',
      tone: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-400',
    };
  }
  if (wpm < 100) {
    return {
      label: 'Measured / Slow',
      tone: 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300',
    };
  }
  if (wpm <= 165) {
    return {
      label: 'Ideal Pace',
      tone: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    };
  }
  return {
    label: 'Fast',
    tone: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  };
}
