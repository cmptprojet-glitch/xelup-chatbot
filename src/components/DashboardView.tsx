import DraggableWidgetGrid, {
  type WidgetItem,
  type WidgetSize,
} from '@/components/ui/draggable-widget-grid';
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  CameraIcon,
  CheckIcon,
  GraduationCapIcon,
  LayersIcon,
  ListChecksIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  SquareIcon,
  XIcon,
} from 'lucide-react';
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
} from 'motion/react';
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  buildAnalyticsSnapshot,
  buildSchoolHeatmapData,
  computeStreak,
  toLocalDateKey,
} from '../lib/analytics';
import {
  DASHBOARD_WIDGET_CATALOG,
  DEFAULT_DASHBOARD_WIDGETS,
  type AppSettings,
  type DashboardWidgetConfig,
  type DashboardWidgetId,
  type StudentProfile,
  type StudyToolId,
  type XelupSection,
} from '../types/chat';
import type {
  ActivityEvent,
  CourseChapter,
  FlashcardDeck,
  FocusSession,
  ReviewLogEntry,
  ScheduleEvent,
  StreakGoalDays,
  StudyTask,
} from '../types/xelup';
import { NotificationBell } from './NotificationBell';
import { PipFlightOverlay, usePipFlight } from './PipFlightOverlay';
import { PipMascot, type PipMood } from './PipMascot';
import { SubjectIcon } from './SubjectIcon';
import { getSubjectColor } from '../lib/subjectColors';
import type { FocusTimerState } from './TasksFocusView';
import { XpLevelBar } from './XpLevelBar';

interface DashboardViewProps {
  profile: StudentProfile;
  settings: AppSettings;
  chapters: CourseChapter[];
  tasks: StudyTask[];
  decks: FlashcardDeck[];
  focusSessions: FocusSession[];
  scheduleEvents: ScheduleEvent[];
  reviewLogs: ReviewLogEntry[];
  xpEvents: ActivityEvent[];
  streakGoalDays: StreakGoalDays;
  timer: FocusTimerState;
  hasUpdateAvailable?: boolean;
  onNavigateSection: (section: XelupSection) => void;
  onUpdateSettings: (updated: AppSettings) => void;
  onToggleTimerRun: () => void;
  onResetTimer: () => void;
  onCompleteWorkNow: () => void;
  onChangeWorkMinutes: (minutes: number) => void;
  onChangeTimerSubject: (subject: string) => void;
  onAssignTaskToFocus: (task: StudyTask) => void;
  onAskNova: (subject: string, prompt: string, tool?: StudyToolId | null) => void;
  onOpenCameraScanner: () => void;
  onOpenRevisionSheetModal: () => void;
  onOpenExamModeInNova: () => void;
  onOpenStepSolverInNova: () => void;
}

const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

type Tone = 'ok' | 'warn' | 'err' | 'idle';

const DOT: Record<Tone, string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  err: 'bg-rose-500',
  idle: 'bg-[var(--muted-foreground)]/60',
};

const TEXT: Record<Tone, string> = {
  ok: 'text-emerald-600 dark:text-emerald-400',
  warn: 'text-amber-600 dark:text-amber-300',
  err: 'text-rose-600 dark:text-rose-400',
  idle: 'text-[var(--muted-foreground)]',
};

const HEAT = [
  'bg-[var(--foreground)]/[0.06]',
  'bg-[var(--primary)]/20',
  'bg-[var(--primary)]/40',
  'bg-[var(--primary)]/65',
  'bg-[var(--primary)]',
];

const SIZE_LABELS: Record<WidgetSize, string> = {
  sm: '1×1',
  wide: '2×1',
  tall: '1×2',
  lg: '2×2',
};

