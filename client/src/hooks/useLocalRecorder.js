import { useCallback, useEffect, useRef, useState } from 'react';

function selectSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

/**
 * Zero-cost local browser recording via MediaRecorder.
 * Recordings stay strictly in browser memory and download directly as `.webm`
 * without ever uploading media files to the server.
 */
export function useLocalRecorder(videoStream) {
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const ownsAudioStreamRef = useRef(null);

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [blobUrl, setBlobUrl] = useState('');
  const [recordingSizeMb, setRecordingSizeMb] = useState(0);
  const [error, setError] = useState('');

  const isSupported = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearRecording = useCallback(() => {
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
    }
    setBlobUrl('');
    setRecordingSizeMb(0);
    setElapsedSeconds(0);
    chunksRef.current = [];
  }, [blobUrl]);

  const startRecording = useCallback(async () => {
    if (!isSupported) {
      setError('Local recording (MediaRecorder) is not supported in this browser.');
      return;
    }

    setError('');
    clearRecording();

    try {
      const tracks = [];

      if (videoStream) {
        videoStream.getVideoTracks().forEach((track) => tracks.push(track));
      }

      // Attach microphone audio for complete interview playback
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        ownsAudioStreamRef.current = audioStream;
        audioStream.getAudioTracks().forEach((track) => tracks.push(track));
      } catch {
        // Proceed with video-only if mic isn't available
      }

      if (tracks.length === 0) {
        setError('Enable your camera or microphone before starting local recording.');
        return;
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = selectSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType })
        : new MediaRecorder(combinedStream);

      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalType = mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        const url = URL.createObjectURL(blob);
        setBlobUrl(url);
        setRecordingSizeMb(Number((blob.size / (1024 * 1024)).toFixed(2)));
        setIsRecording(false);
        clearTimer();

        if (ownsAudioStreamRef.current) {
          ownsAudioStreamRef.current.getTracks().forEach((t) => t.stop());
          ownsAudioStreamRef.current = null;
        }
      };

      recorder.onerror = (event) => {
        setError(event.error?.message || 'Recording error occurred.');
        setIsRecording(false);
        clearTimer();
      };

      recorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      setError(err.message || 'Could not start local recording.');
    }
  }, [isSupported, videoStream, clearRecording, clearTimer]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  const downloadRecording = useCallback(
    (filename = `paneliq-interview-${Date.now()}.webm`) => {
      if (!blobUrl) return;
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    },
    [blobUrl]
  );

  useEffect(() => {
    return () => {
      clearTimer();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
      if (ownsAudioStreamRef.current) {
        ownsAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl, clearTimer]);

  return {
    isSupported,
    isRecording,
    elapsedSeconds,
    hasRecording: Boolean(blobUrl),
    recordingSizeMb,
    error,
    startRecording,
    stopRecording,
    downloadRecording,
    clearRecording,
  };
}
