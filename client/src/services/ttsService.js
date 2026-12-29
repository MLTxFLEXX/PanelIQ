/**
 * Pluggable Text-to-Speech (TTS) service for PanelIQ's 3 AI panelists.
 *
 * Default provider: Browser `window.speechSynthesis` (zero-cost, works offline).
 * Selects 3 distinct voices/pitches/rates for TECH_LEAD, DOMAIN_EXPERT, and HR_MANAGER.
 *
 * To swap in ElevenLabs or Cartesia later, call:
 *   ttsService.registerProvider('elevenlabs', {
 *     speak: async (text, speakerKey, { onStart, onEnd, onError }) => { ... },
 *     stop: () => { ... },
 *   });
 *   ttsService.setProvider('elevenlabs');
 */

const SPEAKER_PROFILES = {
  TECH_LEAD: {
    label: 'Technical Lead',
    preferredGender: 'male',
    pitch: 0.9,
    rate: 1.0,
    voiceOffset: 0,
  },
  DOMAIN_EXPERT: {
    label: 'Domain Expert',
    preferredGender: 'male',
    pitch: 1.05,
    rate: 1.04,
    voiceOffset: 1,
  },
  HR_MANAGER: {
    label: 'HR Manager',
    preferredGender: 'female',
    pitch: 1.15,
    rate: 0.97,
    voiceOffset: 2,
  },
};

const FEMALE_VOICE_HINTS = ['female', 'zira', 'heera', 'veena', 'aria', 'samantha', 'victoria', 'karen', 'raveena', 'neerja', 'aditi', 'swara'];
const MALE_VOICE_HINTS = ['male', 'david', 'mark', 'ravi', 'rishi', 'daniel', 'george', 'prabhat', 'google uk english male'];

function isBrowserSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function getEnglishVoices() {
  if (!isBrowserSpeechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return [];

  // Prioritize Indian English voices first, then general English voices
  const enIn = voices.filter((v) => v.lang.toLowerCase().startsWith('en-in'));
  const enOther = voices.filter(
    (v) => v.lang.toLowerCase().startsWith('en') && !v.lang.toLowerCase().startsWith('en-in')
  );
  return [...enIn, ...enOther];
}

function matchesHints(voice, hints) {
  const name = voice.name.toLowerCase();
  return hints.some((hint) => name.includes(hint));
}

/**
 * Picks up to 3 distinct voices for the 3 panelists when available.
 */
function pickVoiceForSpeaker(speakerKey) {
  const voices = getEnglishVoices();
  if (!voices.length) return null;

  const profile = SPEAKER_PROFILES[speakerKey] || SPEAKER_PROFILES.TECH_LEAD;

  if (profile.preferredGender === 'female') {
    const female = voices.find((v) => matchesHints(v, FEMALE_VOICE_HINTS));
    if (female) return female;
  }

  const maleVoices = voices.filter((v) => matchesHints(v, MALE_VOICE_HINTS));
  if (speakerKey === 'TECH_LEAD' && maleVoices[0]) return maleVoices[0];
  if (speakerKey === 'DOMAIN_EXPERT' && maleVoices[1]) return maleVoices[1];

  return voices[profile.voiceOffset % voices.length] || voices[0];
}

let activeUtterance = null;
let muted = false;
let currentProviderName = 'web-speech';

const providers = {
  'web-speech': {
    async speak(text, speakerKey, callbacks = {}) {
      const { onStart, onEnd, onError } = callbacks;

      if (!isBrowserSpeechSupported()) {
        onEnd?.();
        return;
      }

      // Cancel any previous speech cleanly before starting the next panelist
      window.speechSynthesis.cancel();

      const profile = SPEAKER_PROFILES[speakerKey] || SPEAKER_PROFILES.TECH_LEAD;
      const utterance = new SpeechSynthesisUtterance(text);
      const selectedVoice = pickVoiceForSpeaker(speakerKey);

      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang || 'en-IN';
      } else {
        utterance.lang = 'en-IN';
      }

      utterance.pitch = profile.pitch;
      utterance.rate = profile.rate;
      utterance.volume = 1;

      utterance.onstart = () => onStart?.(speakerKey);
      utterance.onend = () => {
        if (activeUtterance === utterance) activeUtterance = null;
        onEnd?.(speakerKey);
      };
      utterance.onerror = (event) => {
        if (activeUtterance === utterance) activeUtterance = null;
        // 'canceled' and 'interrupted' are expected when stopping or switching speakers
        if (event.error === 'canceled' || event.error === 'interrupted') {
          onEnd?.(speakerKey);
          return;
        }
        onError?.(new Error(`Speech synthesis error: ${event.error}`));
        onEnd?.(speakerKey);
      };

      activeUtterance = utterance;
      window.speechSynthesis.speak(utterance);
    },

    stop() {
      activeUtterance = null;
      if (isBrowserSpeechSupported()) {
        window.speechSynthesis.cancel();
      }
    },
  },
};

export const ttsService = {
  isSupported() {
    return currentProviderName === 'web-speech' ? isBrowserSpeechSupported() : true;
  },

  getProviderName() {
    return currentProviderName;
  },

  registerProvider(name, adapter) {
    if (!adapter || typeof adapter.speak !== 'function' || typeof adapter.stop !== 'function') {
      throw new Error('TTS provider adapter must implement speak() and stop().');
    }
    providers[name] = adapter;
  },

  setProvider(name) {
    if (!providers[name]) {
      throw new Error(`TTS provider "${name}" is not registered.`);
    }
    this.stop();
    currentProviderName = name;
  },

  setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      this.stop();
    }
  },

  isMuted() {
    return muted;
  },

  async speak(text, speakerKey = 'TECH_LEAD', callbacks = {}) {
    if (!text || muted) {
      callbacks.onEnd?.(speakerKey);
      return;
    }
    const provider = providers[currentProviderName];
    return provider.speak(text, speakerKey, callbacks);
  },

  stop() {
    const provider = providers[currentProviderName];
    provider?.stop();
  },
};

// Warm up browser voice list early on Chrome/Edge
if (isBrowserSpeechSupported()) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    window.speechSynthesis.getVoices();
  };
}