function useCountUp(to: number, duration = 0.85) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  const cur = useRef(reduce ? to : 0);
  useEffect(() => {
    if (reduce) {
      cur.current = to;
      setV(to);
      return;
    }
    const c = animate(cur.current, to, {
      duration,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    return () => c.stop();
  }, [to, reduce, duration]);
  return v;
}

function Digit({ d }: { d: number }) {
  return (
    <span className="inline-block h-[1.15em] overflow-hidden leading-[1.15]">
      <motion.span
        className="grid"
        initial={false}
        animate={{ y: `${-d * 10}%` }}
        transition={{ duration: 0.45, ease: E_OUT }}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <span key={n} className="h-[1.15em]">
            {n}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Demo-inspired Crisp Building Blocks (Shell, Big, Delta, Dot, Row)
 * ------------------------------------------------------------------ */

function Shell({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="@container flex h-full flex-col gap-2.5 p-4">
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[13px] leading-none">
        <h3 className="xelup-kicker truncate">{title}</h3>
        {meta && (
          <span className="shrink-0 font-mono text-[11.5px] text-[var(--muted-foreground)] tabular-nums">
            {meta}
          </span>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

function Big({
  children,
  unit,
  unitWide = false,
}: {
  children: ReactNode;
  unit?: string;
  unitWide?: boolean;
}) {
  return (
    <p className="font-mono text-[26px] leading-none font-normal tracking-tight text-[var(--foreground)] tabular-nums @[240px]:text-[28px]">
      {children}
      {unit && (
        <span
          className={`text-[12.5px] tracking-normal text-[var(--muted-foreground)] ${
            unitWide ? 'sr-only @[190px]:not-sr-only' : ''
          }`}
        >
          {'\u00a0'}
          {unit}
        </span>
      )}
    </p>
  );
}

function Delta({
  value,
  against,
  suffix,
  good = 'up',
}: {
  value: number;
  against: string;
  suffix?: string;
  good?: 'up' | 'down';
}) {
  const up = value >= 0;
  const tone: Tone = up === (good === 'up') ? 'ok' : 'err';
  return (
    <span className={`font-mono text-[12px] tabular-nums ${TEXT[tone]}`}>
      <span aria-hidden="true">{up ? '↑' : '↓'} </span>
      {Math.abs(value)}%
      {suffix && (
        <span aria-hidden="true" className="text-[var(--muted-foreground)]">
          {' '}
          {suffix}
        </span>
      )}
      <span className="sr-only"> {against}</span>
    </span>
  );
}

function Dot({ tone, pulse = false }: { tone: Tone; pulse?: boolean }) {
  return (
    <span aria-hidden="true" className="relative inline-flex size-2 shrink-0">
      {pulse && (
        <span
          className={`absolute inset-0 animate-ping rounded-full opacity-50 motion-reduce:hidden ${DOT[tone]}`}
        />
      )}
      <span className={`relative size-2 rounded-full ${DOT[tone]}`} />
    </span>
  );
}

function Row({
  children,
  value,
  className = '',
}: {
  children: ReactNode;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 text-[12.5px] ${className}`}>
      <dt className="flex min-w-0 items-center gap-2 truncate text-[var(--foreground)]">
        {children}
      </dt>
      <dd className="ml-auto shrink-0 font-mono text-[11.5px] text-[var(--muted-foreground)] tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function ProgressGauge({
  completed,
  inProgress,
  todo,
  total,
}: {
  completed: number;
  inProgress: number;
  todo: number;
  total: number;
}) {
  const raw = useId();
  const pid = `fy-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const share = (val: number) => (total > 0 ? (val / total) * 100 : 0);
  const pct = useCountUp(Math.round(share(completed)), 0.9);

  let at = 0;
  const segs = [
    { k: 'ended' as const, len: share(completed), off: 0 },
    { k: 'running' as const, len: share(inProgress), off: 0 },
    { k: 'pending' as const, len: share(todo), off: 0 },
  ].map((s) => {
    const out = { ...s, off: -at };
    at += s.len;
    return out;
  });

  const stroke = {
    ended: 'var(--fy-700)',
    running: 'var(--fy-strong)',
    pending: `url(#${pid})`,
  };
  const D = 'M32 120a98 98 0 0 1 196 0';

  return (
    <div className="relative mx-auto grid w-full max-w-[180px] place-items-end">
      <svg viewBox="0 0 260 135" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" style={{ fill: 'var(--card)' }} />
            <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: 'var(--fy-hatch)', strokeWidth: 2 }} />
          </pattern>
        </defs>
        <path
          d={D}
          pathLength={100}
          fill="none"
          strokeWidth={34}
          strokeLinecap="round"
          style={{ stroke: 'var(--muted)' }}
        />
        {[...segs].reverse().map((s, i) => (
          <motion.path
            key={s.k}
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={34}
            strokeLinecap="round"
            style={{ stroke: stroke[s.k] }}
            initial={{ strokeDasharray: '0 100', strokeDashoffset: 0, opacity: 0 }}
            animate={{
              strokeDasharray: `${s.len} 100`,
              strokeDashoffset: s.off,
              opacity: s.len < 0.5 ? 0 : 1,
            }}
            transition={{ duration: 0.9, ease: E_INOUT, delay: 0.15 + (2 - i) * 0.06 }}
          />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="font-mono text-[26px] font-semibold leading-none tracking-tight tabular-nums">
          {Math.round(pct)}%
        </span>
      </p>
    </div>
  );
}

export function DashboardView({
  profile,
  settings,
  chapters,
  tasks,
  decks,
  focusSessions,
  scheduleEvents,
  reviewLogs,
  xpEvents,
  streakGoalDays,
  timer,
  hasUpdateAvailable = false,
  onNavigateSection,
  onUpdateSettings,
  onToggleTimerRun,
  onResetTimer,
  onCompleteWorkNow,
  onChangeWorkMinutes,
  onChangeTimerSubject,
  onAssignTaskToFocus,
  onAskNova,
  onOpenCameraScanner,
  onOpenRevisionSheetModal,
  onOpenExamModeInNova,
  onOpenStepSolverInNova,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [floatingMood, setFloatingMood] = useState<PipMood | null>(null);
  const pipAnchorRef = useRef<HTMLDivElement | null>(null);
  const { flights: pipFlights, launchFlight: launchPipFlight } = usePipFlight();
  const q = searchQuery.trim().toLowerCase();

  const flyPipAndRun = (
    targetEl: HTMLElement | null,
    opts: { mood?: PipMood; label?: string },
    action: () => void
  ) => {
    launchPipFlight(pipAnchorRef.current, targetEl, {
      mood: opts.mood ?? 'wave',
      label: opts.label,
    });
    setFloatingMood(opts.mood ?? 'wave');
    window.setTimeout(() => {
      setFloatingMood(null);
      action();
    }, 240);
  };

  const activeTasks = useMemo(() => tasks.filter((t) => !t.archivedAt), [tasks]);
  const activeChapters = useMemo(() => chapters.filter((c) => c.deletedAt === null), [chapters]);
  const activeDecks = useMemo(() => decks.filter((d) => !d.archivedAt), [decks]);

  const snapshot = useMemo(
    () =>
      buildAnalyticsSnapshot({
        timeframe: 'week',
        profile,
        focusSessions,
        tasks: activeTasks,
        decks: activeDecks,
        chapters,
        reviewLogs,
        xpEvents,
        streakGoalDays,
        scheduleEvents,
        weekStart: settings.weekStart,
      }),
    [
      activeDecks,
      activeTasks,
      chapters,
      focusSessions,
      profile,
      reviewLogs,
      scheduleEvents,
      settings.weekStart,
      streakGoalDays,
      xpEvents,
    ]
  );

  const schoolHeatmap = useMemo(
    () =>
      buildSchoolHeatmapData({
        focusSessions,
        scheduleEvents,
        reviewLogs,
        xpEvents,
      }),
    [focusSessions, reviewLogs, scheduleEvents, xpEvents]
  );

  const totalXp = useMemo(() => xpEvents.reduce((s, e) => s + e.xp, 0), [xpEvents]);
  const streakInfo = useMemo(
    () => computeStreak(focusSessions, reviewLogs, xpEvents),
    [focusSessions, reviewLogs, xpEvents]
  );

  const stats = useMemo(() => {
    const completed = activeTasks.filter((t) => t.status === 'completed').length;
    const inProgress = activeTasks.filter(
      (t) => t.status === 'in_progress' || t.status === 'review'
    ).length;
    const todo = activeTasks.filter((t) => t.status === 'todo').length;
    const now = Date.now();
    const dueCards = activeDecks.reduce(
      (sum, d) => sum + d.cards.filter((c) => c.nextReviewAt <= now).length,
      0
    );
    const overdueTasks = activeTasks.filter(
      (t) => t.status !== 'completed' && t.dueDate && new Date(t.dueDate).getTime() < now
    ).length;
    const urgentTasks = activeTasks.filter((t) => {
      if (t.status === 'completed' || !t.dueDate) return false;
      const diff = new Date(t.dueDate).getTime() - now;
      return diff >= 0 && diff <= 86_400_000;
    }).length;
    const hardReviews = reviewLogs.filter(
      (r) => r.rating === 'again' || r.rating === 'hard'
    ).length;
    return {
      total: activeTasks.length,
      completed,
      inProgress,
      todo,
      dueCards,
      overdueTasks,
      urgentTasks,
      hardReviews,
    };
  }, [activeDecks, activeTasks, reviewLogs]);

  const todayIso = toLocalDateKey(Date.now());
  const nextReminder = useMemo(() => {
    const upcomingEv = scheduleEvents
      .filter((e) => e.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))[0];
    if (upcomingEv) {
      return {
        kind: 'event' as const,
        title: upcomingEv.title,
        subtitle: `${upcomingEv.date === todayIso ? "Aujourd'hui" : upcomingEv.date} · ${upcomingEv.startTime}-${upcomingEv.endTime}`,
        subject: upcomingEv.subject,
        event: upcomingEv,
      };
    }
    const urgentTask = activeTasks
      .filter((t) => t.status !== 'completed')
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))[0];
    if (urgentTask) {
      return {
        kind: 'task' as const,
        title: urgentTask.title,
        subtitle: urgentTask.dueDate
          ? `Échéance ${new Date(urgentTask.dueDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`
          : 'Devoir prioritaire',
        subject: urgentTask.subject,
        task: urgentTask,
      };
    }
    return null;
  }, [activeTasks, scheduleEvents, todayIso]);

  const essentialItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      meta: string;
      section: XelupSection;
      tone: Tone;
    }> = [];
    activeChapters.forEach((c) => {
      items.push({
        id: c.id,
        title: c.title,
        meta: `${c.subject} · ${c.files.length} fich.`,
        section: 'courses',
        tone: 'ok',
      });
    });
    activeDecks.forEach((d) => {
      const due = d.cards.filter((c) => c.nextReviewAt <= Date.now()).length;
      items.push({
        id: d.id,
        title: d.title,
        meta: `${d.cards.length} c.${due > 0 ? ` · ${due} due` : ''}`,
        section: 'flashcards',
        tone: due > 0 ? 'warn' : 'ok',
      });
    });
    return items
      .filter((item) => !q || `${item.title} ${item.meta}`.toLowerCase().includes(q))
      .slice(0, 4);
  }, [activeChapters, activeDecks, q]);

  const subjectCoordination = useMemo(() => {
    return profile.subjects
      .filter((s) => s !== 'Général')
      .filter((s) => !q || s.toLowerCase().includes(q))
      .slice(0, 4)
      .map((subj) => {
        const chapCount = activeChapters.filter((c) => c.subject === subj).length;
        const openTasks = activeTasks.filter(
          (t) => t.subject === subj && t.status !== 'completed'
        ).length;
        const dueCards = activeDecks
          .filter((d) => d.subject === subj)
          .reduce((sum, d) => sum + d.cards.filter((c) => c.nextReviewAt <= Date.now()).length, 0);
        const tone: Tone =
          openTasks === 0 && chapCount > 0 ? 'ok' : openTasks > 0 || dueCards > 0 ? 'warn' : 'idle';
        return {
          subject: subj,
          chapCount,
          openTasks,
          dueCards,
          tone,
        };
      });
  }, [activeChapters, activeDecks, activeTasks, profile.subjects, q]);

  // 30-day uptime strip + 14-day focus volume
  const uptime30 = useMemo(() => {
    const now = Date.now();
    const activeKeys = new Set<string>();
    for (const s of focusSessions) activeKeys.add(toLocalDateKey(s.completedAt));
    for (const r of reviewLogs) activeKeys.add(toLocalDateKey(r.reviewedAt));
    for (const e of xpEvents) activeKeys.add(toLocalDateKey(e.createdAt));

    const days = Array.from({ length: 30 }, (_, idx) => {
      const k = toLocalDateKey(now - (29 - idx) * 86_400_000);
      return activeKeys.has(k);
    });
    const activeCount = days.filter(Boolean).length;
    return { days, activeCount, rate: Math.round((activeCount / 30) * 100) };
  }, [focusSessions, reviewLogs, xpEvents]);

  const focus14Days = useMemo(() => {
    const now = Date.now();
    const map = new Map<string, number>();
    for (const s of focusSessions) {
      const k = toLocalDateKey(s.completedAt);
      map.set(k, (map.get(k) ?? 0) + s.durationMinutes);
    }
    const vals = Array.from({ length: 14 }, (_, i) => {
      const k = toLocalDateKey(now - (13 - i) * 86_400_000);
      return map.get(k) ?? 0;
    });
    const total = vals.reduce((a, b) => a + b, 0);
    const prev7 = vals.slice(0, 7).reduce((a, b) => a + b, 0);
    const last7 = vals.slice(7).reduce((a, b) => a + b, 0);
    const delta = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : last7 > 0 ? 100 : 0;
    return { vals, max: Math.max(1, ...vals), total, delta };
  }, [focusSessions]);

  const subjectTimeShare = useMemo(() => {
    const total = Math.max(1, snapshot.totalFocusMinutes);
    return snapshot.subjectBreakdown.slice(0, 4).map((s) => ({
      name: s.subject,
      minutes: s.minutes,
      share: s.minutes / total,
      color: getSubjectColor(s.subject, settings.subjectColors),
    }));
  }, [snapshot.subjectBreakdown, snapshot.totalFocusMinutes, settings.subjectColors]);

  // Timer digits
  const mins = Math.floor(timer.secondsLeft / 60);
  const secs = timer.secondsLeft % 60;
  const clockDigits = [
    Math.floor(mins / 10) % 10,
    mins % 10,
    Math.floor(secs / 10) % 10,
    secs % 10,
  ];
  const linkedTask = useMemo(
    () => tasks.find((t) => t.id === timer.linkedTaskId) ?? null,
    [tasks, timer.linkedTaskId]
  );

  const widgetConfigs = useMemo(() => {
    const base =
      settings.dashboardWidgets && settings.dashboardWidgets.length > 0
        ? settings.dashboardWidgets
        : DEFAULT_DASHBOARD_WIDGETS;
    const seen = new Set(base.map((w) => w.id));
    const missing = DEFAULT_DASHBOARD_WIDGETS.filter((w) => !seen.has(w.id));
    return [...base, ...missing];
  }, [settings.dashboardWidgets]);

  const gridItems: WidgetItem[] = useMemo(() => {
    return widgetConfigs
      .filter((w) => w.enabled)
      .map((w) => {
        const meta = DASHBOARD_WIDGET_CATALOG.find((c) => c.id === w.id);
        return {
          id: w.id,
          size: w.size,
          label: meta?.title ?? w.id,
        };
      });
  }, [widgetConfigs]);

  const handleGridOrderChange = (reordered: WidgetItem[]) => {
    const disabled = widgetConfigs.filter((w) => !w.enabled);
    const reorderedConfigs: DashboardWidgetConfig[] = reordered.map((item) => ({
      id: item.id as DashboardWidgetId,
      size: item.size,
      enabled: true,
    }));
    onUpdateSettings({
      ...settings,
      dashboardWidgets: [...reorderedConfigs, ...disabled],
    });
  };

  const toggleWidgetEnabled = (id: DashboardWidgetId) => {
    const enabledCount = widgetConfigs.filter((w) => w.enabled).length;
    const target = widgetConfigs.find((w) => w.id === id);
    if (target?.enabled && enabledCount <= 2) return;
    onUpdateSettings({
      ...settings,
      dashboardWidgets: widgetConfigs.map((w) =>
        w.id === id ? { ...w, enabled: !w.enabled } : w
      ),
    });
  };

  const changeWidgetSize = (id: DashboardWidgetId, size: WidgetSize) => {
    onUpdateSettings({
      ...settings,
      dashboardWidgets: widgetConfigs.map((w) =>
        w.id === id ? { ...w, size } : w
      ),
    });
  };

  const todayBarIdx = Math.max(
    0,
    snapshot.weeklyPlanSeries.findIndex((b) => b.isToday)
  );
  const activeBarIdx = selectedDayIdx ?? todayBarIdx;
  const activeBar = snapshot.weeklyPlanSeries[activeBarIdx] ?? snapshot.weeklyPlanSeries[0];

  const renderWidget = (item: WidgetItem) => {
    const id = item.id as DashboardWidgetId;
    switch (id) {
      case 'tasks_stat':
        return (
          <Shell
            title="Devoirs actifs"
            meta={
              <button
                type="button"
                onClick={() => onNavigateSection('tasks')}
                className="inline-flex items-center gap-0.5 text-[var(--primary)] hover:underline"
              >
                Kanban <ArrowUpRightIcon className="size-3" />
              </button>
            }
          >
            <Big unit={`/ ${stats.total || 0}`}>{stats.total - stats.completed}</Big>
            <dl className="mt-auto space-y-1.5">
              <Row value={stats.completed}>
                <Dot tone="ok" />
                Terminés
              </Row>
              <Row value={stats.inProgress}>
                <Dot tone="warn" />
                En cours
              </Row>
            </dl>
          </Shell>
        );

      case 'focus_stat': {
        const goalMins = Math.max(1, profile.weeklyGoalHours) * 60;
        const pctGoal = Math.round((snapshot.totalFocusMinutes / goalMins) * 100);
        return (
          <Shell
            title="Focus semaine"
            meta={
              <button
                type="button"
                onClick={() => onNavigateSection('analytics')}
                className="inline-flex items-center gap-0.5 text-[var(--primary)] hover:underline"
              >
                Stats <ArrowUpRightIcon className="size-3" />
              </button>
            }
          >
            <Big unit="min" unitWide>
              {snapshot.totalFocusMinutes}
            </Big>
            <dl className="mt-auto space-y-1.5">
              <Row value={`${profile.weeklyGoalHours}h`}>
                <Dot tone={pctGoal >= 75 ? 'ok' : 'idle'} pulse={timer.isRunning} />
                Objectif
              </Row>
              <Row value={`${pctGoal}%`}>Accompli</Row>
            </dl>
          </Shell>
        );
      }

      case 'score_stat':
        return (
          <Shell
            title="Score académique"
            meta={
              <span className="text-[var(--primary)]">
                {snapshot.recallMasteryRate}% rappel
              </span>
            }
          >
            <Big unit="/100">{snapshot.globalScore}</Big>
            <dl className="mt-auto space-y-1.5">
              <Row value={`${snapshot.taskCompletionRate}%`}>Devoirs</Row>
              <Row value={`${snapshot.sessionsCount} sess.`}>Focus</Row>
            </dl>
          </Shell>
        );

      case 'cards_stat':
        return (
          <Shell
            title="Cartes à réviser"
            meta={
              <button
                type="button"
                onClick={() => onNavigateSection('flashcards')}
                className="inline-flex items-center gap-0.5 text-[var(--primary)] hover:underline"
              >
                Réviser <ArrowUpRightIcon className="size-3" />
              </button>
            }
          >
            <Big unit="dues">{stats.dueCards}</Big>
            <dl className="mt-auto space-y-1.5">
              <Row value={activeDecks.length}>
                <Dot tone={stats.dueCards > 0 ? 'warn' : 'ok'} />
                Decks actifs
              </Row>
              <Row value={`${snapshot.recallMasteryRate}%`}>Rétention</Row>
            </dl>
          </Shell>
        );

      case 'xp_level':
        return (
          <Shell
            title="Progression & Niveau"
            meta={<span>{streakInfo.currentStreak} j de série</span>}
          >
            <div className="my-auto">
              <XpLevelBar
                totalXp={totalXp}
                streakDays={streakInfo.currentStreak}
              />
            </div>
          </Shell>
        );

      case 'quick_tools':
        return (
          <Shell title="Outils Nova & Révision" meta="accès direct">
            <div className="mt-auto grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={(e) =>
                  flyPipAndRun(
                    e.currentTarget,
                    { mood: 'read', label: 'Scanner' },
                    onOpenCameraScanner
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.02] hover:border-[var(--primary)]/50 hover:bg-[var(--muted)] active:scale-[0.98]"
              >
                <CameraIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span className="truncate">Scanner exo</span>
              </button>
              <button
                type="button"
                onClick={(e) =>
                  flyPipAndRun(
                    e.currentTarget,
                    { mood: 'thinking', label: 'Pas à pas' },
                    onOpenStepSolverInNova
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.02] hover:border-[var(--primary)]/50 hover:bg-[var(--muted)] active:scale-[0.98]"
              >
                <ListChecksIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span className="truncate">Pas à pas</span>
              </button>
              <button
                type="button"
                onClick={(e) =>
                  flyPipAndRun(
                    e.currentTarget,
                    { mood: 'happy', label: 'Examen' },
                    onOpenExamModeInNova
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.02] hover:border-[var(--primary)]/50 hover:bg-[var(--muted)] active:scale-[0.98]"
              >
                <GraduationCapIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span className="truncate">Mode examen</span>
              </button>
              <button
                type="button"
                onClick={(e) =>
                  flyPipAndRun(
                    e.currentTarget,
                    { mood: 'read', label: 'Fiche' },
                    onOpenRevisionSheetModal
                  )
                }
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.02] hover:border-[var(--primary)]/50 hover:bg-[var(--muted)] active:scale-[0.98]"
              >
                <BookOpenIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span className="truncate">Créer fiche</span>
              </button>
            </div>
          </Shell>
        );

      case 'school_heatmap':
        return (
          <Shell
            title="Activité scolaire (45m)"
            meta={
              <Delta
                value={schoolHeatmap.deltaPercent}
                against="par rapport à hier"
                suffix="vs hier"
              />
            }
          >
            <div className="flex items-baseline justify-between gap-2">
              <Big unit="min auj.">{schoolHeatmap.todayActiveMinutes}</Big>
              <span className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                Pic {schoolHeatmap.peakSlotClock}
              </span>
            </div>
            <div className="mt-auto">
              <div
                role="img"
                aria-label={`Heatmap scolaire sur 5 jours par tranches de 45 minutes. ${schoolHeatmap.todayActiveMinutes} minutes aujourd'hui.`}
                className="grid grid-cols-1 items-center gap-x-2.5 gap-y-[3px] @[360px]:grid-cols-[auto_minmax(0,1fr)]"
              >
                {schoolHeatmap.days.map((row) => (
                  <Fragment key={row.dateKey}>
                    <span
                      aria-hidden="true"
                      className={`hidden font-mono text-[10.5px] leading-none @[360px]:block ${
                        row.isToday
                          ? 'font-semibold text-[var(--foreground)]'
                          : 'text-[var(--muted-foreground)]'
                      }`}
                    >
                      {row.dayLabel}
                    </span>
                    <span className="grid grid-cols-[repeat(32,minmax(0,1fr))] gap-[2.5px]">
                      {row.cells.map((cell) => (
                        <span
                          key={cell.slot}
                          title={
                            cell.isFuture
                              ? undefined
                              : `${row.dayLabel} ${cell.clockLabel} · ${cell.focusMins}m Focus, ${cell.plannedMins}m cours/planning`
                          }
                          className={`aspect-square rounded-[2px] transition-colors ${
                            cell.isNow
                              ? 'bg-emerald-500 ring-1 ring-[var(--foreground)]/40'
                              : HEAT[cell.level]
                          }`}
                        />
                      ))}
                    </span>
                  </Fragment>
                ))}
                <span aria-hidden="true" className="hidden @[360px]:block" />
                <span
                  aria-hidden="true"
                  className="mt-1 hidden grid-cols-4 font-mono text-[10px] text-[var(--muted-foreground)] @[360px]:grid"
                >
                  {schoolHeatmap.hoursLegend.map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </span>
              </div>
            </div>
          </Shell>
        );

      case 'weekly_bars':
        return (
          <Shell
            title="Analytique hebdo"
            meta={
              activeBar ? (
                <span>
                  {activeBar.fullLabel.slice(0, 3)} ·{' '}
                  {activeBar.actualMinutes > 0
                    ? `${activeBar.actualMinutes}m`
                    : `${activeBar.plannedMinutes}m prévu`}
                </span>
              ) : null
            }
          >
            <ol className="mt-auto grid h-[128px] grid-cols-7 gap-2 pt-2">
              {snapshot.weeklyPlanSeries.map((bar, i) => {
                const fillKind = bar.isPlannedOnly
                  ? 'fy-hatch'
                  : bar.isToday
                    ? 'bg-[var(--fy-strong)]'
                    : bar.actualMinutes >= 45
                      ? 'bg-[var(--fy-700)]'
                      : 'bg-[var(--fy-400)]';
                return (
                  <li key={bar.dateKey} className="grid min-w-0 grid-rows-[1fr_auto] gap-1.5">
                    <button
                      type="button"
                      onPointerEnter={() => setSelectedDayIdx(i)}
                      onClick={() => setSelectedDayIdx(i)}
                      style={{ height: `${bar.percent}%` }}
                      aria-label={`${bar.fullLabel}: ${bar.actualMinutes} min Focus`}
                      className="fy-focus relative min-h-5 w-full self-end overflow-hidden rounded-full"
                    >
                      <motion.span
                        initial={{ y: '101%' }}
                        animate={{ y: '0%' }}
                        transition={{ duration: 0.65, ease: E_P4, delay: 0.08 + i * 0.04 }}
                        className={`absolute inset-0 rounded-[inherit] ${fillKind}`}
                      />
                    </button>
                    <span
                      className={`text-center font-mono text-[11px] ${
                        activeBarIdx === i
                          ? 'font-semibold text-[var(--foreground)]'
                          : 'text-[var(--muted-foreground)]'
                      }`}
                    >
                      {bar.shortLabel}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Shell>
        );

      case 'time_tracker':
        return (
          <div className="fy-swirl flex h-full flex-col p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-[12px] tracking-[0.08em] text-white/80 uppercase">
                Time Tracker · Focus
              </h3>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                {timer.phase === 'work' ? `Focus ${timer.workMinutes}m` : `Pause ${timer.breakMinutes}m`}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px] text-white/80">
              <select
                value={timer.activeSubject}
                onChange={(e) => onChangeTimerSubject(e.target.value)}
                aria-label="Matière du minuteur Focus"
                data-no-drag="true"
                className="max-w-[165px] truncate rounded-lg bg-white/10 px-2.5 py-1.5 text-[12px] font-medium text-white outline-none"
              >
                {['Général', ...profile.subjects.filter((s) => s !== 'Général')].map((subj) => (
                  <option key={subj} value={subj} className="text-black">
                    {subj}
                  </option>
                ))}
              </select>
              <div className="flex gap-1">
                {[25, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeWorkMinutes(m)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors ${
                      timer.workMinutes === m
                        ? 'bg-white text-[var(--fy-950)] font-semibold'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            {linkedTask && (
              <p className="mt-2 truncate text-center text-[11.5px] text-white/85">
                Lié à : {linkedTask.title}
              </p>
            )}

            <p
              role="timer"
              aria-label={`Temps restant ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`}
              className="my-auto flex justify-center font-mono text-[44px] font-semibold tracking-[-0.02em] tabular-nums"
            >
              <span aria-hidden="true" className="flex">
                {clockDigits.map((d, i) => (
                  <span key={i} className="flex">
                    {i === 2 ? <span className="px-[0.03em]">:</span> : null}
                    <Digit d={d} />
                  </span>
                ))}
              </span>
            </p>

            <div className="mt-auto flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onToggleTimerRun}
                aria-label={timer.isRunning ? 'Mettre en pause' : 'Démarrer Focus'}
                className="grid h-[46px] w-[46px] place-items-center rounded-full bg-[#f1f8f3] text-[var(--fy-950)] transition-transform hover:scale-105"
              >
                {timer.isRunning ? (
                  <PauseIcon className="size-5" fill="currentColor" strokeWidth={0} />
                ) : (
                  <PlayIcon className="size-5 translate-x-px" fill="currentColor" strokeWidth={0} />
                )}
              </button>

              <button
                type="button"
                onClick={onCompleteWorkNow}
                title="Valider et enregistrer la session Focus"
                aria-label="Valider et enregistrer la session Focus"
                className="grid h-[46px] w-[46px] place-items-center rounded-full bg-[#d63a3a] text-[#f1f8f3] transition-transform hover:scale-105"
              >
                {timer.phase === 'work' ? (
                  <CheckIcon className="size-5" strokeWidth={2.5} />
                ) : (
                  <SquareIcon className="size-4" fill="currentColor" strokeWidth={0} />
                )}
              </button>

              <button
                type="button"
                onClick={onResetTimer}
                title="Réinitialiser le minuteur"
                aria-label="Réinitialiser le minuteur"
                className="grid h-[40px] w-[40px] place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
              >
                <RotateCcwIcon className="size-4" />
              </button>
            </div>
          </div>
        );

      case 'next_reminder':
        return (
          <Shell
            title="Prochain rappel"
            meta={
              <button
                type="button"
                onClick={() => onNavigateSection('calendar')}
                className="text-[var(--primary)] hover:underline"
              >
                Agenda →
              </button>
            }
          >
            {nextReminder ? (
              <div className="flex h-full flex-col justify-between gap-2">
                <div>
                  <p className="truncate text-[15px] font-semibold text-[var(--foreground)]">
                    {nextReminder.title}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--muted-foreground)]">
                    <SubjectIcon
                      subject={nextReminder.subject}
                      subjectColors={settings.subjectColors}
                      className="size-3.5 shrink-0"
                      colored
                    />
                    <span className="truncate">
                      {nextReminder.subject} · {nextReminder.subtitle}
                    </span>
                  </p>
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (nextReminder.kind === 'task') {
                        onAssignTaskToFocus(nextReminder.task);
                      } else {
                        onChangeTimerSubject(nextReminder.subject);
                        if (!timer.isRunning) onToggleTimerRun();
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[12px] font-medium text-[var(--primary-foreground)] transition-all duration-150 hover:scale-[1.02] hover:opacity-90 active:scale-[0.98]"
                  >
                    <PlayIcon className="size-3.5" fill="currentColor" strokeWidth={0} />
                    <span>Lancer Focus</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      flyPipAndRun(
                        e.currentTarget,
                        { mood: 'thinking', label: 'Préparer' },
                        () =>
                          onAskNova(
                            nextReminder.subject,
                            `Prépare-moi efficacement pour « ${nextReminder.title} » (${nextReminder.subject}) : notions clés, méthode rapide et pièges à éviter.`,
                            'explain'
                          )
                      )
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.02] hover:bg-[var(--muted)] active:scale-[0.98]"
                  >
                    <SparklesIcon className="size-3.5 text-[var(--primary)]" />
                    <span>Préparer Nova AI</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between gap-2">
                <p className="text-[12.5px] text-[var(--muted-foreground)]">
                  Aucun créneau ni devoir urgent planifié pour le moment.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateSection('calendar')}
                  className="mt-auto inline-flex h-8 w-fit items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[12px] font-medium text-[var(--primary-foreground)]"
                >
                  <PlusIcon className="size-3.5" />
                  <span>Planifier un créneau</span>
                </button>
              </div>
            )}
          </Shell>
        );

      case 'courses_decks':
        return (
          <Shell
            title="Cours & Cartes"
            meta={
              <button
                type="button"
                onClick={() => onNavigateSection('courses')}
                className="text-[var(--primary)] hover:underline"
              >
                Bibliothèque →
              </button>
            }
          >
            {essentialItems.length > 0 ? (
              <dl className="mt-auto space-y-2">
                {essentialItems.map((entry) => (
                  <Row key={entry.id} value={entry.meta}>
                    <Dot tone={entry.tone} />
                    <button
                      type="button"
                      onClick={() => onNavigateSection(entry.section)}
                      className="truncate text-left hover:text-[var(--primary)] hover:underline"
                    >
                      {entry.title}
                    </button>
                  </Row>
                ))}
              </dl>
            ) : (
              <p className="my-auto text-[12.5px] text-[var(--muted-foreground)]">
                Ajoute un chapitre dans Matières &amp; Cours ou crée un deck de flashcards.
              </p>
            )}
          </Shell>
        );

      case 'subjects_nova':
        return (
          <Shell
            title="Matières & Nova AI"
            meta={
              <button
                type="button"
                onClick={() => onNavigateSection('nova')}
                className="text-[var(--primary)] hover:underline"
              >
                Ouvrir chat →
              </button>
            }
          >
            {subjectCoordination.length > 0 ? (
              <dl className="mt-auto space-y-2">
                {subjectCoordination.map((row) => (
                    <Row
                      key={row.subject}
                      value={`${row.openTasks} dev. · ${row.dueCards} c.`}
                    >
                      <SubjectIcon
                        subject={row.subject}
                        subjectColors={settings.subjectColors}
                        className="size-3.5 shrink-0"
                        colored
                      />
                      <button
                        type="button"
                        onClick={(e) =>
                          flyPipAndRun(
                            e.currentTarget,
                            { mood: 'thinking', label: row.subject.slice(0, 12) },
                            () =>
                              onAskNova(
                                row.subject,
                                `Analyse ma situation en ${row.subject} (${row.chapCount} chapitre(s), ${row.openTasks} devoir(s) actif(s), ${row.dueCards} carte(s) à revoir) et propose un plan d'action court pour cette semaine.`,
                                'explain'
                              )
                          )
                        }
                        className="truncate text-left hover:text-[var(--primary)] hover:underline"
                      >
                        {row.subject}
                      </button>
                    </Row>
                ))}
              </dl>
            ) : (
              <p className="my-auto text-[12.5px] text-[var(--muted-foreground)]">
                Aucune matière ne correspond au filtre.
              </p>
            )}
          </Shell>
        );

      case 'tasks_gauge':
        return (
          <Shell
            title="Progression devoirs"
            meta={`${stats.completed}/${stats.total} finis`}
          >
            <div className="flex h-full items-center justify-between gap-4">
              <div className="shrink-0">
                <ProgressGauge
                  completed={stats.completed}
                  inProgress={stats.inProgress}
                  todo={stats.todo}
                  total={stats.total}
                />
              </div>
              <dl className="min-w-0 flex-1 space-y-1.5">
                <Row value={stats.completed}>
                  <Dot tone="ok" />
                  Terminés
                </Row>
                <Row value={stats.inProgress}>
                  <Dot tone="warn" />
                  En cours
                </Row>
                <Row value={stats.todo}>
                  <Dot tone="idle" />
                  À faire
                </Row>
              </dl>
            </div>
          </Shell>
        );

      case 'study_uptime':
        return (
          <Shell title="Assiduité 30j" meta="30j">
            <Big unit="assiduité" unitWide>
              {uptime30.rate}%
            </Big>
            <p className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--foreground)]">
              <Dot tone={uptime30.activeCount >= 10 ? 'ok' : 'warn'} pulse />
              <span className="truncate">
                {uptime30.activeCount} jour{uptime30.activeCount > 1 ? 's' : ''} actif{uptime30.activeCount > 1 ? 's' : ''}
              </span>
            </p>
            <div className="mt-auto">
              <div
                role="img"
                aria-label={`Assiduité sur 30 jours : ${uptime30.activeCount} jours actifs.`}
                className="flex h-5 gap-[2px] @[240px]:h-6"
              >
                {uptime30.days.map((active, i) => (
                  <span
                    key={i}
                    className={`flex-1 rounded-[1.5px] ${
                      active ? 'bg-[var(--primary)]' : 'bg-[var(--foreground)]/12'
                    }`}
                  />
                ))}
              </div>
            </div>
          </Shell>
        );

      case 'focus_volume_14d':
        return (
          <Shell
            title="Volume Focus 14j"
            meta={<Delta value={focus14Days.delta} against="vs semaine préc." suffix="7j" />}
          >
            <Big unit="min">{focus14Days.total}</Big>
            <div
              role="img"
              aria-label={`Volume Focus des 14 derniers jours : ${focus14Days.total} minutes.`}
              className="mt-auto flex h-11 items-end gap-[3px]"
            >
              {focus14Days.vals.map((val, i) => (
                <span
                  key={i}
                  title={`J-${13 - i} : ${val} min`}
                  className={`flex-1 rounded-full transition-[height] duration-500 ${
                    i === focus14Days.vals.length - 1
                      ? 'bg-[var(--primary)]'
                      : val > 0
                        ? 'bg-[var(--primary)]/45'
                        : 'bg-[var(--foreground)]/12'
                  }`}
                  style={{ height: `${Math.max(12, Math.round((val / focus14Days.max) * 100))}%` }}
                />
              ))}
            </div>
          </Shell>
        );

      case 'weak_points': {
        const totalAlerts = stats.overdueTasks + stats.urgentTasks + stats.hardReviews;
        return (
          <Shell title="Points fragiles" meta="suivi">
            <Big unit="alertes">{totalAlerts}</Big>
            <dl className="mt-auto space-y-1.5">
              <Row value={stats.overdueTasks}>
                <Dot tone={stats.overdueTasks > 0 ? 'err' : 'idle'} />
                En retard
              </Row>
              <Row value={stats.urgentTasks}>
                <Dot tone={stats.urgentTasks > 0 ? 'warn' : 'idle'} />
                Urgents (&lt;24h)
              </Row>
              <Row value={stats.hardReviews}>
                <Dot tone={stats.hardReviews > 0 ? 'warn' : 'idle'} />
                Cartes difficiles
              </Row>
            </dl>
          </Shell>
        );
      }

      case 'live_traces': {
        const latest = xpEvents.slice(0, 4);
        return (
          <Shell
            title="Journal en direct"
            meta={
              <span className="flex items-center gap-1.5">
                <Dot tone="ok" pulse />
                actif
              </span>
            }
          >
            <Big unit="XP total">{totalXp}</Big>
            {latest.length > 0 ? (
              <ol className="mt-auto space-y-1.5 text-[12px]">
                {latest.map((ev, i) => (
                  <li
                    key={ev.id}
                    className={`grid grid-cols-[8px_minmax(0,1fr)_52px] items-center gap-2 ${
                      i === 0 ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]'
                    } ${i >= 3 ? 'hidden @[460px]:grid' : ''}`}
                  >
                    <Dot tone={i === 0 ? 'ok' : 'idle'} />
                    <span className="truncate">{ev.label}</span>
                    <span className="text-right font-mono tabular-nums text-[var(--primary)]">
                      +{ev.xp} XP
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-auto text-[12px] text-[var(--muted-foreground)]">
                Termine un devoir, une session Focus ou un scan pour voir les traces XP ici.
              </p>
            )}
          </Shell>
        );
      }

      case 'subject_time_share':
        return (
          <Shell title="Temps par matière" meta="7 derniers j.">
            <Big unit="min">{snapshot.totalFocusMinutes}</Big>
            {subjectTimeShare.length > 0 ? (
              <>
                <dl className="mt-auto grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {subjectTimeShare.map((m) => (
                    <Row key={m.name} value={`${Math.round(m.share * 100)}%`}>
                      <SubjectIcon
                        subject={m.name}
                        subjectColors={settings.subjectColors}
                        className="size-3.5 shrink-0"
                        colored
                      />
                      <span className="truncate">{m.name}</span>
                    </Row>
                  ))}
                </dl>
                <div className="mt-2.5 flex h-[4px] gap-[3px]">
                  {subjectTimeShare.map((m) => (
                    <span
                      key={m.name}
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, Math.round(m.share * 100))}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-auto text-[12px] text-[var(--muted-foreground)]">
                Lance le minuteur Focus sur une matière pour afficher la répartition.
              </p>
            )}
          </Shell>
        );

      default:
        return null;
    }
  };

  const firstName = profile.firstName.trim();

  return (
    <div className="flex-1 overflow-y-auto bg-black text-white px-4 py-6 pb-24 md:px-8 md:py-7">
      <div className="mx-auto max-w-[1360px] space-y-5">
        {/* Top Utility Search + Notifications + XP/Streak */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[360px]">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer matières, cours ou cartes..."
              className="h-10 w-full rounded-full border border-[var(--border)] bg-[var(--card)] pl-10 pr-4 text-[13px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--fy-600)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              <SlidersHorizontalIcon className="size-3.5 text-[var(--primary)]" />
              <span>Widgets ({gridItems.length})</span>
            </button>
            <NotificationBell
              tasks={tasks}
              scheduleEvents={scheduleEvents}
              decks={decks}
              notifications={settings.notifications}
              weeklyFocusMinutes={snapshot.totalFocusMinutes}
              weeklyGoalHours={profile.weeklyGoalHours}
              hasUpdateAvailable={hasUpdateAvailable}
              onNavigateSection={onNavigateSection}
            />
          </div>
        </div>

        {/* View Head */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="xelup-kicker">
              Espace d&apos;étude modulaire · {profile.level}
            </span>
            <h1 className="mt-1 text-[26px] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--foreground)] sm:text-[32px]">
              {firstName ? `Tableau de bord · ${firstName}` : 'Tableau de bord'}
            </h1>
            <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
              <span className="[@media(pointer:coarse)]:hidden">
                Glissez et déposez les widgets pour organiser votre tableau de bord selon vos priorités.
              </span>
              <span className="hidden [@media(pointer:coarse)]:inline">
                Maintenez un widget puis déplacez-le pour réorganiser la grille.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateSection('tasks')}
              className="fy-primary fy-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
            >
              <PlusIcon className="size-3.5" />
              <span>Nouveau devoir</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('calendar')}
              className="fy-ghost fy-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
            >
              <CalendarDaysIcon className="size-3.5" />
              <span>Emploi du temps</span>
            </button>
            <button
              type="button"
              onClick={(e) =>
                flyPipAndRun(
                  e.currentTarget,
                  { mood: 'thinking', label: 'Bilan' },
                  () =>
                    onAskNova(
                      profile.subjects[0] ?? 'Général',
                      'Fais un bilan synthétique de mon tableau de bord XELUP (devoirs urgents, créneaux de mon emploi du temps, cartes dues et progression Focus) et donne-moi mes 3 priorités du jour.',
                      'explain'
                    )
                )
              }
              className="fy-chip fy-focus inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--card)] px-3.5 text-[12.5px] font-medium text-[var(--foreground)] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
            >
              <SparklesIcon className="size-3.5 text-[var(--fy-text)]" />
              <span>Bilan Nova AI</span>
            </button>
          </div>
        </div>

        <PipFlightOverlay flights={pipFlights} accentColor={settings.accentColor} />

        {/* Slim Floating Pip & Interactive Scanner / Nova Studio Strip */}
        {(() => {
          const basePipMood: PipMood =
            floatingMood ??
            (stats.overdueTasks > 0
              ? 'error'
              : timer.isRunning
                ? 'read'
                : stats.completed > 0
                  ? 'happy'
                  : 'wave');
          const dashStatusText =
            stats.overdueTasks > 0
              ? `${stats.overdueTasks} devoir${stats.overdueTasks > 1 ? 's' : ''} urgent${stats.overdueTasks > 1 ? 's' : ''}`
              : timer.isRunning
                ? `Focus actif · ${timer.activeSubject}`
                : nextReminder
                  ? `Prochain : ${nextReminder.title}`
                  : 'Clique sur un outil pour y envoyer Pip';
          const primarySubject = profile.subjects[0] ?? 'Général';
          return (
            <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)]/90 px-4 py-2.5 shadow-[var(--shadow-card)] backdrop-blur-xs">
              <div className="flex items-center gap-3 min-w-0">
                <motion.div
                  ref={pipAnchorRef}
                  animate={{ y: [-3, 3, -3] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative flex shrink-0 items-center justify-center"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-2 rounded-full opacity-25 blur-md"
                    style={{ backgroundColor: settings.accentColor }}
                  />
                  <PipMascot
                    mood={basePipMood}
                    accentColor={settings.accentColor}
                    size="sm"
                    title="Pip · Mascotte Nova AI (cliquer pour coucou)"
                  />
                </motion.div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--primary)]">
                      Pip · Studio rapide
                    </span>
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: settings.accentColor }}
                    />
                  </div>
                  <p className="truncate text-[12.5px] font-medium text-[var(--foreground)]">
                    {dashStatusText}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) =>
                    flyPipAndRun(
                      e.currentTarget,
                      { mood: 'read', label: 'Scanner' },
                      onOpenCameraScanner
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[12px] font-medium text-[var(--primary-foreground)] shadow-xs transition-all duration-150 hover:scale-[1.03] hover:opacity-95 active:scale-[0.97]"
                >
                  <CameraIcon className="size-3.5" />
                  <span>Scanner exercice</span>
                </button>
                <button
                  type="button"
                  onClick={(e) =>
                    flyPipAndRun(
                      e.currentTarget,
                      { mood: 'thinking', label: 'Expliquer' },
                      () =>
                        onAskNova(
                          primarySubject,
                          `Explique-moi clairement une notion essentielle de ${primarySubject} avec un exemple concret et les pièges à éviter.`,
                          'explain'
                        )
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-[var(--primary)]/45 hover:bg-[var(--muted)] active:scale-[0.97]"
                >
                  <SparklesIcon className="size-3.5 text-[var(--primary)]" />
                  <span>Expliquer</span>
                </button>
                <button
                  type="button"
                  onClick={(e) =>
                    flyPipAndRun(
                      e.currentTarget,
                      { mood: 'thinking', label: 'Pas à pas' },
                      onOpenStepSolverInNova
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-[var(--primary)]/45 hover:bg-[var(--muted)] active:scale-[0.97]"
                >
                  <ListChecksIcon className="size-3.5 text-[var(--primary)]" />
                  <span>Pas à pas</span>
                </button>
                <button
                  type="button"
                  onClick={(e) =>
                    flyPipAndRun(
                      e.currentTarget,
                      { mood: 'happy', label: 'Examen' },
                      onOpenExamModeInNova
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-[var(--primary)]/45 hover:bg-[var(--muted)] active:scale-[0.97]"
                >
                  <GraduationCapIcon className="size-3.5 text-[var(--primary)]" />
                  <span>Mode examen</span>
                </button>
                <button
                  type="button"
                  onClick={(e) =>
                    flyPipAndRun(
                      e.currentTarget,
                      { mood: 'read', label: 'Fiche' },
                      onOpenRevisionSheetModal
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-[var(--primary)]/45 hover:bg-[var(--muted)] active:scale-[0.97]"
                >
                  <BookOpenIcon className="size-3.5 text-[var(--primary)]" />
                  <span>Créer fiche</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Draggable Modular Widget Grid */}
        <DraggableWidgetGrid
          items={gridItems}
          onChange={handleGridOrderChange}
          renderItem={(item) => renderWidget(item)}
          maxColumns={4}
          cellSize={220}
          gap={12}
          radius={20}
        />
      </div>

      {/* Dashboard Widget Customizer Modal */}
      <AnimatePresence>
        {customizeOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-widgets-modal-title"
            onClick={() => setCustomizeOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]"
              onClick={(e) => e.stopPropagation()}
            >
              <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
                <div>
                  <h2
                    id="dashboard-widgets-modal-title"
                    className="text-[15.5px] font-semibold text-[var(--foreground)]"
                  >
                    Personnaliser les widgets du Dashboard
                  </h2>
                  <p className="text-[12px] text-[var(--muted-foreground)]">
                    Activez, masquez ou redimensionnez les modules affichés sur votre tableau de bord.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                  aria-label="Fermer"
                >
                  <XIcon className="size-4" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {DASHBOARD_WIDGET_CATALOG.map((meta) => {
                  const cfg = widgetConfigs.find((w) => w.id === meta.id) ?? {
                    id: meta.id,
                    size: meta.defaultSize,
                    enabled: meta.defaultEnabled,
                  };
                  return (
                    <div
                      key={meta.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-semibold text-[var(--foreground)]">
                            {meta.title}
                          </span>
                          <span className="rounded-md bg-[var(--muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)] uppercase">
                            {meta.category}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[var(--muted-foreground)]">
                          {meta.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--card)] p-0.5">
                          {(['sm', 'wide', 'tall', 'lg'] as const).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              disabled={!cfg.enabled}
                              onClick={() => changeWidgetSize(meta.id, sz)}
                              className={`rounded-md px-2 py-1 font-mono text-[10.5px] transition-colors disabled:opacity-40 ${
                                cfg.size === sz
                                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold'
                                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              {SIZE_LABELS[sz]}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={cfg.enabled}
                          onClick={() => toggleWidgetEnabled(meta.id)}
                          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                            cfg.enabled
                              ? 'bg-[var(--primary)]'
                              : 'bg-[var(--muted)] ring-1 ring-[var(--border)]'
                          }`}
                          aria-label={`${cfg.enabled ? 'Masquer' : 'Afficher'} ${meta.title}`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-xs transition-transform ${
                              cfg.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <footer className="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--muted)]/40 px-5 py-3.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
                    })
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                >
                  <RotateCcwIcon className="size-3.5" />
                  <span>Réinitialiser par défaut</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="inline-flex h-9 items-center rounded-xl bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] hover:opacity-90"
                >
                  Terminer
                </button>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
