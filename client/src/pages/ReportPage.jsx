import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import DomainBadge from '../components/DomainBadge.jsx';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip);

const RUBRIC_LABELS = [
  { key: 'technicalDepth', label: 'Technical Depth' },
  { key: 'communication', label: 'Communication' },
  { key: 'problemSolving', label: 'Problem Solving' },
  { key: 'resumeAuthenticity', label: 'Resume Authenticity' },
  { key: 'confidence', label: 'Confidence' },
];

function scoreTone(score) {
  if (score >= 80)
    return {
      text: 'text-emerald-700 dark:text-emerald-300',
      bar: 'bg-emerald-500 dark:bg-emerald-400',
      ring: 'border-emerald-300 bg-emerald-50 dark:border-emerald-400/50 dark:bg-emerald-500/10',
    };
  if (score >= 60)
    return {
      text: 'text-indigo-700 dark:text-indigo-300',
      bar: 'bg-indigo-500 dark:bg-indigo-400',
      ring: 'border-indigo-300 bg-indigo-50 dark:border-indigo-400/50 dark:bg-indigo-500/10',
    };
  if (score >= 40)
    return {
      text: 'text-amber-700 dark:text-amber-300',
      bar: 'bg-amber-500 dark:bg-amber-400',
      ring: 'border-amber-300 bg-amber-50 dark:border-amber-400/50 dark:bg-amber-500/10',
    };
  return {
    text: 'text-rose-700 dark:text-rose-300',
    bar: 'bg-rose-500 dark:bg-rose-400',
    ring: 'border-rose-300 bg-rose-50 dark:border-rose-400/50 dark:bg-rose-500/10',
  };
}

