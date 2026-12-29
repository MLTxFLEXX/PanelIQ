import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Coins,
  FileCheck2,
  FileSpreadsheet,
  Gauge,
  History,
  Loader2,
  MessageSquareWarning,
  Play,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ResumeUploadCard from '../components/ResumeUploadCard.jsx';
import TrackCard from '../components/TrackCard.jsx';
import DomainBadge from '../components/DomainBadge.jsx';
import AnalyticsCharts from '../components/AnalyticsCharts.jsx';
import BuyCreditsModal from '../components/BuyCreditsModal.jsx';

const DOMAIN_FILTERS = [
  { key: 'ALL', label: 'All Tracks' },
  { key: 'TECH', label: 'Tech' },
  { key: 'CORE', label: 'Core Engineering' },
  { key: 'HR', label: 'HR & Behavioral' },
];

const STATUS_BADGES = {
  CREATED:
    'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300',
  IN_PROGRESS:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  COMPLETED:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  CANCELLED:
    'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
};

export default function DashboardPage() {
  const { user, updateUser, updateCredits } = useAuth();
  const navigate = useNavigate();

  const [tracks, setTracks] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [domainFilter, setDomainFilter] = useState('ALL');
  const [selectedTrackId, setSelectedTrackId] = useState(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [buyModalOpen, setBuyModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    Promise.all([api.getTracks(), api.getSessions()])
      .then(([trackData, sessionData]) => {
        if (!active) return;
        const fetchedTracks = trackData.tracks || [];
        setTracks(fetchedTracks);
        setSessions(sessionData.sessions || []);
        if (fetchedTracks.length > 0) {
          setSelectedTrackId((prev) => prev || fetchedTracks[0].id);
        }
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'Failed to load dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredTracks = useMemo(() => {
    if (domainFilter === 'ALL') return tracks;
    return tracks.filter((track) => track.domain === domainFilter);
  }, [tracks, domainFilter]);

  const selectedTrack = useMemo(
    () => tracks.find((track) => track.id === selectedTrackId) || null,
    [tracks, selectedTrackId]
  );

  const longitudinalStats = useMemo(() => {
    const scored = sessions.filter((s) => typeof s.overallScore === 'number');
    const avgScore = scored.length
      ? Math.round(scored.reduce((sum, s) => sum + s.overallScore, 0) / scored.length)
      : null;

    const wpmList = sessions
      .map((s) => s.telemetry?.avgWpm)
      .filter((v) => typeof v === 'number' && v > 0);
    const avgWpm = wpmList.length
      ? Math.round(wpmList.reduce((sum, v) => sum + v, 0) / wpmList.length)
      : null;

    const fillerSessions = sessions.filter((s) => (s.telemetry?.totalWords || 0) > 0);
    const avgFillerRate = fillerSessions.length
      ? Number(
          (
            fillerSessions.reduce(
              (sum, s) => sum + (s.telemetry?.fillerRatePer100Words || 0),
              0
            ) / fillerSessions.length
          ).toFixed(1)
        )
      : null;

    return { avgScore, avgWpm, avgFillerRate, scoredCount: scored.length };
  }, [sessions]);

  async function handleStartInterview() {
    if (!selectedTrack) {
      setStartError('Please select an interview track first.');
      return;
    }

    setStartError('');
    setStarting(true);
    try {
      const data = await api.createSession(selectedTrack.id);
      if (typeof data.remainingCredits === 'number') {
        updateCredits(data.remainingCredits);
      }
      navigate(`/studio/${data.session.id}`);
    } catch (err) {
      setStartError(err.message || 'Could not start interview session.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            Placement Workspace
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Hi, {user?.name?.split(' ')[0] || 'Candidate'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{user?.branch}</p>
        </div>

        {/* Stat pills + Buy Credits CTA */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm dark:border-slate-800 dark:bg-surface-900 dark:shadow-none">
            <Coins className="h-4 w-4 text-amber-500 dark:text-amber-400" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Credits</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {user?.credits ?? 0}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setBuyModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Buy Credits (UPI)
          </button>

          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm dark:border-slate-800 dark:bg-surface-900 dark:shadow-none">
            <FileCheck2
              className={`h-4 w-4 ${
                user?.hasResume ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Resume</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {user?.hasResume ? 'Parsed' : 'Pending'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Longitudinal KPI Cards */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Avg Score</span>
            <Award className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {longitudinalStats.avgScore != null ? `${longitudinalStats.avgScore}/100` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {longitudinalStats.scoredCount} evaluated session
            {longitudinalStats.scoredCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Avg Pace (WPM)</span>
            <Gauge className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {longitudinalStats.avgWpm != null ? longitudinalStats.avgWpm : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Target: 110–165 WPM</p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Avg Filler Rate</span>
            <MessageSquareWarning className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {longitudinalStats.avgFillerRate != null ? `${longitudinalStats.avgFillerRate}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Fillers per 100 words</p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Total Sessions</span>
            <History className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {sessions.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Persisted in PostgreSQL</p>
        </div>
      </div>

      {/* Progress Trend Charts (Chart.js) */}
      <div className="mt-6">
        <AnalyticsCharts sessions={sessions} />
      </div>

      {/* Resume upload */}
      <div className="mt-8">
        <ResumeUploadCard user={user} onUserUpdated={updateUser} />
      </div>

      {/* Track selection */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              Select an Interview Track
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Choose a 3-member AI panel tailored to your target placement role.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-surface-900/90">
            {DOMAIN_FILTERS.map((filter) => (
              <button
                key={filter.key}
                type="button"
                onClick={() => setDomainFilter(filter.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  domainFilter === filter.key
                    ? 'bg-indigo-600 text-white shadow dark:bg-indigo-500'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-slate-200/70 dark:border-slate-800 dark:bg-surface-900/60"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <span>{loadError}</span>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-surface-900/60 dark:text-slate-400">
            No interview tracks match this filter. Make sure the database is seeded with{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
              npm run prisma:seed
            </code>
            .
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTracks.map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                selected={track.id === selectedTrackId}
                onSelect={(picked) => {
                  setSelectedTrackId(picked.id);
                  setStartError('');
                }}
              />
            ))}
          </div>
        )}

        {/* Selected track launch bar */}
        {selectedTrack && (
          <div className="mt-6 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-cyan-50 p-6 shadow-sm dark:border-indigo-500/30 dark:from-indigo-500/10 dark:via-surface-900 dark:to-cyan-500/10 dark:shadow-none">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Selected Panel
                  </span>
                  <DomainBadge domain={selectedTrack.domain} />
                </div>
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                  {selectedTrack.title}
                </h3>
                {Array.isArray(selectedTrack.systemContextJson?.panelMembers) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedTrack.systemContextJson.panelMembers.map((member) => (
                      <span
                        key={member.id || member.name}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700/80 dark:bg-surface-950/80 dark:text-slate-300"
                      >
                        <Users className="h-3 w-3 text-cyan-600 dark:text-cyan-400" />
                        <span className="font-medium text-slate-900 dark:text-white">
                          {member.name}
                        </span>
                        <span className="text-slate-500">• {member.role}</span>
                      </span>
                    ))}
                  </div>
                )}
                {!user?.hasResume && (
                  <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                    Tip: Uploading your PDF resume above lets the panel ask tailored project
                    questions.
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                <button
                  type="button"
                  disabled={starting || (user?.credits ?? 0) <= 0}
                  onClick={handleStartInterview}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-indigo-500/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating Session...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Start Mock Interview
                    </>
                  )}
                </button>
                <span className="text-center text-[11px] text-slate-500 dark:text-slate-400 sm:text-right">
                  Uses 1 credit • Saves session to PostgreSQL
                </span>
              </div>
            </div>

            {startError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
                <span>{startError}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Recent sessions */}
      <section className="panel-card mt-10 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Recent Sessions
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              History loaded live from your PostgreSQL account.
            </p>
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-surface-950/50">
            You have not started any mock interviews yet. Select a track above and click{' '}
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Start Mock Interview
            </span>
            .
          </div>
        ) : (
          <div className="mt-5 divide-y divide-slate-200 dark:divide-slate-800/80">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {session.track?.title || 'Interview Track'}
                    </h3>
                    {session.track?.domain && <DomainBadge domain={session.track.domain} />}
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                        STATUS_BADGES[session.status] || STATUS_BADGES.CREATED
                      }`}
                    >
                      {session.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Started{' '}
                    {new Date(session.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}{' '}
                    • {session._count?.turns ?? 0} turns
                    {session.telemetry?.avgWpm ? ` • ${session.telemetry.avgWpm} WPM` : ''}
                    {session.telemetry?.totalFillers != null &&
                    session.telemetry?.candidateTurnCount > 0
                      ? ` • ${session.telemetry.fillerRatePer100Words}% fillers`
                      : ''}
                    {session.overallScore != null
                      ? ` • Score: ${Math.round(session.overallScore)}/100`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {(session.status === 'COMPLETED' ||
                    (session.telemetry?.candidateTurnCount || 0) > 0) && (
                    <Link
                      to={`/report/${session.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/35 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      {session.overallScore != null ? 'View Report' : 'Evaluate'}
                    </Link>
                  )}
                  <Link
                    to={`/studio/${session.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:text-white"
                  >
                    Open Studio
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <BuyCreditsModal
        open={buyModalOpen}
        user={user}
        onClose={() => setBuyModalOpen(false)}
        onCreditsUpdated={updateCredits}
      />
    </div>
  );
}
