import type { StudentProfile } from '../types/chat';
import type {
  ActivityEvent,
  CourseChapter,
  FlashcardDeck,
  FocusSession,
  ReviewLogEntry,
  ScheduleEvent,
  StreakGoalDays,
  StudyTask,
  TrophyItem,
} from '../types/xelup';

const MS_PER_DAY = 86_400_000;

export function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLevelRankTitle(level: number): string {
  if (level >= 15) return 'Maître XELUP';
  if (level >= 10) return 'Major de promo';
  if (level >= 6) return 'Stratège';
  if (level >= 3) return 'Explorateur';
  return 'Apprenti';
}

export function computeXpLevel(totalXp: number): {
  level: number;
  rankTitle: string;
  currentLevelMinXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  levelSpan: number;
  progressPercent: number;
} {
  let level = 1;
  while (totalXp >= (100 * level * (level + 1)) / 2) {
    level += 1;
  }
  const currentLevelMinXp = (100 * (level - 1) * level) / 2;
  const nextLevelXp = (100 * level * (level + 1)) / 2;
  const levelSpan = Math.max(1, nextLevelXp - currentLevelMinXp);
  const xpIntoLevel = Math.max(0, totalXp - currentLevelMinXp);
  const progressPercent = Math.min(
    100,
    Math.round((xpIntoLevel / levelSpan) * 100)
  );
  return {
    level,
    rankTitle: getLevelRankTitle(level),
    currentLevelMinXp,
    nextLevelXp,
    xpIntoLevel,
    levelSpan,
    progressPercent,
  };
}

