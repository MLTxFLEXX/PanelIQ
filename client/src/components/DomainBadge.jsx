import { Code2, Cog, Users } from 'lucide-react';

const DOMAIN_STYLES = {
  TECH: {
    label: 'Tech',
    icon: Code2,
    classes:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300',
  },
  CORE: {
    label: 'Core Engg',
    icon: Cog,
    classes:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  },
  HR: {
    label: 'HR & Behavioral',
    icon: Users,
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
};

export default function DomainBadge({ domain }) {
  const config = DOMAIN_STYLES[domain] || DOMAIN_STYLES.TECH;
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${config.classes}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {config.label}
    </span>
  );
}
