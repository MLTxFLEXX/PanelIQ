import { useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { BarChart3, TrendingUp } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

function formatShortDate(iso) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/**
 * Longitudinal placement analytics using Chart.js with full Light/Dark theme sync.
 */
export default function AnalyticsCharts({ sessions = [] }) {
  const { isDark } = useTheme();

  const tickColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.1)' : 'rgba(15, 23, 42, 0.08)';
  const tooltipBg = isDark ? '#0f172a' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#cbd5e1';
  const tooltipTitle = isDark ? '#f8fafc' : '#0f172a';
  const tooltipBody = isDark ? '#cbd5e1' : '#334155';

  const chronological = useMemo(
    () => [...sessions].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
    [sessions]
  );

  const scoredSessions = useMemo(
    () => chronological.filter((s) => typeof s.overallScore === 'number'),
    [chronological]
  );

  const telemetrySessions = useMemo(
    () => chronological.filter((s) => (s.telemetry?.candidateTurnCount || 0) > 0),
    [chronological]
  );

  const scoreChartData = useMemo(
    () => ({
      labels: scoredSessions.map(
        (s, idx) => `#${idx + 1} ${formatShortDate(s.createdAt)}`
      ),
      datasets: [
        {
          label: 'Overall Score',
          data: scoredSessions.map((s) => Math.round(s.overallScore)),
          borderColor: isDark ? '#818cf8' : '#4f46e5',
          backgroundColor: isDark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(79, 70, 229, 0.12)',
          pointBackgroundColor: isDark ? '#a5b4fc' : '#4f46e5',
          pointBorderColor: isDark ? '#1e1b4b' : '#ffffff',
          pointRadius: 5,
          tension: 0.32,
          fill: true,
        },
      ],
    }),
    [scoredSessions, isDark]
  );

  const scoreOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipBg,
          borderColor: tooltipBorder,
          borderWidth: 1,
          titleColor: tooltipTitle,
          bodyColor: tooltipBody,
        },
      },
      scales: {
        x: {
          ticks: { color: tickColor, font: { size: 11 } },
          grid: { color: gridColor },
        },
        y: {
          min: 0,
          max: 100,
          ticks: { color: tickColor, font: { size: 11 }, stepSize: 20 },
          grid: { color: gridColor },
        },
      },
    }),
    [tickColor, gridColor, tooltipBg, tooltipBorder, tooltipTitle, tooltipBody]
  );

  const speechChartData = useMemo(
    () => ({
      labels: telemetrySessions.map(
        (s, idx) => `#${idx + 1} ${formatShortDate(s.createdAt)}`
      ),
      datasets: [
        {
          label: 'Avg WPM',
          data: telemetrySessions.map((s) => s.telemetry?.avgWpm || 0),
          borderColor: isDark ? '#22d3ee' : '#0891b2',
          backgroundColor: isDark ? 'rgba(34, 211, 238, 0.12)' : 'rgba(8, 145, 178, 0.1)',
          pointRadius: 4,
          tension: 0.3,
          yAxisID: 'yWpm',
        },
        {
          label: 'Fillers / 100 words',
          data: telemetrySessions.map((s) => s.telemetry?.fillerRatePer100Words || 0),
          borderColor: isDark ? '#fbbf24' : '#d97706',
          backgroundColor: isDark ? 'rgba(251, 191, 36, 0.12)' : 'rgba(217, 119, 6, 0.1)',
          pointRadius: 4,
          tension: 0.3,
          yAxisID: 'yFiller',
        },
      ],
    }),
    [telemetrySessions, isDark]
  );

  const speechOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: isDark ? '#cbd5e1' : '#334155', font: { size: 11 }, boxWidth: 12 },
        },
        tooltip: {
          backgroundColor: tooltipBg,
          borderColor: tooltipBorder,
          borderWidth: 1,
          titleColor: tooltipTitle,
          bodyColor: tooltipBody,
        },
      },
      scales: {
        x: {
          ticks: { color: tickColor, font: { size: 11 } },
          grid: { color: gridColor },
        },
        yWpm: {
          type: 'linear',
          position: 'left',
          min: 0,
          ticks: { color: isDark ? '#67e8f9' : '#0e7490', font: { size: 11 } },
          grid: { color: gridColor },
        },
        yFiller: {
          type: 'linear',
          position: 'right',
          min: 0,
          ticks: { color: isDark ? '#fcd34d' : '#b45309', font: { size: 11 } },
          grid: { drawOnChartArea: false },
        },
      },
    }),
    [isDark, tickColor, gridColor, tooltipBg, tooltipBorder, tooltipTitle, tooltipBody]
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Score Trend */}
      <div className="panel-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Score Trend
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Overall placement readiness score across evaluated sessions
            </p>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            {scoredSessions.length} scored
          </span>
        </div>

        <div className="mt-4 h-56">
          {scoredSessions.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-surface-950/50">
              Complete an interview and generate its evaluation report to plot your score trend.
            </div>
          ) : (
            <Line data={scoreChartData} options={scoreOptions} />
          )}
        </div>
      </div>

      {/* WPM & Filler Reduction Trend */}
      <div className="panel-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <BarChart3 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Pace (WPM) & Filler-Word Trend
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Lower filler rate + 110–165 WPM signals strong executive presence
            </p>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            {telemetrySessions.length} tracked
          </span>
        </div>

        <div className="mt-4 h-56">
          {telemetrySessions.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-surface-950/50">
              Speak or submit answers in the Interview Studio to track WPM and filler reduction.
            </div>
          ) : (
            <Line data={speechChartData} options={speechOptions} />
          )}
        </div>
      </div>
    </div>
  );
}