export function computeStreak(
  focusSessions: FocusSession[],
  reviewLogs: ReviewLogEntry[],
  xpEvents: ActivityEvent[]
): { currentStreak: number; longestStreak: number; activeToday: boolean } {
  const activeDays = new Set<string>();
  for (const s of focusSessions) activeDays.add(toLocalDateKey(s.completedAt));
  for (const r of reviewLogs) activeDays.add(toLocalDateKey(r.reviewedAt));
  for (const e of xpEvents) activeDays.add(toLocalDateKey(e.createdAt));

  if (activeDays.size === 0) {
    return { currentStreak: 0, longestStreak: 0, activeToday: false };
  }

  const now = Date.now();
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(now - MS_PER_DAY);
  const activeToday = activeDays.has(todayKey);

  let currentStreak = 0;
  let cursor = activeToday ? now : activeDays.has(yesterdayKey) ? now - MS_PER_DAY : 0;
  if (cursor > 0) {
    while (activeDays.has(toLocalDateKey(cursor))) {
      currentStreak += 1;
      cursor -= MS_PER_DAY;
    }
  }

  // Compute longest streak
  const sortedDates = Array.from(activeDays).sort();
  let longestStreak = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const dateStr of sortedDates) {
    const t = new Date(`${dateStr}T12:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / MS_PER_DAY) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevTime = t;
  }

  return { currentStreak, longestStreak, activeToday };
}

export interface WeeklyPlanBar {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  actualMinutes: number;
  plannedMinutes: number;
  percent: number;
  isPlannedOnly: boolean;
  isToday: boolean;
}

export interface AnalyticsSnapshot {
  totalFocusMinutes: number;
  todayMinutes: number;
  yesterdayMinutes: number;
  taskCompletionRate: number;
  completedTasksCount: number;
  totalTasksCount: number;
  sessionsCount: number;
  recallMasteryRate: number;
  microExercisesCount: number;
  globalScore: number;
  dailySeries: Array<{
    dateKey: string;
    label: string;
    minutes: number;
  }>;
  weeklyPlanSeries: WeeklyPlanBar[];
  subjectBreakdown: Array<{
    subject: string;
    minutes: number;
    percent: number;
  }>;
  heatmapCells: Array<{
    dayLabel: string;
    slotLabel: string;
    minutes: number;
    intensity: 0 | 1 | 2 | 3 | 4;
  }>;
  disciplinaryMastery: Array<{
    subject: string;
    masteryRate: number;
    cardsCount: number;
    reviewsCount: number;
  }>;
  trophies: TrophyItem[];
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function buildAnalyticsSnapshot(params: {
  timeframe: 'week' | 'month';
  profile: StudentProfile;
  focusSessions: FocusSession[];
  tasks: StudyTask[];
  decks: FlashcardDeck[];
  chapters: CourseChapter[];
  reviewLogs: ReviewLogEntry[];
  xpEvents: ActivityEvent[];
  streakGoalDays: StreakGoalDays;
  scheduleEvents?: ScheduleEvent[];
  weekStart?: 0 | 1;
}): AnalyticsSnapshot {
  const {
    timeframe,
    profile,
    focusSessions,
    tasks,
    decks,
    chapters,
    reviewLogs,
    xpEvents,
    scheduleEvents = [],
    weekStart = 1,
  } = params;

  const daysCount = timeframe === 'week' ? 7 : 30;
  const now = new Date();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  ).getTime();
  const windowStart = endOfToday - daysCount * MS_PER_DAY + 1;

  const periodSessions = focusSessions.filter(
    (s) => s.completedAt >= windowStart && s.completedAt <= endOfToday
  );
  const periodReviews = reviewLogs.filter(
    (r) => r.reviewedAt >= windowStart && r.reviewedAt <= endOfToday
  );

  const totalFocusMinutes = periodSessions.reduce(
    (sum, s) => sum + s.durationMinutes,
    0
  );

  const todayKey = toLocalDateKey(now.getTime());
  const yesterdayKey = toLocalDateKey(now.getTime() - MS_PER_DAY);
  const todayMinutes = focusSessions
    .filter((s) => toLocalDateKey(s.completedAt) === todayKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const yesterdayMinutes = focusSessions
    .filter((s) => toLocalDateKey(s.completedAt) === yesterdayKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter(
    (t) => t.status === 'completed'
  ).length;
  const taskCompletionRate =
    totalTasksCount > 0
      ? Math.round((completedTasksCount / totalTasksCount) * 100)
      : 0;

  // Recall mastery rate from cards & period reviews
  const allCards = decks.flatMap((d) =>
    d.cards.map((c) => ({ ...c, subject: d.subject }))
  );
  const positiveReviews = periodReviews.filter(
    (r) => r.rating === 'good' || r.rating === 'easy'
  ).length;
  const masteredCards = allCards.filter(
    (c) => c.repetitions >= 1 && c.intervalDays >= 1
  ).length;
  const recallMasteryRate =
    periodReviews.length > 0
      ? Math.round((positiveReviews / periodReviews.length) * 100)
      : allCards.length > 0
        ? Math.round((masteredCards / allCards.length) * 100)
        : 0;

  // Global Productivity Score (/100)
  const targetMinutes =
    Math.max(1, profile.weeklyGoalHours) * 60 * (timeframe === 'week' ? 1 : 4.2);
  const focusComponent = Math.min(1, totalFocusMinutes / targetMinutes) * 35;
  const taskComponent = (taskCompletionRate / 100) * 30;
  const masteryComponent = (recallMasteryRate / 100) * 35;
  const globalScore = Math.round(
    focusComponent + taskComponent + masteryComponent
  );

  // 1. Daily Study Time Evolution
  const dailyMap = new Map<string, number>();
  for (const s of periodSessions) {
    const k = toLocalDateKey(s.completedAt);
    dailyMap.set(k, (dailyMap.get(k) ?? 0) + s.durationMinutes);
  }
  const dailySeries: AnalyticsSnapshot['dailySeries'] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const ts = endOfToday - i * MS_PER_DAY;
    const d = new Date(ts);
    const key = toLocalDateKey(ts);
    const label =
      timeframe === 'week'
        ? d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
        : `${d.getDate()}/${d.getMonth() + 1}`;
    dailySeries.push({
      dateKey: key,
      label,
      minutes: dailyMap.get(key) ?? 0,
    });
  }

  // 1b. Calendar-aligned 7-day plan vs actual bar series (respects weekStart = 0 | 1)
  const startOfCurrentWeek = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    12,
    0,
    0,
    0
  );
  const shiftFromWeekStart = (startOfCurrentWeek.getDay() - weekStart + 7) % 7;
  startOfCurrentWeek.setDate(startOfCurrentWeek.getDate() - shiftFromWeekStart);

  const allSessionsByDate = new Map<string, number>();
  for (const s of focusSessions) {
    const k = toLocalDateKey(s.completedAt);
    allSessionsByDate.set(k, (allSessionsByDate.get(k) ?? 0) + s.durationMinutes);
  }
  const plannedByDate = new Map<string, number>();
  for (const ev of scheduleEvents) {
    const dur = Math.max(
      15,
      parseTimeToMinutes(ev.endTime) - parseTimeToMinutes(ev.startTime)
    );
    plannedByDate.set(ev.date, (plannedByDate.get(ev.date) ?? 0) + dur);
  }

  const dailyGoalTargetMins = Math.max(30, Math.round((profile.weeklyGoalHours * 60) / 7));
  const weeklyPlanSeries: WeeklyPlanBar[] = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(startOfCurrentWeek);
    d.setDate(startOfCurrentWeek.getDate() + idx);
    const dateKey = toLocalDateKey(d.getTime());
    const actualMinutes = allSessionsByDate.get(dateKey) ?? 0;
    const plannedMinutes = plannedByDate.get(dateKey) ?? 0;
    const reference = Math.max(dailyGoalTargetMins, plannedMinutes);
    const activeVal = actualMinutes > 0 ? actualMinutes : plannedMinutes;
    const percent =
      activeVal > 0
        ? Math.min(100, Math.max(18, Math.round((activeVal / reference) * 100)))
        : 18;
    const fullLabel = d.toLocaleDateString('fr-FR', { weekday: 'long' });
    const shortLabel = d
      .toLocaleDateString('fr-FR', { weekday: 'short' })
      .replace('.', '')
      .slice(0, 1)
      .toUpperCase();
    return {
      dateKey,
      shortLabel,
      fullLabel: fullLabel.charAt(0).toUpperCase() + fullLabel.slice(1),
      actualMinutes,
      plannedMinutes,
      percent,
      isPlannedOnly: actualMinutes === 0,
      isToday: dateKey === todayKey,
    };
  });

  // 2. Subject Breakdown
  const subjMinutesMap = new Map<string, number>();
  for (const s of periodSessions) {
    subjMinutesMap.set(
      s.subject,
      (subjMinutesMap.get(s.subject) ?? 0) + s.durationMinutes
    );
  }
  const subjectBreakdown = Array.from(subjMinutesMap.entries())
    .map(([subject, minutes]) => ({
      subject,
      minutes,
      percent:
        totalFocusMinutes > 0
          ? Math.round((minutes / totalFocusMinutes) * 100)
          : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  // 3. Activity Heatmap (7 weekdays ordered by weekStart x 4 time slots)
  const dayNames =
    weekStart === 0
      ? ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
      : ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const slotNames = ['Matin (6-12h)', 'Après-midi (12-18h)', 'Soir (18-22h)', 'Nuit (22-6h)'];
  const heatGrid = new Map<string, number>();
  for (const s of periodSessions) {
    const d = new Date(s.completedAt);
    const jsDay = d.getDay(); // 0=Sun..6=Sat
    const dayIdx = (jsDay - weekStart + 7) % 7;
    const hr = d.getHours();
    const slotIdx = hr >= 6 && hr < 12 ? 0 : hr >= 12 && hr < 18 ? 1 : hr >= 18 && hr < 22 ? 2 : 3;
    const key = `${dayIdx}_${slotIdx}`;
    heatGrid.set(key, (heatGrid.get(key) ?? 0) + s.durationMinutes);
  }
  const maxHeat = Math.max(1, ...Array.from(heatGrid.values()));
  const heatmapCells: AnalyticsSnapshot['heatmapCells'] = [];
  for (let sIdx = 0; sIdx < 4; sIdx++) {
    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const mins = heatGrid.get(`${dIdx}_${sIdx}`) ?? 0;
      const ratio = mins / maxHeat;
      const intensity: 0 | 1 | 2 | 3 | 4 =
        mins === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 0.8 ? 3 : 4;
      heatmapCells.push({
        dayLabel: dayNames[dIdx],
        slotLabel: slotNames[sIdx],
        minutes: mins,
        intensity,
      });
    }
  }

  // 4. Disciplinary Mastery (Spaced Repetition logs + card states)
  const subjectsToEvaluate = Array.from(
    new Set([
      ...profile.subjects,
      ...decks.map((d) => d.subject),
      ...reviewLogs.map((r) => r.subject),
    ])
  ).filter((s) => s !== 'Général');

  const disciplinaryMastery = subjectsToEvaluate
    .map((subject) => {
      const subjCards = allCards.filter((c) => c.subject === subject);
      const subjReviews = periodReviews.filter((r) => r.subject === subject);
      const subjPositive = subjReviews.filter(
        (r) => r.rating === 'good' || r.rating === 'easy'
      ).length;
      const subjMasteredCards = subjCards.filter(
        (c) => c.repetitions >= 1 && c.intervalDays >= 1
      ).length;
      const masteryRate =
        subjReviews.length > 0
          ? Math.round((subjPositive / subjReviews.length) * 100)
          : subjCards.length > 0
            ? Math.round((subjMasteredCards / subjCards.length) * 100)
            : 0;
      return {
        subject,
        masteryRate,
        cardsCount: subjCards.length,
        reviewsCount: subjReviews.length,
      };
    })
    .filter((item) => item.cardsCount > 0 || item.reviewsCount > 0);

  // Trophies & Achievements
  const totalXp = xpEvents.reduce((sum, e) => sum + e.xp, 0);
  const { longestStreak } = computeStreak(focusSessions, reviewLogs, xpEvents);
  const allTimeFocusMins = focusSessions.reduce(
    (sum, s) => sum + s.durationMinutes,
    0
  );
  const activeChaptersCount = chapters.filter((c) => c.deletedAt === null).length;

  const scanCount = xpEvents.filter((e) => e.kind === 'scan').length;
  const ficheCount = xpEvents.filter((e) => e.kind === 'fiche').length;
  const examCount = xpEvents.filter((e) => e.kind === 'exam').length;

  const trophies: TrophyItem[] = [
    {
      id: 'first_focus',
      title: 'Première concentration',
      description: 'Terminer 1 session Pomodoro vérifiée.',
      xpReward: 50,
      unlocked: focusSessions.length >= 1,
      progressLabel: `${Math.min(1, focusSessions.length)}/1 session`,
    },
    {
      id: 'streak_3',
      title: 'Étincelle 3 jours',
      description: 'Maintenir une série d’étude sur 3 jours d’affilée.',
      xpReward: 60,
      unlocked: longestStreak >= 3,
      progressLabel: `${Math.min(3, longestStreak)}/3 j`,
    },
    {
      id: 'deep_worker',
      title: 'Endurance Focus',
      description: 'Cumuler 120 minutes en mode Focus vérifié.',
      xpReward: 120,
      unlocked: allTimeFocusMins >= 120,
      progressLabel: `${Math.min(120, allTimeFocusMins)}/120 min`,
    },
    {
      id: 'focus_marathon_600',
      title: 'Maître du Temps',
      description: 'Cumuler 600 minutes (10 h) de Focus concentré.',
      xpReward: 250,
      unlocked: allTimeFocusMins >= 600,
      progressLabel: `${Math.min(600, allTimeFocusMins)}/600 min`,
    },
    {
      id: 'streak_7',
      title: 'Flamme 7 jours',
      description: 'Maintenir une série d’étude sur 7 jours consécutifs.',
      xpReward: 150,
      unlocked: longestStreak >= 7,
      progressLabel: `${Math.min(7, longestStreak)}/7 j`,
    },
    {
      id: 'streak_15',
      title: 'Rythme 15 jours',
      description: 'Tenir son rythme pendant 15 jours d’affilée.',
      xpReward: 300,
      unlocked: longestStreak >= 15,
      progressLabel: `${Math.min(15, longestStreak)}/15 j`,
    },
    {
      id: 'streak_30',
      title: 'Discipline 30 jours',
      description: 'Compléter un cycle complet de 30 jours actifs.',
      xpReward: 600,
      unlocked: longestStreak >= 30,
      progressLabel: `${Math.min(30, longestStreak)}/30 j`,
    },
    {
      id: 'cards_master',
      title: 'Rappel actif',
      description: 'Réviser au moins 10 cartes mémoires en répétition espacée.',
      xpReward: 100,
      unlocked: reviewLogs.length >= 10,
      progressLabel: `${Math.min(10, reviewLogs.length)}/10 cartes`,
    },
    {
      id: 'cards_50',
      title: 'Mémoire d’éléphant',
      description: 'Réviser 50 flashcards avec l’algorithme de rappel.',
      xpReward: 180,
      unlocked: reviewLogs.length >= 50,
      progressLabel: `${Math.min(50, reviewLogs.length)}/50 cartes`,
    },
    {
      id: 'task_finisher',
      title: 'Cap sur les devoirs',
      description: 'Terminer 5 devoirs ou missions planifiées.',
      xpReward: 100,
      unlocked: completedTasksCount >= 5,
      progressLabel: `${Math.min(5, completedTasksCount)}/5 devoirs`,
    },
    {
      id: 'tasks_15',
      title: 'Zéro retard',
      description: 'Valider 15 devoirs ou révisions dans le Kanban.',
      xpReward: 200,
      unlocked: completedTasksCount >= 15,
      progressLabel: `${Math.min(15, completedTasksCount)}/15 devoirs`,
    },
    {
      id: 'course_organizer',
      title: 'Bibliothécaire XELUP',
      description: 'Classer 3 chapitres dans Matières & Cours.',
      xpReward: 80,
      unlocked: activeChaptersCount >= 3,
      progressLabel: `${Math.min(3, activeChaptersCount)}/3 chapitres`,
    },
    {
      id: 'scan_used',
      title: 'Œil de lynx',
      description: 'Scanner un exercice à la caméra avec Nova AI.',
      xpReward: 60,
      unlocked: scanCount >= 1,
      progressLabel: `${Math.min(1, scanCount)}/1 scan`,
    },
    {
      id: 'fiche_created',
      title: 'Architecte de fiches',
      description: 'Générer ou enregistrer 3 fiches de révision.',
      xpReward: 100,
      unlocked: ficheCount >= 3,
      progressLabel: `${Math.min(3, ficheCount)}/3 fiches`,
    },
    {
      id: 'exam_practiced',
      title: 'Prêt pour l’épreuve',
      description: 'Lancer 2 entraînements en Mode Examen.',
      xpReward: 90,
      unlocked: examCount >= 2,
      progressLabel: `${Math.min(2, examCount)}/2 sessions`,
    },
    {
      id: 'xp_500',
      title: 'Cap des 500 XP',
      description: 'Atteindre 500 XP cumulés par le travail régulier.',
      xpReward: 100,
      unlocked: totalXp >= 500,
      progressLabel: `${Math.min(500, totalXp)}/500 XP`,
    },
    {
      id: 'xp_1500',
      title: 'Sommet 1 500 XP',
      description: 'Franchir la barre des 1 500 XP cumulés.',
      xpReward: 250,
      unlocked: totalXp >= 1500,
      progressLabel: `${Math.min(1500, totalXp)}/1500 XP`,
    },
  ];

  return {
    totalFocusMinutes,
    todayMinutes,
    yesterdayMinutes,
    taskCompletionRate,
    completedTasksCount,
    totalTasksCount,
    sessionsCount: periodSessions.length,
    recallMasteryRate,
    microExercisesCount: periodReviews.length,
    globalScore,
    dailySeries,
    weeklyPlanSeries,
    subjectBreakdown,
    heatmapCells,
    disciplinaryMastery,
    trophies,
  };
}

export interface SchoolHeatmapCell {
  slot: number;
  clockLabel: string;
  focusMins: number;
  plannedMins: number;
  activityCount: number;
  totalScore: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isNow: boolean;
}

export interface SchoolHeatmapDayRow {
  dateKey: string;
  dayLabel: string;
  isToday: boolean;
  totalMinutes: number;
  cells: SchoolHeatmapCell[];
}

export interface SchoolHeatmapData {
  days: SchoolHeatmapDayRow[];
  nowSlot: number;
  todayActiveMinutes: number;
  yesterdayActiveMinutes: number;
  deltaPercent: number;
  peakSlotClock: string;
  hoursLegend: string[];
}

export function buildSchoolHeatmapData(params: {
  focusSessions: FocusSession[];
  scheduleEvents: ScheduleEvent[];
  reviewLogs: ReviewLogEntry[];
  xpEvents: ActivityEvent[];
}): SchoolHeatmapData {
  const { focusSessions, scheduleEvents, reviewLogs, xpEvents } = params;
  const SLOTS = 32;
  const SLOT_MINUTES = 45;
  const now = new Date();
  const nowTotalMins = now.getHours() * 60 + now.getMinutes();
  const nowSlot = Math.min(SLOTS - 1, Math.floor(nowTotalMins / SLOT_MINUTES));

  const formatSlotClock = (slot: number) => {
    const mins = slot * SLOT_MINUTES;
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  };

  // Pre-index focus sessions, reviews, xpEvents by dateKey + slot
  const focusBySlot = new Map<string, number>();
  for (const s of focusSessions) {
    const end = new Date(s.completedAt);
    const dateKey = toLocalDateKey(s.completedAt);
    const endMins = end.getHours() * 60 + end.getMinutes();
    const startMins = Math.max(0, endMins - s.durationMinutes);
    for (let slot = 0; slot < SLOTS; slot++) {
      const sStart = slot * SLOT_MINUTES;
      const sEnd = sStart + SLOT_MINUTES;
      const overlap = Math.max(0, Math.min(endMins, sEnd) - Math.max(startMins, sStart));
      if (overlap > 0) {
        const k = `${dateKey}_${slot}`;
        focusBySlot.set(k, (focusBySlot.get(k) ?? 0) + overlap);
      }
    }
  }

  const plannedBySlot = new Map<string, number>();
  for (const ev of scheduleEvents) {
    const evStart = parseTimeToMinutes(ev.startTime);
    const evEnd = Math.max(evStart + 15, parseTimeToMinutes(ev.endTime));
    for (let slot = 0; slot < SLOTS; slot++) {
      const sStart = slot * SLOT_MINUTES;
      const sEnd = sStart + SLOT_MINUTES;
      const overlap = Math.max(0, Math.min(evEnd, sEnd) - Math.max(evStart, sStart));
      if (overlap > 0) {
        const k = `${ev.date}_${slot}`;
        plannedBySlot.set(k, (plannedBySlot.get(k) ?? 0) + overlap);
      }
    }
  }

  const activityBySlot = new Map<string, number>();
  for (const r of reviewLogs) {
    const d = new Date(r.reviewedAt);
    const slot = Math.min(SLOTS - 1, Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT_MINUTES));
    const k = `${toLocalDateKey(r.reviewedAt)}_${slot}`;
    activityBySlot.set(k, (activityBySlot.get(k) ?? 0) + 1);
  }
  for (const e of xpEvents) {
    const d = new Date(e.createdAt);
    const slot = Math.min(SLOTS - 1, Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT_MINUTES));
    const k = `${toLocalDateKey(e.createdAt)}_${slot}`;
    activityBySlot.set(k, (activityBySlot.get(k) ?? 0) + 1);
  }

  const rawRows: Array<{
    dateKey: string;
    dayLabel: string;
    isToday: boolean;
    cells: Array<Omit<SchoolHeatmapCell, 'level'>>;
  }> = [];

  let peakScore = 1;
  let peakSlot = nowSlot;
  let peakSlotTotal = -1;
  const slotTotals = new Array<number>(SLOTS).fill(0);

  for (let offset = 4; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 12, 0, 0, 0);
    const dateKey = toLocalDateKey(d.getTime());
    const isToday = offset === 0;
    const rawWeekday = d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
    const dayLabel = isToday
      ? 'Auj.'
      : rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1, 3);

    const cells: Array<Omit<SchoolHeatmapCell, 'level'>> = [];
    for (let slot = 0; slot < SLOTS; slot++) {
      const isFuture = isToday && slot > nowSlot;
      const isNow = isToday && slot === nowSlot;
      const k = `${dateKey}_${slot}`;
      const focusMins = isFuture ? 0 : focusBySlot.get(k) ?? 0;
      const plannedMins = plannedBySlot.get(k) ?? 0;
      const activityCount = isFuture ? 0 : activityBySlot.get(k) ?? 0;
      const totalScore = isFuture
        ? 0
        : focusMins + Math.round(plannedMins * 0.45) + activityCount * 8;
      if (totalScore > peakScore) peakScore = totalScore;
      slotTotals[slot] += totalScore;
      if (slotTotals[slot] > peakSlotTotal) {
        peakSlotTotal = slotTotals[slot];
        peakSlot = slot;
      }
      cells.push({
        slot,
        clockLabel: formatSlotClock(slot),
        focusMins,
        plannedMins,
        activityCount,
        totalScore,
        isFuture,
        isNow,
      });
    }
    rawRows.push({ dateKey, dayLabel, isToday, cells });
  }

  const days: SchoolHeatmapDayRow[] = rawRows.map((row) => {
    let totalMinutes = 0;
    const cells: SchoolHeatmapCell[] = row.cells.map((c) => {
      totalMinutes += c.focusMins + Math.round(c.plannedMins * 0.5);
      const level: 0 | 1 | 2 | 3 | 4 =
        c.isFuture || c.totalScore <= 0
          ? 0
          : (Math.min(4, Math.max(1, Math.ceil((c.totalScore / peakScore) * 4))) as 1 | 2 | 3 | 4);
      return { ...c, level };
    });
    return {
      dateKey: row.dateKey,
      dayLabel: row.dayLabel,
      isToday: row.isToday,
      totalMinutes,
      cells,
    };
  });

  const todayActiveMinutes = days[days.length - 1]?.totalMinutes ?? 0;
  const yesterdayActiveMinutes = days[days.length - 2]?.totalMinutes ?? 0;
  const deltaPercent =
    yesterdayActiveMinutes > 0
      ? Math.round(((todayActiveMinutes - yesterdayActiveMinutes) / yesterdayActiveMinutes) * 100)
      : todayActiveMinutes > 0
        ? 100
        : 0;

  return {
    days,
    nowSlot,
    todayActiveMinutes,
    yesterdayActiveMinutes,
    deltaPercent,
    peakSlotClock: peakSlotTotal > 0 ? formatSlotClock(peakSlot) : '16:30',
    hoursLegend: ['00h', '06h', '12h', '18h'],
  };
}

