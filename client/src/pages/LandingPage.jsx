import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  Code2,
  Cog,
  FileSearch,
  Mic,
  PenTool,
  ShieldCheck,
  Sparkles,
  Users,
  AlertCircle,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import DomainBadge from '../components/DomainBadge.jsx';

const PANEL_ROLES = [
  {
    title: 'Tech Lead',
    accent:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300',
    desc: 'Probes DSA, system trade-offs, thermodynamics, or circuit fundamentals from first principles.',
    tag: 'Depth & Rigor',
  },
  {
    title: 'Domain Specialist',
    accent:
      'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300',
    desc: 'Challenges project architecture, free-body diagrams, plant defects, and real-world edge cases.',
    tag: 'Applied Thinking',
  },
  {
    title: 'HR & Hiring Manager',
    accent:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    desc: 'Evaluates STAR storytelling, plant shift readiness, teamwork, ownership, and communication clarity.',
    tag: 'Culture & Fit',
  },
];

const FEATURES = [
  {
    icon: FileSearch,
    title: 'Deep PDF Resume Defense',
    desc: 'Upload your real placement PDF. Every panelist reads your extracted resume text to grill your projects and internships.',
  },
  {
    icon: Cog,
    title: 'Built for Tech & Core Branches',
    desc: 'Practice beyond generic LeetCode: SWE, Data/ML, Mechanical (Tata Steel style), Electrical, Metallurgy, and Production.',
  },
  {
    icon: Mic,
    title: 'WPM & Filler Word Telemetry',
    desc: 'Built-in telemetry tracks speech pace and filler words turn-by-turn so you speak with calm campus-panel authority.',
  },
  {
    icon: PenTool,
    title: 'Whiteboard-Ready Studio',
    desc: 'Gemini Vision inspects system architecture sketches, ER diagrams, free-body diagrams, and Fe-C phase drawings.',
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [tracks, setTracks] = useState([]);
  const [tracksError, setTracksError] = useState('');
  const [tracksLoading, setTracksLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getTracks()
      .then((data) => {
        if (active) setTracks(data.tracks || []);
      })
      .catch((err) => {
        if (active) setTracksError(err.message || 'Unable to load tracks right now.');
      })
      .finally(() => {
        if (active) setTracksLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-grid-subtle [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-indigo-500/10 blur-3xl dark:bg-indigo-600/15" />

      {/* Hero Section */}
      <section className="relative mx-auto max-w-7xl px-4 pb-20 pt-20 sm:px-6 lg:px-8 lg:pt-28">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-4 py-1.5 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>3-Member AI Placement Panels for Indian Engineering Campuses</span>
          </div>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
            Stop practicing alone. Face a{' '}
            <span className="bg-gradient-to-r from-indigo-600 via-cyan-600 to-emerald-600 bg-clip-text text-transparent dark:from-indigo-400 dark:via-cyan-300 dark:to-emerald-300">
              real 3-member AI panel.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
            PanelIQ simulates high-stakes campus placement interviews across{' '}
            <span className="font-medium text-slate-900 dark:text-slate-200">
              SWE, Frontend, Backend, Data/ML
            </span>{' '}
            and{' '}
            <span className="font-medium text-slate-900 dark:text-slate-200">
              Mechanical, Electrical, Metallurgy & Production
            </span>
            —grounded directly in your uploaded PDF resume.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-indigo-500/25 transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <span>{isAuthenticated ? 'Go to Dashboard' : 'Start Free Practice'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#tracks"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-surface-900/90 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-surface-850"
            >
              Explore Tracks
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />1 free
              5-min mini-mock on signup
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Tech & PSU/Core Ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BrainCircuit className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              Powered by Google Gemini
            </span>
          </div>
        </div>

        {/* 3-Member Panel Preview Card */}
        <div className="mx-auto mt-16 max-w-5xl rounded-3xl border border-slate-200 bg-white/95 p-5 shadow-xl shadow-slate-200/60 transition-colors duration-200 dark:border-slate-800/90 dark:bg-surface-900/80 dark:shadow-2xl dark:shadow-black/50 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>How a 3-Member PanelIQ Room Works</span>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-400">
              Live Gemini Voice + Vision Studio
            </span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {PANEL_ROLES.map((member) => (
              <div
                key={member.title}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-surface-950/80"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${member.accent}`}
                  >
                    {member.tag}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400/80" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {member.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {member.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="relative border-t border-slate-200 bg-slate-100/70 py-20 transition-colors duration-200 dark:border-slate-800/70 dark:bg-surface-900/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              Engineered for Placements
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Everything campus interviews actually test
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Built on a real PostgreSQL + Prisma backend with persistent user accounts, parsed PDF
              resumes, structured tracks, and saved interview sessions.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="panel-card p-6 transition hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-indigo-600 dark:border-slate-700/80 dark:bg-surface-950 dark:text-indigo-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Track Catalog from PostgreSQL */}
      <section id="tracks" className="relative py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-cyan-700 dark:text-cyan-400">
                Live Track Catalog
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Tech, Core Engineering & HR Panels
              </h2>
            </div>
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 transition hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <span>Select a track in Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {tracksLoading ? (
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-slate-200/70 dark:border-slate-800 dark:bg-surface-900/60"
                />
              ))}
            </div>
          ) : tracksError ? (
            <div className="mt-8 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-medium">Backend tracks could not be loaded.</p>
                <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200/80">
                  {tracksError} Make sure the Express server is running, Neon PostgreSQL is
                  configured in <code className="font-mono">server/.env</code>, and you have run{' '}
                  <code className="font-mono">npm run prisma:seed</code>.
                </p>
              </div>
            </div>
          ) : tracks.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-surface-900/60 dark:text-slate-400">
              No tracks found in PostgreSQL yet. Run{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                npm run prisma:seed
              </code>{' '}
              to populate Tech, Core Engineering, and HR tracks.
            </div>
          ) : (
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {tracks.map((track) => (
                <div key={track.id} className="panel-card flex flex-col p-6">
                  <div className="flex items-center justify-between gap-2">
                    <DomainBadge domain={track.domain} />
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {track.difficulty}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                    {track.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {track.systemContextJson?.summary}
                  </p>
                  <div className="mt-auto pt-4 text-xs text-slate-500">
                    {(track.systemContextJson?.targetCompanies || []).slice(0, 4).join(' • ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-slate-200 bg-slate-100/70 py-16 transition-colors duration-200 dark:border-slate-800/70 dark:bg-surface-900/40">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Walk into Day-1 placements with confidence.
          </h2>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            Create your account, upload your resume PDF, and launch your first mock panel session in
            under a minute.
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <span>{isAuthenticated ? 'Open Dashboard' : 'Create Free Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
