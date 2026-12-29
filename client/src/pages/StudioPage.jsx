import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PenTool,
  Play,
  Send,
  Sparkles,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import DomainBadge from '../components/DomainBadge.jsx';
import WhiteboardPanel from '../components/WhiteboardPanel.jsx';
import { ttsService } from '../services/ttsService.js';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js';
import { useLocalRecorder } from '../hooks/useLocalRecorder.js';
import { analyzeFillers, getPaceFeedback } from '../utils/speechAnalytics.js';

const PHASE_STEPS = [
  { key: 'INTRO', label: 'Intro' },
  { key: 'RESUME_GRILL', label: 'Resume Grill' },
  { key: 'CORE_TECHNICAL', label: 'Core Tech' },
  { key: 'WHITEBOARD_OR_CODE', label: 'Whiteboard' },
  { key: 'HR_WRAPUP', label: 'HR Wrap-up' },
  { key: 'COMPLETED', label: 'Done' },
];

const SPEAKER_META = {
  TECH_LEAD: {
    label: 'Technical Lead',
    gradient: 'from-indigo-500 to-violet-500',
    ring: 'border-indigo-500 ring-2 ring-indigo-500/40 shadow-lg shadow-indigo-500/20 dark:border-indigo-400 dark:ring-indigo-500/60',
    badge:
      'text-indigo-700 border-indigo-200 bg-indigo-50 dark:text-indigo-300 dark:border-indigo-500/30 dark:bg-indigo-500/10',
    text: 'text-indigo-700 dark:text-indigo-300',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
  },
  DOMAIN_EXPERT: {
    label: 'Domain Expert',
    gradient: 'from-cyan-500 to-blue-500',
    ring: 'border-cyan-500 ring-2 ring-cyan-500/40 shadow-lg shadow-cyan-500/20 dark:border-cyan-400 dark:ring-cyan-500/60',
    badge:
      'text-cyan-700 border-cyan-200 bg-cyan-50 dark:text-cyan-300 dark:border-cyan-500/30 dark:bg-cyan-500/10',
    text: 'text-cyan-700 dark:text-cyan-300',
    dot: 'bg-cyan-500 dark:bg-cyan-400',
  },
  HR_MANAGER: {
    label: 'HR Manager',
    gradient: 'from-emerald-500 to-teal-500',
    ring: 'border-emerald-500 ring-2 ring-emerald-500/40 shadow-lg shadow-emerald-500/20 dark:border-emerald-400 dark:ring-emerald-500/60',
    badge:
      'text-emerald-700 border-emerald-200 bg-emerald-50 dark:text-emerald-300 dark:border-emerald-500/30 dark:bg-emerald-500/10',
    text: 'text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
};

const SPEAKER_ORDER = ['TECH_LEAD', 'DOMAIN_EXPERT', 'HR_MANAGER'];

function getInitials(name) {
  return (name || 'AI')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function formatTimer(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function mapPanelMembers(track) {
  const raw = Array.isArray(track?.systemContextJson?.panelMembers)
    ? track.systemContextJson.panelMembers
    : [];

  return SPEAKER_ORDER.map((key, idx) => {
    const match = raw.find((m) => (m.id || '').toUpperCase() === key) || raw[idx] || {};
    return {
      key,
      name: match.name || SPEAKER_META[key].label,
      role: match.role || SPEAKER_META[key].label,
      focus: match.focus || '',
      temperament: match.temperament || '',
    };
  });
}

export default function StudioPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [session, setSession] = useState(null);
  const [turns, setTurns] = useState([]);
  const [currentPhase, setCurrentPhase] = useState('INTRO');
  const [critiques, setCritiques] = useState([]);
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [speakingSpeaker, setSpeakingSpeaker] = useState(null);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [whiteboardPrompt, setWhiteboardPrompt] = useState(null);
  const [latestWhiteboardReview, setLatestWhiteboardReview] = useState(null);
  const [sidebarTab, setSidebarTab] = useState('transcript');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [turnError, setTurnError] = useState('');
  const [draftText, setDraftText] = useState('');
  const [ttsMuted, setTtsMuted] = useState(false);

  const videoRef = useRef(null);
  const [videoStream, setVideoStream] = useState(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const transcriptEndRef = useRef(null);

  const speech = useSpeechRecognition({
    lang: 'en-IN',
    onTranscriptChange: (nextText) => setDraftText(nextText),
  });

  const recorder = useLocalRecorder(videoStream);

  const panelMembers = useMemo(() => mapPanelMembers(session?.track), [session?.track]);

  const panelNameByKey = useMemo(() => {
    const map = {};
    for (const m of panelMembers) map[m.key] = m;
    return map;
  }, [panelMembers]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    api
      .getSession(sessionId)
      .then((data) => {
        if (!active) return;
        const s = data.session;
        const report = s.reportJson && typeof s.reportJson === 'object' ? s.reportJson : {};
        setSession(s);
        setTurns(Array.isArray(s.turns) ? s.turns : []);
        setCurrentPhase(
          s.status === 'COMPLETED' ? 'COMPLETED' : report.currentPhase || 'INTRO'
        );
        setCritiques(Array.isArray(report.critiques) ? report.critiques : []);
        setActiveSpeaker(report.lastSpeaker || null);
        if (report.whiteboardPrompt) setWhiteboardPrompt(report.whiteboardPrompt);
        if (Array.isArray(report.whiteboardReviews) && report.whiteboardReviews.length > 0) {
          setLatestWhiteboardReview(report.whiteboardReviews[report.whiteboardReviews.length - 1]);
        }
        if (report.triggerWhiteboard && s.status !== 'COMPLETED') setWhiteboardOpen(true);
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'Unable to load interview session.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      ttsService.stop();
    };
  }, [sessionId]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = videoStream || null;
  }, [videoStream]);

  useEffect(() => {
    return () => {
      if (videoStream) videoStream.getTracks().forEach((track) => track.stop());
    };
  }, [videoStream]);

  const toggleCamera = useCallback(async () => {
    setCameraError('');
    if (cameraOn && videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
      setVideoStream(null);
      setCameraOn(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
        audio: false,
      });
      setVideoStream(stream);
      setCameraOn(true);
    } catch {
      setCameraError('Camera access denied. You can still complete the interview with audio/text.');
    }
  }, [cameraOn, videoStream]);

  const toggleMuteTts = useCallback(() => {
    setTtsMuted((prev) => {
      const next = !prev;
      ttsService.setMuted(next);
      if (next) setSpeakingSpeaker(null);
      return next;
    });
  }, []);

  const speakTurn = useCallback((text, speakerKey) => {
    setActiveSpeaker(speakerKey);
    if (ttsService.isMuted()) {
      setSpeakingSpeaker(null);
      return;
    }
    ttsService.speak(text, speakerKey, {
      onStart: () => setSpeakingSpeaker(speakerKey),
      onEnd: () => setSpeakingSpeaker(null),
      onError: () => setSpeakingSpeaker(null),
    });
  }, []);

  const handleBeginInterview = useCallback(async () => {
    setTurnError('');
    setSubmitting(true);
    try {
      const data = await api.sendInterviewTurn(sessionId, {
        startSession: true,
        currentPhase: 'INTRO',
      });

      if (data.aiTurn) setTurns((prev) => [...prev, data.aiTurn]);
      setSession((prev) => (prev ? { ...prev, status: data.sessionState.status } : prev));
      setCurrentPhase(data.sessionState.currentPhase);
      setCritiques(data.sessionState.critiques || []);
      if (data.decision?.speechText) {
        speakTurn(data.decision.speechText, data.decision.nextSpeaker);
      }
    } catch (err) {
      setTurnError(err.message || 'Failed to start the AI panel.');
    } finally {
      setSubmitting(false);
    }
  }, [sessionId, speakTurn]);

  const handleSendAnswer = useCallback(async () => {
    if (speech.isListening) speech.stopListening();

    const combinedAnswer = (speech.isListening ? speech.combinedText : draftText).trim();
    if (!combinedAnswer) {
      setTurnError('Please speak with Push-to-Talk or type your answer before sending.');
      return;
    }

    const fillerStats = analyzeFillers(combinedAnswer);
    const computedWpm = speech.elapsedMs > 0 && speech.wpm > 0 ? speech.wpm : null;

    setTurnError('');
    setSubmitting(true);

    try {
      const data = await api.sendInterviewTurn(sessionId, {
        userTranscript: combinedAnswer,
        wpm: computedWpm,
        fillerCount: fillerStats.total,
        currentPhase,
      });

      setTurns((prev) => [
        ...prev,
        ...(data.userTurn ? [data.userTurn] : []),
        ...(data.aiTurn ? [data.aiTurn] : []),
      ]);
      setSession((prev) => (prev ? { ...prev, status: data.sessionState.status } : prev));
      setCurrentPhase(data.sessionState.currentPhase);
      setCritiques(data.sessionState.critiques || []);

      if (data.decision?.triggerWhiteboard) {
        setWhiteboardPrompt(data.decision.whiteboardPrompt);
        setWhiteboardOpen(true);
      }

      setDraftText('');
      speech.resetTranscript();

      if (data.decision?.speechText) {
        speakTurn(data.decision.speechText, data.decision.nextSpeaker);
      }

      if (data.decision?.nextPhase === 'COMPLETED' && recorder.isRecording) {
        recorder.stopRecording();
      }
    } catch (err) {
      setTurnError(err.message || 'Could not process your interview turn.');
    } finally {
      setSubmitting(false);
    }
  }, [sessionId, currentPhase, draftText, speech, speakTurn, recorder]);

  const handleWhiteboardReviewComplete = useCallback(
    (data) => {
      setTurns((prev) => [
        ...prev,
        ...(data.userTurn ? [data.userTurn] : []),
        ...(data.aiTurn ? [data.aiTurn] : []),
      ]);
      if (data.sessionState) {
        setSession((prev) => (prev ? { ...prev, status: data.sessionState.status } : prev));
        setCritiques(data.sessionState.critiques || []);
      }
      if (data.review) {
        setLatestWhiteboardReview(data.review);
        if (data.review.speechText) {
          speakTurn(data.review.speechText, data.review.speaker);
        }
      }
    },
    [speakTurn]
  );

  function handlePushToTalk() {
    if (speech.isListening) {
      const snapshot = speech.combinedText.trim();
      speech.stopListening();
      if (snapshot) setDraftText(snapshot);
    } else {
      ttsService.stop();
      setSpeakingSpeaker(null);
      speech.startListening(draftText);
    }
  }

  const liveCaption = speech.isListening ? speech.combinedText : draftText;
  const liveFillers = useMemo(() => analyzeFillers(liveCaption), [liveCaption]);
  const liveWpm = speech.wpm;
  const pace = getPaceFeedback(liveWpm);

  const sessionStats = useMemo(() => {
    const candidateTurns = turns.filter((t) => t.speaker === 'CANDIDATE');
    const wpmValues = candidateTurns
      .map((t) => t.wpm)
      .filter((v) => typeof v === 'number' && v > 0);
    const avgWpm = wpmValues.length
      ? Math.round(wpmValues.reduce((sum, v) => sum + v, 0) / wpmValues.length)
      : null;
    const totalFillers = candidateTurns.reduce((sum, t) => sum + (t.fillerCount || 0), 0);
    return {
      totalTurns: turns.length,
      candidateTurns: candidateTurns.length,
      avgWpm,
      totalFillers,
    };
  }, [turns]);

  const currentPhaseIdx = PHASE_STEPS.findIndex((p) => p.key === currentPhase);
  const isCompleted = currentPhase === 'COMPLETED' || session?.status === 'COMPLETED';
  const latestAiTurn = [...turns].reverse().find((t) => t.speaker !== 'CANDIDATE');

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          <span>Loading Live Interview Studio...</span>
        </div>
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="panel-card p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500 dark:text-rose-400" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Session unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {loadError || 'Interview session not found.'}
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1440px] flex-col px-4 py-5 sm:px-6 lg:px-8">
      {/* Top Bar + Phase State Machine Stepper */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 dark:border-slate-800 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                {session.track?.title}
              </h1>
              {session.track?.domain && <DomainBadge domain={session.track.domain} />}
              {recorder.isRecording && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                  REC {formatTimer(recorder.elapsedSeconds)}
                </span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
              Session {session.id} • TTS: {ttsService.getProviderName()}
            </p>
          </div>
        </div>

        {/* Phase stepper */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PHASE_STEPS.map((step, idx) => {
            const isDone = idx < currentPhaseIdx || isCompleted;
            const isCurrent = step.key === currentPhase && !isCompleted;
            return (
              <div
                key={step.key}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  isCurrent
                    ? 'border-indigo-400 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500/20 dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-indigo-500/30'
                    : isDone
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-surface-900/70'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Circle
                    className={`h-2.5 w-2.5 ${
                      isCurrent ? 'fill-indigo-500 text-indigo-500 dark:fill-indigo-400 dark:text-indigo-400' : ''
                    }`}
                  />
                )}
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Layout */}
      <div className="mt-5 grid flex-1 gap-5 xl:grid-cols-12">
        {/* Left: Video Call Grid + Whiteboard + Speech Composer */}
        <div className="flex flex-col gap-5 xl:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2">
            {panelMembers.map((member) => {
              const meta = SPEAKER_META[member.key];
              const isSpeaking = speakingSpeaker === member.key;
              const isActive = activeSpeaker === member.key;

              return (
                <div
                  key={member.key}
                  className={`relative flex min-h-[188px] flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-sm transition-all duration-300 dark:bg-surface-900/90 dark:shadow-none ${
                    isSpeaking
                      ? meta.ring
                      : isActive
                        ? 'border-slate-400 shadow-md dark:border-slate-600'
                        : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.gradient} text-sm font-bold text-white shadow-lg ${
                          isSpeaking ? 'scale-105 ring-2 ring-white/50' : ''
                        } transition`}
                      >
                        {getInitials(member.name)}
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {member.name}
                        </h2>
                        <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                          {member.role}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badge}`}
                    >
                      {isSpeaking ? (
                        <>
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                          Speaking
                        </>
                      ) : isActive ? (
                        'Last Speaker'
                      ) : (
                        'Listening'
                      )}
                    </span>
                  </div>

                  <p className="relative mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {member.focus}
                  </p>

                  <div className="relative mt-4 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800/80">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                      {member.key.replace('_', ' ')}
                    </span>
                    <div className="flex h-4 items-end gap-0.5">
                      {[0.4, 0.9, 0.6, 1, 0.5].map((h, i) => (
                        <span
                          key={i}
                          style={{ height: isSpeaking ? `${h * 100}%` : '22%' }}
                          className={`w-1 rounded-full transition-all duration-200 ${
                            isSpeaking
                              ? `${meta.dot} animate-pulse`
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Candidate Live Webcam Tile */}
            <div className="relative flex min-h-[188px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-surface-950">
              {cameraOn && videoStream ? (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full -scale-x-100 object-cover"
                />
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center p-5 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-500 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-400">
                    <VideoOff className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-200">
                    {user?.name || 'Candidate'}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-500">
                    {cameraError || 'Camera is off — click below to preview'}
                  </p>
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:text-white"
                  >
                    <Video className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    Enable Webcam
                  </button>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      speech.isListening ? 'animate-pulse bg-emerald-400' : 'bg-slate-400'
                    }`}
                  />
                  <span className="text-xs font-medium text-white">
                    You ({user?.branch?.split(' ')[0] || 'Candidate'})
                  </span>
                </div>
                {speech.isListening && (
                  <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-medium text-emerald-200 ring-1 ring-emerald-400/50">
                    Mic Live
                  </span>
                )}
              </div>
            </div>
          </div>

          {whiteboardOpen && (
            <WhiteboardPanel
              sessionId={sessionId}
              trackDomain={session.track?.domain}
              prompt={whiteboardPrompt}
              latestReview={latestWhiteboardReview}
              onReviewComplete={handleWhiteboardReviewComplete}
              onClose={() => setWhiteboardOpen(false)}
            />
          )}

          {latestAiTurn && (
            <div className="panel-card px-5 py-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                  {panelNameByKey[latestAiTurn.speaker]?.name || latestAiTurn.speaker} (
                  {panelNameByKey[latestAiTurn.speaker]?.role || 'Panelist'})
                </span>
                <button
                  type="button"
                  onClick={() => speakTurn(latestAiTurn.transcript, latestAiTurn.speaker)}
                  className="inline-flex items-center gap-1 text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Replay
                </button>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                “{latestAiTurn.transcript}”
              </p>
            </div>
          )}

          {isCompleted ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-5 w-5" />
                    Interview Completed
                  </div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    Your full transcript and AI coach notes are saved in PostgreSQL.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3 text-xs">
                    <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-surface-950/80 dark:text-slate-200">
                      Answers: <strong>{sessionStats.candidateTurns}</strong>
                    </span>
                    <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-surface-950/80 dark:text-slate-200">
                      Avg Pace:{' '}
                      <strong>{sessionStats.avgWpm ? `${sessionStats.avgWpm} WPM` : 'N/A'}</strong>
                    </span>
                    <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-surface-950/80 dark:text-slate-200">
                      Total Fillers: <strong>{sessionStats.totalFillers}</strong>
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/report/${session.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    View Scored Report Card
                  </Link>
                  {recorder.hasRecording && (
                    <button
                      type="button"
                      onClick={() => recorder.downloadRecording(`paneliq-${session.id}.webm`)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                    >
                      <Download className="h-4 w-4" />
                      Download Recording ({recorder.recordingSizeMb} MB)
                    </button>
                  )}
                  <Link
                    to="/dashboard"
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-surface-900 dark:text-white dark:hover:bg-surface-850"
                  >
                    Back to Dashboard
                  </Link>
                </div>
              </div>
            </div>
          ) : turns.length === 0 ? (
            <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-cyan-50 p-6 shadow-sm dark:border-indigo-500/30 dark:from-indigo-500/10 dark:via-surface-900 dark:to-cyan-500/10 dark:shadow-none">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Ready to face the panel?
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    The 3 panelists will open in{' '}
                    <code className="font-mono text-indigo-700 dark:text-indigo-300">INTRO</code>,
                    then grill your resume, test core fundamentals, trigger the whiteboard, and wrap
                    with HR.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleBeginInterview}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Connecting Panel...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Start Live Panel
                    </>
                  )}
                </button>
              </div>
              {turnError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
                  <span>{turnError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="panel-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${pace.tone}`}
                  >
                    WPM: <strong>{liveWpm || 0}</strong> • {pace.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      liveFillers.total >= 4
                        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                        : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-300'
                    }`}
                  >
                    Fillers: <strong>{liveFillers.total}</strong>
                  </span>
                  {Object.entries(liveFillers.breakdown)
                    .filter(([, count]) => count > 0)
                    .map(([word, count]) => (
                      <span
                        key={word}
                        className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[10px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                      >
                        "{word}" ×{count}
                      </span>
                    ))}
                </div>
              </div>

              {speech.isListening && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/[0.06] dark:text-emerald-100">
                  <span className="mr-2 font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Live Caption
                  </span>
                  {speech.finalTranscript}{' '}
                  <span className="italic text-emerald-700/80 dark:text-emerald-300/80">
                    {speech.interimTranscript}
                  </span>
                  {!speech.combinedText && (
                    <span className="text-emerald-700/70 dark:text-emerald-300/60">
                      Listening — start speaking clearly...
                    </span>
                  )}
                </div>
              )}

              <div className="mt-3">
                <textarea
                  rows={3}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleSendAnswer();
                    }
                  }}
                  placeholder={
                    speech.isSupported
                      ? 'Use Push-to-Talk below or type/edit your response here (Ctrl+Enter to send)...'
                      : 'Web Speech API not supported in this browser — type your response here (Ctrl+Enter to send)...'
                  }
                  className="w-full resize-none rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-surface-950 dark:text-white dark:placeholder-slate-500 dark:focus:bg-surface-950"
                />
              </div>

              {(turnError || speech.error) && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
                  <span>{turnError || speech.error}</span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={!speech.isSupported || submitting}
                  onClick={handlePushToTalk}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    speech.isListening
                      ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/25 hover:bg-rose-500'
                      : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25'
                  }`}
                >
                  {speech.isListening ? (
                    <>
                      <Square className="h-4 w-4 fill-current" />
                      Stop Speaking ({formatTimer(Math.floor(speech.elapsedMs / 1000))})
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      Push to Talk
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={submitting || (!draftText.trim() && !speech.combinedText.trim())}
                  onClick={handleSendAnswer}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Panel Deliberating...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send Answer
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar: Live Transcript & Internal AI Critiques */}
        <aside className="panel-card flex h-full min-h-[480px] flex-col p-4 xl:col-span-4 xl:max-h-[calc(100vh-9.5rem)]">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-surface-950">
              <button
                type="button"
                onClick={() => setSidebarTab('transcript')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  sidebarTab === 'transcript'
                    ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Transcript ({turns.length})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('critique')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  sidebarTab === 'critique'
                    ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Coach ({critiques.length})
              </button>
            </div>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto pr-1">
            {sidebarTab === 'transcript' ? (
              turns.length === 0 ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-surface-950/50">
                  <MessageSquare className="h-8 w-8 text-slate-400 dark:text-slate-600" />
                  <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                    No turns yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Click <strong>Start Live Panel</strong> to begin the real 3-member Gemini
                    interview.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {turns.map((turn) => {
                    const isCandidate = turn.speaker === 'CANDIDATE';
                    const meta = SPEAKER_META[turn.speaker];
                    const name = isCandidate
                      ? 'You'
                      : panelNameByKey[turn.speaker]?.name || turn.speaker;

                    return (
                      <div
                        key={turn.id}
                        className={`rounded-xl border p-3.5 ${
                          isCandidate
                            ? 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-surface-850/90'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-950/90'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-semibold ${
                              isCandidate
                                ? 'text-slate-900 dark:text-white'
                                : meta?.text || 'text-indigo-700 dark:text-indigo-300'
                            }`}
                          >
                            {name}
                          </span>
                          <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500">
                            {turn.wpm != null && <span>{Math.round(turn.wpm)} WPM</span>}
                            {turn.fillerCount != null && <span>• {turn.fillerCount} fillers</span>}
                            {turn.whiteboardImageBase64 && (
                              <span className="text-cyan-600 dark:text-cyan-400">• sketch</span>
                            )}
                          </div>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {turn.transcript}
                        </p>
                        {turn.whiteboardImageBase64 && (
                          <img
                            src={turn.whiteboardImageBase64}
                            alt="Submitted whiteboard diagram"
                            className="mt-2.5 max-h-36 w-full rounded-lg border border-slate-300 bg-[#090d16] object-contain dark:border-slate-700"
                          />
                        )}
                      </div>
                    );
                  })}
                  <div ref={transcriptEndRef} />
                </div>
              )
            ) : critiques.length === 0 ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-surface-950/50">
                <Sparkles className="h-8 w-8 text-slate-400 dark:text-slate-600" />
                <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                  No coach notes yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Gemini writes private <code className="font-mono">internalCritique</code> feedback
                  after every answer.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {critiques.map((item, idx) => (
                  <div
                    key={`${item.createdAt || idx}-${idx}`}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-500/20 dark:bg-indigo-500/[0.06]"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      <span>{item.phase}</span>
                      <span className="text-slate-500">{item.speaker}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {item.note}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 text-[11px] dark:border-slate-800">
            <FileText
              className={`h-3.5 w-3.5 ${
                user?.hasResume ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            />
            {user?.hasResume ? (
              <span className="truncate text-slate-600 dark:text-slate-400">
                Resume grounded:{' '}
                <span className="font-medium text-slate-900 dark:text-slate-200">
                  {user.resumeFileName}
                </span>
              </span>
            ) : (
              <span className="text-amber-700 dark:text-amber-300">
                No resume attached —{' '}
                <Link to="/dashboard" className="underline">
                  upload PDF
                </Link>
              </span>
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Controls Dock */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition-colors duration-200 dark:border-slate-800 dark:bg-surface-900/95 dark:shadow-none">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleCamera}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              cameraOn
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            {cameraOn ? 'Camera On' : 'Camera Off'}
          </button>

          <button
            type="button"
            onClick={toggleMuteTts}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              ttsMuted
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {ttsMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {ttsMuted ? 'Panel Muted' : 'Panel Voice On'}
          </button>

          <button
            type="button"
            onClick={() => setWhiteboardOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              whiteboardOpen
                ? 'border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-500/40 dark:bg-cyan-500/15 dark:text-cyan-200'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <PenTool className="h-4 w-4" />
            Whiteboard
          </button>

          <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-surface-950 dark:text-slate-400 sm:flex">
            {speech.isSupported ? (
              <>
                <Mic className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>STT Ready (en-IN)</span>
              </>
            ) : (
              <>
                <MicOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Text Mode</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {recorder.error && (
            <span className="text-[11px] text-rose-600 dark:text-rose-300">{recorder.error}</span>
          )}

          {recorder.isRecording ? (
            <button
              type="button"
              onClick={recorder.stopRecording}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/50 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop Rec ({formatTimer(recorder.elapsedSeconds)})
            </button>
          ) : (
            <button
              type="button"
              disabled={!recorder.isSupported}
              onClick={recorder.startRecording}
              title="Records locally in your browser via MediaRecorder — never uploaded to our server"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:border-rose-400 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-200 dark:hover:border-rose-500/50 dark:hover:text-white disabled:opacity-40"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Record Locally
            </button>
          )}

          {recorder.hasRecording && !recorder.isRecording && (
            <button
              type="button"
              onClick={() => recorder.downloadRecording(`paneliq-${session.id}.webm`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              Download .webm ({recorder.recordingSizeMb} MB)
            </button>
          )}

          {sessionStats.candidateTurns > 0 && !isCompleted && (
            <button
              type="button"
              onClick={() => navigate(`/report/${session.id}`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Finish & Evaluate
            </button>
          )}

          <Link
            to="/dashboard"
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            Exit
          </Link>
        </div>
      </div>
    </div>
  );
}
