import { CheckCircle2, Clock, Users } from 'lucide-react';
import DomainBadge from './DomainBadge.jsx';

export default function TrackCard({ track, selected, onSelect }) {
  const ctx = track.systemContextJson || {};
  const panelMembers = Array.isArray(ctx.panelMembers) ? ctx.panelMembers : [];
  const focusAreas = Array.isArray(ctx.focusAreas) ? ctx.focusAreas : [];

  return (
    <button
      type="button"
      onClick={() => onSelect(track)}
      className={`group flex h-full w-full flex-col rounded-2xl border p-5 text-left transition-colors duration-200 ${
        selected
          ? 'border-indigo-500 bg-indigo-50 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500/40 dark:bg-indigo-500/[0.08]'
          : 'border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/80 dark:bg-surface-900/70 dark:shadow-none dark:hover:border-slate-700 dark:hover:bg-surface-850/70'
      }`}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <DomainBadge domain={track.domain} />
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800/90 dark:text-slate-300">
            {track.difficulty}
          </span>
          {selected && <CheckCircle2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
        </div>
      </div>

      <h3 className="mt-4 text-base font-semibold text-slate-900 transition group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-200">
        {track.title}
      </h3>

      {ctx.summary && (
        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {ctx.summary}
        </p>
      )}

      {focusAreas.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {focusAreas.slice(0, 3).map((area) => (
            <span
              key={area}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-surface-950/80 dark:text-slate-400"
            >
              {area}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex w-full items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          {panelMembers.length || 3}-member panel
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          {ctx.durationMinutes || 40} min
        </span>
      </div>
    </button>
  );
}