export default function ReportPage() {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const { isDark } = useTheme();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getSession(sessionId);
      setSession(data.session);
    } catch (err) {
      setError(err.message || 'Unable to load evaluation report.');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  async function handleGenerate(force = false) {
    setError('');
    setGenerating(true);
    try {
      const data = await api.completeInterview(sessionId, force);
      setSession(data.session);
    } catch (err) {
      setError(err.message || 'Could not generate evaluation report.');
    } finally {
      setGenerating(false);
    }
  }

  const report =
    session?.reportJson && typeof session.reportJson === 'object' ? session.reportJson : {};
  const evaluation = report.evaluation || null;
  const telemetry = report.telemetry || null;
  const overallScore = evaluation?.overallScore ?? session?.overallScore ?? null;
  const tone = scoreTone(overallScore ?? 0);

  const radarData = useMemo(() => {
    const scores = evaluation?.scores || {};
    return {
      labels: RUBRIC_LABELS.map((item) => item.label),
      datasets: [
        {
          label: 'Rubric Score',
          data: RUBRIC_LABELS.map((item) => scores[item.key] ?? 0),
          backgroundColor: isDark ? 'rgba(99, 102, 241, 0.22)' : 'rgba(79, 70, 229, 0.16)',
          borderColor: isDark ? '#818cf8' : '#4f46e5',
          pointBackgroundColor: isDark ? '#22d3ee' : '#0891b2',
          pointBorderColor: isDark ? '#0f172a' : '#ffffff',
          borderWidth: 2,
        },
      ],
    };
  }, [evaluation, isDark]);

  const radarOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: { display: false, stepSize: 25 },
          grid: {
            color: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.12)',
          },
          angleLines: {
            color: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.12)',
          },
          pointLabels: {
            color: isDark ? '#cbd5e1' : '#334155',
            font: { size: 11 },
          },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#0f172a' : '#ffffff',
          borderColor: isDark ? '#334155' : '#cbd5e1',
          borderWidth: 1,
          titleColor: isDark ? '#f8fafc' : '#0f172a',
          bodyColor: isDark ? '#cbd5e1' : '#334155',
        },
      },
    }),
    [isDark]
  );

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          <span>Loading Evaluation Report...</span>
        </div>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="panel-card p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500 dark:text-rose-400" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Report unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{error}</p>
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
    <div className="report-print-root mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Action Bar */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-850"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {evaluation && (
            <>
              <button
                type="button"
                disabled={generating}
                onClick={() => handleGenerate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-300 dark:hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
                Re-evaluate
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                <Printer className="h-4 w-4" />
                Download / Print PDF
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="no-print mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Report Header */}
      <div className="print-card panel-card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                PanelIQ Evaluation Report
              </span>
              {session?.track?.domain && <DomainBadge domain={session.track.domain} />}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl print:text-slate-900">
              {session?.track?.title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 print:text-slate-600">
              Candidate:{' '}
              <strong className="text-slate-900 dark:text-slate-200 print:text-slate-900">
                {user?.name}
              </strong>{' '}
              ({user?.branch}) •{' '}
              {new Date(session?.createdAt).toLocaleDateString('en-IN', {
                dateStyle: 'medium',
              })}
            </p>
            {evaluation?.summaryVerdict && (
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-700 dark:text-slate-300 print:text-slate-700">
                {evaluation.summaryVerdict}
              </p>
            )}
          </div>

          {overallScore != null && (
            <div
              className={`flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-2xl border-2 ${tone.ring}`}
            >
              <span className={`text-4xl font-extrabold ${tone.text}`}>
                {Math.round(overallScore)}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                / 100 Score
              </span>
            </div>
          )}
        </div>

        {/* Speech Telemetry Strip */}
        {telemetry && (
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-200 pt-5 dark:border-slate-800 sm:grid-cols-4 print:border-slate-300">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950/70 print:border-slate-300 print:bg-slate-50">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Avg Pace</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white print:text-slate-900">
                {telemetry.avgWpm ? `${telemetry.avgWpm} WPM` : 'N/A'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950/70 print:border-slate-300 print:bg-slate-50">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Filler Rate</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white print:text-slate-900">
                {telemetry.fillerRatePer100Words ?? 0} / 100w
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950/70 print:border-slate-300 print:bg-slate-50">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Total Fillers</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white print:text-slate-900">
                {telemetry.totalFillers ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950/70 print:border-slate-300 print:bg-slate-50">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Answers</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white print:text-slate-900">
                {telemetry.candidateTurnCount ?? 0}
              </p>
            </div>
          </div>
        )}
      </div>

      {!evaluation ? (
        <div className="no-print panel-card mt-6 p-8 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Generate Your Scored Rubric
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Gemini will evaluate all persisted turns, speech pacing, filler rate, and internal panel
            critiques into a 0–100 placement report card.
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={() => handleGenerate(false)}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Evaluating Transcript...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Evaluation Report
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="print-card panel-card p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-slate-900">
                5-Axis Placement Rubric
              </h2>
              <div className="mt-5 space-y-4">
                {RUBRIC_LABELS.map(({ key, label }) => {
                  const val = evaluation.scores?.[key] ?? 0;
                  const barTone = scoreTone(val);
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300 print:text-slate-700">
                          {label}
                        </span>
                        <span className={`font-bold ${barTone.text}`}>{val} / 100</span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 print:bg-slate-200">
                        <div
                          className={`h-full rounded-full ${barTone.bar}`}
                          style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="print-card panel-card p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-slate-900">
                Competency Radar
              </h2>
              <div className="mt-3 h-64">
                <Radar data={radarData} options={radarOptions} />
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="print-card panel-card p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-emerald-700 dark:text-emerald-300 print:text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                Top 3 Strengths
              </h2>
              <ul className="mt-4 space-y-3">
                {(evaluation.strengths || []).map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm leading-relaxed text-slate-800 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06] dark:text-slate-200 print:border-emerald-300 print:bg-emerald-50 print:text-slate-800"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-200 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="print-card panel-card p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-rose-700 dark:text-rose-300 print:text-rose-700">
                <AlertTriangle className="h-5 w-5" />
                3 Red Flags (With Exact Quotes)
              </h2>
              <ul className="mt-4 space-y-3">
                {(evaluation.redFlags || []).map((flag, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 dark:border-rose-500/20 dark:bg-rose-500/[0.06] print:border-rose-300 print:bg-rose-50"
                  >
                    <p className="text-sm font-medium text-rose-900 dark:text-rose-100 print:text-slate-900">
                      {idx + 1}. {flag.issue}
                    </p>
                    <blockquote className="mt-2 border-l-2 border-rose-400 pl-3 text-xs italic text-slate-700 dark:text-slate-300 print:text-slate-700">
                      “{flag.quote}”
                    </blockquote>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="print-card panel-card p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white print:text-slate-900">
              <Sparkles className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
              Answer Upgrades (Weakest Moments)
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Side-by-side comparison showing how a high-scoring campus candidate would frame the
              same answer.
            </p>

            <div className="mt-5 space-y-5">
              {(evaluation.improvedAnswers || []).map((entry, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-surface-950/70 print:border-slate-300 print:bg-white"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 print:text-indigo-700">
                    Question #{idx + 1}: {entry.questionContext}
                  </p>

                  <div className="mt-3 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/25 dark:bg-rose-500/[0.05] print:border-rose-300 print:bg-rose-50">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 print:text-rose-700">
                        What You Said
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300 print:text-slate-800">
                        “{entry.whatYouSaid}”
                      </p>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/[0.05] print:border-emerald-300 print:bg-emerald-50">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 print:text-emerald-700">
                        What a Strong Candidate Says
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-800 dark:text-slate-200 print:text-slate-900">
                        “{entry.strongCandidateAnswer}”
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-cyan-800 dark:text-cyan-200/90 print:text-slate-700">
                    <strong>Why it scores higher:</strong> {entry.whyBetter}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
