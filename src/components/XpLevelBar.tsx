import { FlameIcon, SparklesIcon, TrophyIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { computeXpLevel } from '../lib/analytics';
import { cn } from '../lib/utils';

interface XpLevelBarProps {
  totalXp: number;
  streakDays?: number;
  compact?: boolean;
  className?: string;
}

export function XpLevelBar({
  totalXp,
  streakDays,
  compact = false,
  className,
}: XpLevelBarProps) {
  const xp = computeXpLevel(totalXp);
  const xpRemaining = Math.max(0, xp.nextLevelXp - totalXp);

  if (compact) {
    return (
      <div className={cn('space-y-1', className)}>
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
          <span className="font-semibold text-[var(--foreground)]">
            NIV.{xp.level} · {xp.rankTitle}
          </span>
          <span className="text-[var(--muted-foreground)]">
            {totalXp} XP
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--foreground)]/10">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(4, xp.progressPercent)}%` }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-[var(--primary)]"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-2.5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)]/15 font-mono text-[12px] font-bold text-[var(--primary)] tabular-nums">
            {xp.level}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--foreground)]">
              <span className="truncate">Niveau {xp.level} · {xp.rankTitle}</span>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)] font-mono tabular-nums">
              {xpRemaining} XP avant le niveau {xp.level + 1}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[12px] tabular-nums">
          {typeof streakDays === 'number' && streakDays > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
              <FlameIcon className="size-3.5" />
              {streakDays}j
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--foreground)]">
            <TrophyIcon className="size-3.5 text-[var(--primary)]" />
            {totalXp} XP
          </span>
        </div>
      </div>

      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--foreground)]/10">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(3, xp.progressPercent)}%` }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          className="h-full rounded-full bg-gradient-to-r from-[var(--fy-700)] to-[var(--fy-400)]"
        />
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
        <span className="inline-flex items-center gap-1">
          <SparklesIcon className="size-3 text-[var(--primary)]" />
          Progression palier : {xp.xpIntoLevel} / {xp.levelSpan} XP
        </span>
        <span>{xp.progressPercent}%</span>
      </div>
    </div>
  );
}
