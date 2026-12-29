import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyzeFillers, calculateWpm, countWords } from '../utils/speechAnalytics.js';

function getRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Push-to-Talk hook wrapping the browser Web Speech API (`SpeechRecognition`).
 * Tracks final transcript, live interim captions, elapsed speaking time, WPM,
 * and live filler-word counts. Gracefully reports unsupported browsers.
 */
export function useSpeechRecognition({ lang = 'en-IN', onTranscriptChange } = {}) {
  const RecognitionCtor = useMemo(() => getRecognitionConstructor(), []);
  const isSupported = Boolean(RecognitionCtor);

  const recognitionRef = useRef(null);
  const startedAtRef = useRef(null);
  const timerRef = useRef(null);
  const accumulatedFinalRef = useRef('');
  const shouldKeepListeningRef = useRef(false);

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState('');

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    clearTimer();

    if (startedAtRef.current) {
      setElapsedMs(Date.now() - startedAtRef.current);
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, [clearTimer]);

  const startListening = useCallback(
    (seedText = '') => {
      if (!RecognitionCtor) {
        setError('Voice recognition is not supported in this browser. Use Chrome/Edge or type below.');
        return;
      }

      setError('');
      accumulatedFinalRef.current = seedText ? `${seedText.trim()} ` : '';
      setFinalTranscript(seedText.trim());
      setInterimTranscript('');
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      shouldKeepListeningRef.current = true;

      const recognition = new RecognitionCtor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        let interim = '';
        let newlyFinal = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            newlyFinal += `${text.trim()} `;
          } else {
            interim += text;
          }
        }

        if (newlyFinal) {
          accumulatedFinalRef.current = `${accumulatedFinalRef.current}${newlyFinal}`;
          const cleanFinal = accumulatedFinalRef.current.trim();
          setFinalTranscript(cleanFinal);
          onTranscriptChange?.(cleanFinal);
        }

        setInterimTranscript(interim.trim());
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone permission denied. Allow mic access or use the text input below.');
          stopListening();
          return;
        }
        setError(`Speech recognition error: ${event.error}`);
      };

      recognition.onend = () => {
        // Auto-restart while the user still holds/toggles Push-to-Talk active
        if (shouldKeepListeningRef.current) {
          try {
            recognition.start();
          } catch {
            clearTimer();
            setIsListening(false);
          }
        } else {
          clearTimer();
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;

      try {
        recognition.start();
        setIsListening(true);
        clearTimer();
        timerRef.current = setInterval(() => {
          if (startedAtRef.current) {
            setElapsedMs(Date.now() - startedAtRef.current);
          }
        }, 300);
      } catch (err) {
        setError(err.message || 'Could not start microphone recognition.');
        shouldKeepListeningRef.current = false;
        setIsListening(false);
      }
    },
    [RecognitionCtor, lang, onTranscriptChange, stopListening, clearTimer]
  );

  const resetTranscript = useCallback(() => {
    accumulatedFinalRef.current = '';
    startedAtRef.current = null;
    setFinalTranscript('');
    setInterimTranscript('');
    setElapsedMs(0);
    setError('');
  }, []);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      clearTimer();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [clearTimer]);

  const combinedText = `${finalTranscript} ${interimTranscript}`.trim();
  const wordCount = countWords(combinedText);
  const wpm = calculateWpm(wordCount, elapsedMs);
  const fillerAnalysis = analyzeFillers(combinedText);

  return {
    isSupported,
    isListening,
    finalTranscript,
    interimTranscript,
    combinedText,
    elapsedMs,
    wordCount,
    wpm,
    fillerCount: fillerAnalysis.total,
    fillerBreakdown: fillerAnalysis.breakdown,
    error,
    startListening,
    stopListening,
    resetTranscript,
  };
}
