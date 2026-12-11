import {
  AwardIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  CompassIcon,
  FlameIcon,
  LockIcon,
  SparklesIcon,
  TargetIcon,
  TimerIcon,
  TrendingUpIcon,
  TrophyIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Fragment, useMemo, useState } from 'react';
import {
  buildAnalyticsSnapshot,
  buildSchoolHeatmapData,
  computeStreak,
  computeXpLevel,
} from '../lib/analytics';
import { cn } from '../lib/utils';
import { PipMascot } from './PipMascot';
import { SubjectIcon } from './SubjectIcon';
import { XpLevelBar } from './XpLevelBar';
import type { StudentProfile, XelupSection } from '../types/chat';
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

interface AnalyticsViewProps {
  profile: StudentProfile;
  focusSessions: FocusSession[];
  tasks: StudyTask[];
  decks: FlashcardDeck[];
  chapters: CourseChapter[];
  reviewLogs: ReviewLogEntry[];
  xpEvents: ActivityEvent[];
  scheduleEvents?: ScheduleEvent[];
  weekStart?: 0 | 1;
  accentColor?: string;
  subjectColors?: Record<string, string>;
  streakGoalDays: StreakGoalDays;
  onChangeStreakGoal: (days: StreakGoalDays) => void;
  onNavigateSection: (section: XelupSection) => void;
  onAnalyzeAnalyticsWithNova?: () => void;
}

function formatHoursMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

