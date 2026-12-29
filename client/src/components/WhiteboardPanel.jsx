import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Eraser,
  Loader2,
  Maximize2,
  Minimize2,
  PenTool,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';

// Keep the drawing board dark in both themes so white/cyan/yellow/red pen colors
// stay high-contrast on screen and in Gemini Vision PNG exports.
const CANVAS_BG = '#090d16';
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 420;

const COLOR_SWATCHES = [
  { name: 'White', value: '#f8fafc' },
  { name: 'Cyan', value: '#22d3ee' },
  { name: 'Yellow', value: '#facc15' },
  { name: 'Red', value: '#f87171' },
];

const BRUSH_SIZES = [
  { label: 'S', size: 2.5 },
  { label: 'M', size: 4.5 },
  { label: 'L', size: 8 },
];

const LANGUAGE_OPTIONS = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
  { value: 'sql', label: 'SQL' },
  { value: 'pseudocode', label: 'Pseudocode' },
];

function paintCanvasBackground(ctx) {
  ctx.fillStyle = CANVAS_BG;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  for (let x = 24; x < CANVAS_WIDTH; x += 24) {
    for (let y = 24; y < CANVAS_HEIGHT; y += 24) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }
}

export default function WhiteboardPanel({
  sessionId,
  trackDomain,
  prompt,
  latestReview = null,
  onReviewComplete,
  onClose,
}) {
  const isTechTrack = trackDomain === 'TECH';
  const [activeTab, setActiveTab] = useState('canvas');
  const [expanded, setExpanded] = useState(false);

  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const undoStackRef = useRef([]);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(COLOR_SWATCHES[0].value);
  const [brushSize, setBrushSize] = useState(BRUSH_SIZES[0].size);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [undoCount, setUndoCount] = useState(0);

  const [language, setLanguage] = useState('javascript');
  const [codeSnippet, setCodeSnippet] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reviewResult, setReviewResult] = useState(latestReview);

  useEffect(() => {
    setReviewResult(latestReview);
  }, [latestReview]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    paintCanvasBackground(ctx);
  }, []);

  const lineNumbers = useMemo(() => {
    const count = Math.max(12, codeSnippet.split('\n').length);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [codeSnippet]);

  const pushUndoSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const snapshot = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    undoStackRef.current = [...undoStackRef.current.slice(-14), snapshot];
    setUndoCount(undoStackRef.current.length);
  }, []);

  function getCanvasCoords(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = event.touches ? event.touches[0].clientX : event.clientX;
    const clientY = event.touches ? event.touches[0].clientY : event.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  }

  function startDraw(event) {
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    pushUndoSnapshot();
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasCoords(event);

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tool === 'eraser' ? CANVAS_BG : color;
    ctx.lineWidth = tool === 'eraser' ? brushSize * 5 : brushSize;
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();

    drawingRef.current = true;
    setHasStrokes(true);
    setError('');
  }

  function moveDraw(event) {
    if (!drawingRef.current) return;
    event.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function endDraw() {
    drawingRef.current = false;
  }

  function handleUndo() {
    const canvas = canvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;
    const prev = undoStackRef.current.pop();
    const ctx = canvas.getContext('2d');
    ctx.putImageData(prev, 0, 0);
    setUndoCount(undoStackRef.current.length);
    if (undoStackRef.current.length === 0) setHasStrokes(false);
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    pushUndoSnapshot();
    const ctx = canvas.getContext('2d');
    paintCanvasBackground(ctx);
    setHasStrokes(false);
    setError('');
  }

  function handleCodeKeyDown(event) {
    if (event.key === 'Tab') {
      event.preventDefault();
      const target = event.target;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${codeSnippet.slice(0, start)}  ${codeSnippet.slice(end)}`;
      setCodeSnippet(next);
      requestAnimationFrame(() => {
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
      });
    }
  }

  async function handleSubmitToPanel() {
    setError('');
    const trimmedCode = codeSnippet.trim();
    const shouldIncludeCanvas = hasStrokes && canvasRef.current;

    if (!shouldIncludeCanvas && !trimmedCode) {
      setError('Draw a diagram on the whiteboard or write code before submitting to the panel.');
      return;
    }

    const imageBase64 = shouldIncludeCanvas
      ? canvasRef.current.toDataURL('image/png')
      : null;

    setSubmitting(true);
    try {
      const data = await api.submitWhiteboard(sessionId, {
        imageBase64,
        codeSnippet: trimmedCode,
        language,
        prompt: prompt || '',
      });
      setReviewResult(data.review);
      onReviewComplete?.(data);
    } catch (err) {
      setError(err.message || 'Could not submit whiteboard to the AI panel.');
    } finally {
      setSubmitting(false);
    }
  }

  const panelContent = (
    <div
      className={`flex flex-col rounded-2xl border border-cyan-300 bg-white shadow-xl transition-colors duration-200 dark:border-cyan-500/35 dark:bg-surface-900 dark:shadow-cyan-950/30 ${
        expanded ? 'max-h-[92vh] w-full max-w-5xl overflow-y-auto p-5 sm:p-6' : 'p-4 sm:p-5'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
            <PenTool className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Multimodal Whiteboard & Code Round
              </h3>
              <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[10px] font-medium text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
                Gemini Vision
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {prompt ||
                (isTechTrack
                  ? 'Draw the system architecture of your main project or write your solution in the Code Editor.'
                  : 'Sketch the requested process flow, circuit, or Iron-Carbon phase diagram with clear labels.')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            title={expanded ? 'Exit expanded modal' : 'Expand to modal'}
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            title="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs + Toolbar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-surface-950">
          <button
            type="button"
            onClick={() => setActiveTab('canvas')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === 'canvas'
                ? 'bg-white text-cyan-700 shadow-sm ring-1 ring-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-200 dark:shadow-none dark:ring-cyan-500/40'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            Whiteboard Canvas
            {hasStrokes && <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === 'code'
                ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:shadow-none dark:ring-indigo-500/40'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Code Editor {isTechTrack ? '' : '(Optional)'}
            {codeSnippet.trim() && <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />}
          </button>
        </div>

        {activeTab === 'canvas' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-surface-950">
              <button
                type="button"
                onClick={() => setTool('pen')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  tool === 'pen'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <PenTool className="h-3 w-3" />
                Pen
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  tool === 'eraser'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Eraser className="h-3 w-3" />
                Eraser
              </button>
            </div>

            {/* Color picker stays high-contrast against dark canvas */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  title={swatch.name}
                  onClick={() => {
                    setColor(swatch.value);
                    setTool('pen');
                  }}
                  style={{ backgroundColor: swatch.value }}
                  className={`h-4 w-4 rounded-full transition ${
                    color === swatch.value && tool === 'pen'
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <div className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-surface-950 sm:flex">
              {BRUSH_SIZES.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setBrushSize(preset.size)}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                    brushSize === preset.size
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white dark:shadow-none'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={undoCount === 0}
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800"
              title="Undo"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-700 transition hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-transparent dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <label htmlFor="wb-lang" className="text-[11px] text-slate-600 dark:text-slate-400">
              Language:
            </label>
            <select
              id="wb-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-200"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-white dark:bg-slate-900">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Intentionally dark canvas surface so bright pen colors always contrast well */}
      <div
        className={`mt-3 overflow-hidden rounded-xl border border-slate-300 bg-[#090d16] dark:border-slate-800 ${
          activeTab === 'canvas' ? 'block' : 'hidden'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
          className={`w-full cursor-crosshair touch-none ${
            expanded ? 'h-[360px] sm:h-[420px]' : 'h-64 sm:h-72'
          }`}
        />
      </div>

      {/* Code Editor (adapts cleanly to Light & Dark mode) */}
      {activeTab === 'code' && (
        <div className="mt-3 flex overflow-hidden rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs dark:border-slate-800 dark:bg-[#090d16]">
          <div
            aria-hidden="true"
            className="select-none border-r border-slate-200 bg-slate-100 px-3 py-3 text-right leading-6 text-slate-400 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-600"
          >
            {lineNumbers.map((num) => (
              <div key={num}>{num}</div>
            ))}
          </div>
          <textarea
            value={codeSnippet}
            onChange={(e) => setCodeSnippet(e.target.value)}
            onKeyDown={handleCodeKeyDown}
            spellCheck={false}
            placeholder={`// Write your ${language} solution or pseudocode here...\n// Press Tab to indent (2 spaces).`}
            className={`w-full resize-none bg-transparent px-4 py-3 leading-6 text-slate-900 placeholder-slate-400 outline-none dark:text-slate-100 dark:placeholder-slate-600 ${
              expanded ? 'min-h-[360px]' : 'min-h-[256px]'
            }`}
          />
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Submit bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {hasStrokes && codeSnippet.trim()
            ? 'Both your whiteboard diagram and code snippet will be inspected by Gemini Vision.'
            : hasStrokes
              ? 'Whiteboard PNG will be inspected directly by Gemini Vision.'
              : codeSnippet.trim()
                ? `Code snippet (${language}) will be reviewed by the panel.`
                : 'Tip: Label boxes/axes clearly before submitting. Board stays dark for high contrast.'}
        </p>

        <button
          type="button"
          disabled={submitting || (!hasStrokes && !codeSnippet.trim())}
          onClick={handleSubmitToPanel}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Inspecting Diagram / Code...
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" />
              Submit to Panel
            </>
          )}
        </button>
      </div>

      {/* Latest Gemini Vision critique card */}
      {reviewResult && (
        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-500/25 dark:bg-indigo-500/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Panel Vision Feedback
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {reviewResult.speaker}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {reviewResult.visualCritique}
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {Array.isArray(reviewResult.strengths) && reviewResult.strengths.length > 0 && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Strengths
                </p>
                <ul className="mt-1 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {reviewResult.strengths.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(reviewResult.gaps) && reviewResult.gaps.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Gaps / Flaws Spotted
                </p>
                <ul className="mt-1 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {reviewResult.gaps.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {reviewResult.followUpQuestion && (
            <div className="mt-3 rounded-lg border border-cyan-200 bg-white px-3 py-2 text-xs text-cyan-900 dark:border-cyan-500/25 dark:bg-surface-950/80 dark:text-cyan-100">
              <span className="mr-1.5 font-semibold text-cyan-700 dark:text-cyan-300">
                Follow-up:
              </span>
              {reviewResult.followUpQuestion}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm dark:bg-black/75">
        {panelContent}
      </div>
    );
  }

  return panelContent;
}