export function AnalyticsView({
  profile,
  focusSessions,
  tasks,
  decks,
  chapters,
  reviewLogs,
  xpEvents,
  scheduleEvents = [],
  weekStart = 1,
  accentColor = '#1e5b43',
  subjectColors,
  streakGoalDays,
  onChangeStreakGoal,
  onNavigateSection,
  onAnalyzeAnalyticsWithNova,
}: AnalyticsViewProps) {
  const [timeframe, setTimeframe] = useState<'week' | 'month'>('week');
  const [showTourGuide, setShowTourGuide] = useState(false);
  const [isTrophiesExpanded, setIsTrophiesExpanded] = useState(false);

  const snapshot = useMemo(
    () =>
      buildAnalyticsSnapshot({
        timeframe,
        profile,
        focusSessions,
        tasks,
        decks,
        chapters,
        reviewLogs,
        xpEvents,
        streakGoalDays,
        scheduleEvents,
        weekStart,
      }),
    [
      timeframe,
      profile,
      focusSessions,
      tasks,
      decks,
      chapters,
      reviewLogs,
      xpEvents,
      streakGoalDays,
      scheduleEvents,
      weekStart,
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
    [focusSessions, scheduleEvents, reviewLogs, xpEvents]
  );

  const plannedWeekMinutes = useMemo(
    () => snapshot.weeklyPlanSeries.reduce((s, d) => s + d.plannedMinutes, 0),
    [snapshot.weeklyPlanSeries]
  );
  const actualWeekMinutes = useMemo(
    () => snapshot.weeklyPlanSeries.reduce((s, d) => s + d.actualMinutes, 0),
    [snapshot.weeklyPlanSeries]
  );

  const totalXp = useMemo(
    () => xpEvents.reduce((sum, e) => sum + e.xp, 0),
    [xpEvents]
  );
  const xpState = useMemo(() => computeXpLevel(totalXp), [totalXp]);
  const streakInfo = useMemo(
    () => computeStreak(focusSessions, reviewLogs, xpEvents),
    [focusSessions, reviewLogs, xpEvents]
  );

  const dayDeltaMinutes = snapshot.todayMinutes - snapshot.yesterdayMinutes;
  const maxDailyMins = Math.max(
    1,
    ...snapshot.dailySeries.map((d) => d.minutes)
  );
  const dueCardsCount = decks.reduce(
    (sum, d) => sum + d.cards.filter((c) => c.nextReviewAt <= Date.now()).length,
    0
  );
  const urgentTasksCount = tasks.filter((t) => {
    if (!t.dueDate || t.status === 'completed') return false;
    const diff = new Date(t.dueDate).getTime() - Date.now();
    return diff <= 86_400_000;
  }).length;

  const mascotMood: 'energized' | 'steady' | 'start' =
    streakInfo.currentStreak >= 3 || snapshot.todayMinutes >= 25
      ? 'energized'
      : totalXp > 0
        ? 'steady'
        : 'start';

  const mascotMessage = useMemo(() => {
    const name = profile.firstName.trim() || 'toi';
    if (urgentTasksCount > 0) {
      return `${name}, tu as ${urgentTasksCount} échéance(s) à moins de 24 h. Lance un cycle Focus de 25 min sur ton devoir prioritaire.`;
    }
    if (dueCardsCount > 0) {
      return `Bravo pour ta régularité ! ${dueCardsCount} flashcard(s) sont prêtes pour ton rappel actif aujourd’hui.`;
    }
    if (snapshot.todayMinutes > 0) {
      return `Belle lancée : ${snapshot.todayMinutes} min de concentration vérifiées aujourd’hui. Continue à ton rythme !`;
    }
    return `Salut ${name} ! Démarre une session Focus ou révise un deck pour allumer ta flamme du jour et gagner tes premiers XP.`;
  }, [
    dueCardsCount,
    profile.firstName,
    snapshot.todayMinutes,
    urgentTasksCount,
  ]);

  // SVG Gauge Geometry
  const gaugeRadius = 46;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset =
    gaugeCircumference * (1 - Math.min(100, snapshot.globalScore) / 100);

  const unlockedTrophiesCount = snapshot.trophies.filter((t) => t.unlocked).length;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 md:px-8">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
            Rapports, Analytique &amp; Progression
          </h1>
          <p className="text-[12px] text-[var(--muted-foreground)] tabular-nums">
            Niveau {xpState.level} · {totalXp} XP · Série de {streakInfo.currentStreak} jour{streakInfo.currentStreak > 1 ? 's' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onAnalyzeAnalyticsWithNova && (
            <button
              type="button"
              onClick={onAnalyzeAnalyticsWithNova}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12.5px] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <SparklesIcon className="size-3.5" />
              <span>Analyser avec Nova AI</span>
            </button>
          )}

          {/* Weekly / Monthly Filter */}
          <div className="flex items-center rounded-xl bg-[var(--muted)] p-1">
            <button
              type="button"
              onClick={() => setTimeframe('week')}
              className={cn(
                'h-8 rounded-lg px-3 text-[12.5px] font-medium transition-colors',
                timeframe === 'week'
                  ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              7 jours
            </button>
            <button
              type="button"
              onClick={() => setTimeframe('month')}
              className={cn(
                'h-8 rounded-lg px-3 text-[12.5px] font-medium transition-colors',
                timeframe === 'month'
                  ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              30 jours
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6 pb-20 md:px-8">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Top Row: Mascot + Streak/XP + Global Productivity Gauge (/100) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Mascot Xel + XP + Streak Goal (7 / 15 / 30 days) */}
            <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 lg:col-span-8 space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <PipMascot
                    mood={
                      mascotMood === 'energized'
                        ? 'happy'
                        : mascotMood === 'steady'
                          ? 'wave'
                          : 'idle'
                    }
                    accentColor={accentColor}
                    size="sm"
                    title="Pip · Assistant Nova AI"
                  />
                  <div>
                    <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--primary)]">
                      <span>Pip · Ton assistant Nova AI</span>
                    </div>
                    <p className="mt-1 text-[14px] leading-relaxed text-[var(--foreground)]">
                      {mascotMessage}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowTourGuide((prev) => !prev)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] whitespace-nowrap"
                >
                  <CompassIcon className="size-3.5 text-[var(--primary)]" />
                  <span>{showTourGuide ? 'Fermer le guide' : 'Guide XELUP'}</span>
                </button>
              </div>

              {showTourGuide && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3.5 sm:grid-cols-2">
                  {[
                    {
                      sec: 'nova' as XelupSection,
                      title: '1. Nova AI',
                      desc: 'Pose tes questions par matière, résous des exercices en photo et crée fiches ou quiz.',
                    },
                    {
                      sec: 'courses' as XelupSection,
                      title: '2. Matières & Cours',
                      desc: 'Classe tes PDF, notes Markdown et fiches par chapitre avec corbeille 30 jours.',
                    },
                    {
                      sec: 'tasks' as XelupSection,
                      title: '3. Tâches & Emploi du temps',
                      desc: 'Pilote tes devoirs en Kanban, planifie tes créneaux et mesure ton temps Focus.',
                    },
                    {
                      sec: 'flashcards' as XelupSection,
                      title: '4. Annales & Cartes',
                      desc: 'Entraîne-toi sur les sujets corrigés avec pièges et 7 formats de flashcards.',
                    },
                  ].map((item) => (
                    <button
                      key={item.sec}
                      type="button"
                      onClick={() => onNavigateSection(item.sec)}
                      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-left transition-colors hover:border-[var(--primary)]/50"
                    >
                      <div className="text-[13px] font-semibold text-[var(--foreground)]">
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[12px] text-[var(--muted-foreground)]">
                        {item.desc}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* XP & Streak Bar */}
              <div className="grid grid-cols-1 gap-5 border-t border-[var(--border)] pt-4 sm:grid-cols-2 sm:items-center">
                <XpLevelBar
                  totalXp={totalXp}
                  streakDays={streakInfo.currentStreak}
                />

                <div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                      <FlameIcon className="size-3.5 text-amber-500" />
                      <span className="tabular-nums">
                        Flamme : {streakInfo.currentStreak} / {streakGoalDays} j
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      {([7, 15, 30] as const).map((goal) => (
                        <button
                          key={goal}
                          type="button"
                          onClick={() => onChangeStreakGoal(goal)}
                          className={cn(
                            'rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors',
                            streakGoalDays === goal
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)]'
                          )}
                        >
                          {goal}j
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-[width] duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((streakInfo.currentStreak / streakGoalDays) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Global Academic Productivity Score (/100) */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-center lg:col-span-4">
              <div className="text-[12px] font-semibold text-[var(--muted-foreground)]">
                Score de productivité académique
              </div>
              <div className="relative my-3 flex items-center justify-center">
                <svg className="size-28 -rotate-90" viewBox="0 0 112 112">
                  <circle
                    cx="56"
                    cy="56"
                    r={gaugeRadius}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={gaugeRadius}
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={gaugeCircumference}
                    strokeDashoffset={gaugeOffset}
                    className="transition-[stroke-dashoffset] duration-500"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="font-mono text-3xl font-bold tracking-tight text-[var(--foreground)] tabular-nums">
                    {snapshot.globalScore}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                    / 100
                  </span>
                </div>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--muted-foreground)]">
                Calculé sur vos sessions Focus, taux de complétion des devoirs et rétention en rappel actif.
              </p>
            </div>
          </div>

          {/* 4 Real-Time KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted-foreground)]">
                <span>Temps d&apos;étude vérifié</span>
                <TimerIcon className="size-4 text-[var(--primary)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--foreground)] tabular-nums">
                {formatHoursMinutes(snapshot.totalFocusMinutes)}
              </div>
              <div className="mt-1 text-[11.5px] text-[var(--muted-foreground)] tabular-nums">
                Aujourd&apos;hui : {snapshot.todayMinutes} min (
                {dayDeltaMinutes >= 0 ? `+${dayDeltaMinutes}` : dayDeltaMinutes} min vs hier)
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted-foreground)]">
                <span>Complétion des devoirs</span>
                <CheckCircle2Icon className="size-4 text-[var(--primary)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--foreground)] tabular-nums">
                {snapshot.taskCompletionRate}%
              </div>
              <div className="mt-1 text-[11.5px] text-[var(--muted-foreground)] tabular-nums">
                {snapshot.completedTasksCount} sur {snapshot.totalTasksCount} devoirs terminés
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted-foreground)]">
                <span>Sessions Focus réussies</span>
                <TargetIcon className="size-4 text-[var(--primary)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--foreground)] tabular-nums">
                {snapshot.sessionsCount}
              </div>
              <div className="mt-1 text-[11.5px] text-[var(--muted-foreground)]">
                Mode Focus activé uniquement
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted-foreground)]">
                <span>Maîtrise rappel actif</span>
                <SparklesIcon className="size-4 text-[var(--primary)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--foreground)] tabular-nums">
                {snapshot.recallMasteryRate}%
              </div>
              <div className="mt-1 text-[11.5px] text-[var(--muted-foreground)] tabular-nums">
                {snapshot.microExercisesCount} révision{snapshot.microExercisesCount > 1 ? 's' : ''} sur la période
              </div>
            </div>
          </div>

          {/* 4 In-Depth Visual Modules */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Module 1: Study Time Evolution */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
                    Évolution du temps d&apos;étude
                  </h2>
                  <p className="text-[12px] text-[var(--muted-foreground)]">
                    Comparaison jour par jour ({timeframe === 'week' ? '7 derniers jours' : '30 derniers jours'})
                  </p>
                </div>
                <TrendingUpIcon className="size-4 text-[var(--primary)]" />
              </div>

              {plannedWeekMinutes > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[12px]">
                  <span className="text-[var(--muted-foreground)] tabular-nums">
                    Semaine en cours : <strong className="text-[var(--foreground)]">{formatHoursMinutes(actualWeekMinutes)}</strong> réalisées sur <strong className="text-[var(--foreground)]">{formatHoursMinutes(plannedWeekMinutes)}</strong> planifiées
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('calendar')}
                    className="font-medium text-[var(--primary)] hover:underline"
                  >
                    Ouvrir l&apos;emploi du temps →
                  </button>
                </div>
              )}

              {snapshot.totalFocusMinutes === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-10 text-center text-[12.5px] text-[var(--muted-foreground)]">
                  Aucune session Focus enregistrée sur cette période. Démarre le minuteur dans Tâches ou sur le Dashboard.
                </div>
              ) : (
                <div className="flex h-44 items-end gap-1.5 pt-4">
                  {snapshot.dailySeries.map((day) => {
                    const heightPct = Math.max(
                      day.minutes > 0 ? 8 : 2,
                      Math.round((day.minutes / maxDailyMins) * 100)
                    );
                    return (
                      <div
                        key={day.dateKey}
                        className="group flex flex-1 flex-col items-center gap-1.5"
                        title={`${day.dateKey} : ${day.minutes} min`}
                      >
                        <div className="relative flex h-32 w-full items-end justify-center">
                          <div
                            className={cn(
                              'w-full max-w-[28px] rounded-t-md transition-all',
                              day.minutes > 0
                                ? 'bg-[var(--primary)] group-hover:opacity-85'
                                : 'bg-[var(--muted)]'
                            )}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        {(timeframe === 'week' ||
                          snapshot.dailySeries.indexOf(day) % 5 === 0) && (
                          <span className="font-mono text-[10px] text-[var(--muted-foreground)] tabular-nums">
                            {day.label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Module 2: Subject Breakdown */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
                  Répartition par matière
                </h2>
                <p className="text-[12px] text-[var(--muted-foreground)]">
                  Temps investi sur chaque discipline
                </p>
              </div>

              {snapshot.subjectBreakdown.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-10 text-center text-[12.5px] text-[var(--muted-foreground)]">
                  Les matières travaillées en mode Focus apparaîtront ici avec leur proportion exacte.
                </div>
              ) : (
                <div className="space-y-3">
                  {snapshot.subjectBreakdown.map((item) => (
                    <div key={item.subject} className="space-y-1">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                          <SubjectIcon
                            subject={item.subject}
                            subjectColors={subjectColors}
                            className="size-3.5 shrink-0"
                            colored
                          />
                          <span>{item.subject}</span>
                        </span>
                        <span className="font-mono text-[12px] text-[var(--muted-foreground)] tabular-nums">
                          {formatHoursMinutes(item.minutes)} · {item.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Module 3: School Activity Heatmap (5 days x 32 slots of 45m) */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="xelup-kicker">Heatmap scolaire · Tranches de 45 min</div>
                  <h2 className="mt-1 text-[14px] font-semibold text-[var(--foreground)]">
                    Activité scolaire, cours &amp; focus (5 jours)
                  </h2>
                </div>
                <div className="text-right font-mono text-[12px] tabular-nums">
                  <span
                    className={cn(
                      'font-semibold',
                      schoolHeatmap.deltaPercent >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {schoolHeatmap.deltaPercent >= 0 ? '↑' : '↓'}{' '}
                    {Math.abs(schoolHeatmap.deltaPercent)}% vs hier
                  </span>
                  <div className="text-[11px] text-[var(--muted-foreground)]">
                    Auj. {schoolHeatmap.todayActiveMinutes}m · Pic {schoolHeatmap.peakSlotClock}
                  </div>
                </div>
              </div>

              <div
                role="img"
                aria-label={`Heatmap scolaire sur 5 jours par créneaux de 45 minutes. ${schoolHeatmap.todayActiveMinutes} minutes actives aujourd'hui.`}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-[4px]"
              >
                {schoolHeatmap.days.map((row) => (
                  <Fragment key={row.dateKey}>
                    <span
                      className={cn(
                        'font-mono text-[11px] leading-none tabular-nums',
                        row.isToday
                          ? 'font-semibold text-[var(--foreground)]'
                          : 'text-[var(--muted-foreground)]'
                      )}
                    >
                      {row.dayLabel}
                    </span>
                    <span className="grid grid-cols-[repeat(32,minmax(0,1fr))] gap-[3px]">
                      {row.cells.map((cell) => (
                        <span
                          key={cell.slot}
                          title={
                            cell.isFuture
                              ? `${row.dayLabel} ${cell.clockLabel} · À venir`
                              : `${row.dayLabel} ${cell.clockLabel} · ${cell.focusMins}m Focus, ${cell.plannedMins}m emploi du temps, ${cell.activityCount} action(s)`
                          }
                          className={cn(
                            'aspect-square rounded-[2.5px] transition-colors',
                            cell.isNow
                              ? 'bg-emerald-500 ring-1 ring-[var(--foreground)]/50'
                              : cell.level === 0
                                ? 'bg-[var(--foreground)]/[0.06]'
                                : cell.level === 1
                                  ? 'bg-[var(--primary)]/25'
                                  : cell.level === 2
                                    ? 'bg-[var(--primary)]/45'
                                    : cell.level === 3
                                      ? 'bg-[var(--primary)]/70'
                                      : 'bg-[var(--primary)]'
                          )}
                        />
                      ))}
                    </span>
                  </Fragment>
                ))}
                <span aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="mt-1.5 grid grid-cols-4 font-mono text-[10.5px] text-[var(--muted-foreground)]"
                >
                  {schoolHeatmap.hoursLegend.map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5 font-mono text-[10.5px] text-[var(--muted-foreground)]">
                <span>Vert vif = créneau actuel</span>
                <span className="flex items-center gap-1">
                  <span>Faible</span>
                  <span className="size-2.5 rounded-[2px] bg-[var(--foreground)]/[0.06]" />
                  <span className="size-2.5 rounded-[2px] bg-[var(--primary)]/25" />
                  <span className="size-2.5 rounded-[2px] bg-[var(--primary)]/45" />
                  <span className="size-2.5 rounded-[2px] bg-[var(--primary)]/70" />
                  <span className="size-2.5 rounded-[2px] bg-[var(--primary)]" />
                  <span>Intense</span>
                </span>
              </div>
            </section>

            {/* Module 4: Disciplinary Mastery */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
                  Maîtrise par discipline (Répétition espacée)
                </h2>
                <p className="text-[12px] text-[var(--muted-foreground)]">
                  Taux de rétention issu de tes sessions de flashcards
                </p>
              </div>

              {snapshot.disciplinaryMastery.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-10 text-center text-[12.5px] text-[var(--muted-foreground)]">
                  Crée ou révise un deck dans Annales &amp; Cartes pour suivre ta maîtrise par matière.
                </div>
              ) : (
                <div className="space-y-3">
                  {snapshot.disciplinaryMastery.map((m) => (
                    <div key={m.subject} className="space-y-1">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                          <SubjectIcon
                            subject={m.subject}
                            subjectColors={subjectColors}
                            className="size-3.5 shrink-0"
                            colored
                          />
                          <span>{m.subject}</span>
                        </span>
                        <span className="font-mono text-[12px] text-[var(--muted-foreground)] tabular-nums">
                          {m.masteryRate}% · {m.cardsCount} carte{m.cardsCount > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${m.masteryRate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Sleek Collapsible Trophies & Achievements Showcase */}
          <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
            <button
              type="button"
              onClick={() => setIsTrophiesExpanded((v) => !v)}
              aria-expanded={isTrophiesExpanded}
              className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--muted)]/40"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                  <TrophyIcon className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
                      Vitrine des trophées
                    </h2>
                    <span className="rounded-md bg-[var(--muted)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                      {unlockedTrophiesCount}/{snapshot.trophies.length}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-36 overflow-hidden rounded-full bg-[var(--muted)] sm:w-48">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (unlockedTrophiesCount / Math.max(1, snapshot.trophies.length)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {!isTrophiesExpanded && (
                  <div className="hidden items-center gap-1 sm:flex">
                    {snapshot.trophies.slice(0, 8).map((t) => (
                      <span
                        key={t.id}
                        title={`${t.title}${t.unlocked ? ' (Débloqué)' : ` · ${t.progressLabel}`}`}
                        className={cn(
                          'flex size-6 items-center justify-center rounded-lg border text-[10px]',
                          t.unlocked
                            ? 'border-[var(--primary)]/40 bg-[var(--primary)]/15 text-[var(--primary)]'
                            : 'border-[var(--border)] bg-[var(--muted)]/50 text-[var(--muted-foreground)] opacity-55'
                        )}
                      >
                        {t.unlocked ? (
                          <AwardIcon className="size-3.5" />
                        ) : (
                          <LockIcon className="size-3" />
                        )}
                      </span>
                    ))}
                    {snapshot.trophies.length > 8 && (
                      <span className="pl-1 font-mono text-[10.5px] text-[var(--muted-foreground)]">
                        +{snapshot.trophies.length - 8}
                      </span>
                    )}
                  </div>
                )}

                <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)]">
                  <span>{isTrophiesExpanded ? 'Réduire' : 'Tout voir'}</span>
                  {isTrophiesExpanded ? (
                    <ChevronUpIcon className="size-3.5" />
                  ) : (
                    <ChevronDownIcon className="size-3.5" />
                  )}
                </span>
              </div>
            </button>

            <AnimatePresence initial={false}>
              {isTrophiesExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden border-t border-[var(--border)]"
                >
                  <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
                    {snapshot.trophies.map((trophy) => (
                      <div
                        key={trophy.id}
                        className={cn(
                          'flex items-start gap-2.5 rounded-xl border p-3 transition-transform duration-150 hover:scale-[1.015]',
                          trophy.unlocked
                            ? 'border-[var(--primary)]/40 bg-[var(--background)]'
                            : 'border-[var(--border)] bg-[var(--muted)]/35 opacity-80'
                        )}
                      >
                        <div
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-lg',
                            trophy.unlocked
                              ? 'bg-[var(--primary)]/15 text-[var(--primary)]'
                              : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
                          )}
                        >
                          {trophy.unlocked ? (
                            <AwardIcon className="size-4" />
                          ) : (
                            <LockIcon className="size-3.5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12.5px] font-semibold text-[var(--foreground)]">
                              {trophy.title}
                            </span>
                            <span className="font-mono text-[10.5px] font-medium text-[var(--primary)] tabular-nums">
                              +{trophy.xpReward} XP
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--muted-foreground)]">
                            {trophy.description}
                          </p>
                          <div className="mt-1 font-mono text-[10.5px] text-[var(--muted-foreground)] tabular-nums">
                            {trophy.unlocked ? 'Débloqué ✓' : trophy.progressLabel}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>
    </div>
  );
}
