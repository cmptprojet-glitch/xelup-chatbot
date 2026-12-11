import { STUDY_DOCS_CATALOG } from '../data/studyDocsData';
import type { StudentLevel, StudentProfile } from '../types/chat';
import type {
  ActivityEvent,
  CourseChapter,
  ExamLevel,
  FlashcardDeck,
  FocusSession,
  ReviewLogEntry,
  ScheduleEvent,
  StreakGoalDays,
  StudyTask,
} from '../types/xelup';
import {
  buildAnalyticsSnapshot,
  computeStreak,
  computeXpLevel,
  toLocalDateKey,
} from './analytics';

export interface WorkspaceContextScope {
  courses: boolean;
  tasks: boolean;
  flashcards: boolean;
  analytics: boolean;
  calendar: boolean;
}

export const DEFAULT_CONTEXT_SCOPE: WorkspaceContextScope = {
  courses: true,
  tasks: true,
  flashcards: true,
  analytics: true,
  calendar: true,
};

export interface PinnedResourceRef {
  kind: 'chapter' | 'task' | 'deck' | 'doc';
  id: string;
  label: string;
  subject: string;
}

export interface WorkspaceContextPayload {
  enabledModules: Array<keyof WorkspaceContextScope>;
  pinnedLabels: string[];
  summaryText: string;
}

const MS_PER_DAY = 86_400_000;

const LEVEL_TO_EXAM_LEVEL: Record<StudentLevel, ExamLevel> = {
  Collège: 'Lycée · Baccalauréat',
  Lycée: 'Lycée · Baccalauréat',
  BTS: 'Université · Licence',
  BUT: 'Université · Licence',
  'Université (Licence / Master)': 'Université · Licence',
  Université: 'Université · Licence',
  'Prépa / Concours': 'Prépa / Concours',
  'Grande École / Doctorat': 'Prépa / Concours',
};

function priorityWeight(p: StudyTask['priority']): number {
  if (p === 'high') return 0;
  if (p === 'medium') return 1;
  return 2;
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars).trimEnd()}…`;
}

export interface WorkspaceScopeOverview {
  activeChaptersCount: number;
  filesCount: number;
  pendingTasksCount: number;
  urgentTasksCount: number;
  decksCount: number;
  dueCardsCount: number;
  savedDocsCount: number;
  upcomingEventsCount: number;
  globalScore: number;
  streakDays: number;
  availableResources: PinnedResourceRef[];
}

export function getWorkspaceScopeOverview(params: {
  profile: StudentProfile;
  chapters: CourseChapter[];
  tasks: StudyTask[];
  focusSessions: FocusSession[];
  decks: FlashcardDeck[];
  savedDocIds: string[];
  reviewLogs: ReviewLogEntry[];
  xpEvents: ActivityEvent[];
  streakGoalDays: StreakGoalDays;
  scheduleEvents?: ScheduleEvent[];
}): WorkspaceScopeOverview {
  const now = Date.now();
  const todayIso = toLocalDateKey(now);
  const scheduleEvents = params.scheduleEvents ?? [];
  const activeChapters = params.chapters.filter((c) => c.deletedAt === null);
  const activeTasks = params.tasks.filter((t) => !t.archivedAt);
  const activeDecks = params.decks.filter((d) => !d.archivedAt);
  const filesCount = activeChapters.reduce((sum, c) => sum + c.files.length, 0);
  const pendingTasks = activeTasks.filter((t) => t.status !== 'completed');
  const urgentTasksCount = pendingTasks.filter((t) => {
    if (!t.dueDate) return false;
    return new Date(t.dueDate).getTime() - now <= MS_PER_DAY;
  }).length;
  const dueCardsCount = activeDecks.reduce(
    (sum, d) => sum + d.cards.filter((c) => c.nextReviewAt <= now).length,
    0
  );
  const upcomingEventsCount = scheduleEvents.filter(
    (e) => e.date >= todayIso
  ).length;

  const snapshot = buildAnalyticsSnapshot({
    timeframe: 'week',
    profile: params.profile,
    focusSessions: params.focusSessions,
    tasks: activeTasks,
    decks: activeDecks,
    chapters: params.chapters,
    reviewLogs: params.reviewLogs,
    xpEvents: params.xpEvents,
    streakGoalDays: params.streakGoalDays,
    scheduleEvents,
  });
  const streak = computeStreak(
    params.focusSessions,
    params.reviewLogs,
    params.xpEvents
  );

  const availableResources: PinnedResourceRef[] = [
    ...activeChapters.map((c) => ({
      kind: 'chapter' as const,
      id: c.id,
      label: `${c.sequence ? `${c.sequence} · ` : ''}${c.title}`,
      subject: c.subject,
    })),
    ...pendingTasks.map((t) => ({
      kind: 'task' as const,
      id: t.id,
      label: t.title,
      subject: t.subject,
    })),
    ...activeDecks.map((d) => ({
      kind: 'deck' as const,
      id: d.id,
      label: `${d.title} (${d.cards.length} c.)`,
      subject: d.subject,
    })),
    ...STUDY_DOCS_CATALOG.filter(
      (doc) =>
        params.savedDocIds.includes(doc.id) ||
        params.profile.subjects.includes(doc.subject)
    ).map((doc) => ({
      kind: 'doc' as const,
      id: doc.id,
      label: `${doc.title} (${doc.year})`,
      subject: doc.subject,
    })),
  ];

  return {
    activeChaptersCount: activeChapters.length,
    filesCount,
    pendingTasksCount: pendingTasks.length,
    urgentTasksCount,
    decksCount: activeDecks.length,
    dueCardsCount,
    savedDocsCount: params.savedDocIds.length,
    upcomingEventsCount,
    globalScore: snapshot.globalScore,
    streakDays: streak.currentStreak,
    availableResources,
  };
}

export function buildWorkspaceContextPayload(params: {
  scope: WorkspaceContextScope;
  activeSubject: string;
  profile: StudentProfile;
  chapters: CourseChapter[];
  tasks: StudyTask[];
  focusSessions: FocusSession[];
  decks: FlashcardDeck[];
  savedDocIds: string[];
  reviewLogs: ReviewLogEntry[];
  xpEvents: ActivityEvent[];
  streakGoalDays: StreakGoalDays;
  pinnedResources?: PinnedResourceRef[];
  scheduleEvents?: ScheduleEvent[];
}): WorkspaceContextPayload {
  const {
    scope,
    activeSubject,
    profile,
    chapters,
    tasks: rawTasks,
    focusSessions,
    decks: rawDecks,
    savedDocIds,
    reviewLogs,
    xpEvents,
    streakGoalDays,
    pinnedResources = [],
    scheduleEvents = [],
  } = params;

  const tasks = rawTasks.filter((t) => !t.archivedAt);
  const decks = rawDecks.filter((d) => !d.archivedAt);

  const now = Date.now();
  const enabledModules = (
    Object.keys(scope) as Array<keyof WorkspaceContextScope>
  ).filter((k) => scope[k]);

  const activeChapters = chapters.filter((c) => c.deletedAt === null);
  const weekSnapshot = buildAnalyticsSnapshot({
    timeframe: 'week',
    profile,
    focusSessions,
    tasks,
    decks,
    chapters,
    reviewLogs,
    xpEvents,
    streakGoalDays,
  });
  const monthSnapshot = buildAnalyticsSnapshot({
    timeframe: 'month',
    profile,
    focusSessions,
    tasks,
    decks,
    chapters,
    reviewLogs,
    xpEvents,
    streakGoalDays,
  });
  const totalXp = xpEvents.reduce((sum, e) => sum + e.xp, 0);
  const xpState = computeXpLevel(totalXp);
  const streakInfo = computeStreak(focusSessions, reviewLogs, xpEvents);

  const lines: string[] = [];

  // 1. Academic Profile & Cross-Comparison Matrix (always provide curriculum baseline)
  const fullName = [profile.firstName, profile.lastName]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(' ');
  const expectedExamLevel = LEVEL_TO_EXAM_LEVEL[profile.level];
  const weeklyGoalMinutes = Math.max(1, profile.weeklyGoalHours) * 60;
  const weeklyGoalRatio = Math.round(
    (weekSnapshot.totalFocusMinutes / weeklyGoalMinutes) * 100
  );

  lines.push('=== 1. PARCOURS ÉTUDIANT & COMPARATIF GLOBAL ===');
  lines.push(
    [
      fullName ? `Étudiant : ${fullName}` : null,
      `Niveau : ${profile.level}`,
      profile.schoolType ? `Établissement type : ${profile.schoolType}` : null,
      profile.country ? `Pays/Programme : ${profile.country}` : null,
      profile.establishment ? `École/Lycée/Fac : ${profile.establishment}` : null,
      profile.track ? `Filière/Classe : ${profile.track}` : null,
    ]
      .filter(Boolean)
      .join(' | ')
  );
  lines.push(
    `Objectif principal : ${profile.mainGoal || 'Non précisé'} | Objectif hebdomadaire : ${profile.weeklyGoalHours} h (${weeklyGoalMinutes} min) -> Réalisé sur 7 jours : ${weekSnapshot.totalFocusMinutes} min (${weeklyGoalRatio}% de l'objectif, delta aujourd'hui vs hier : ${weekSnapshot.todayMinutes - weekSnapshot.yesterdayMinutes >= 0 ? '+' : ''}${weekSnapshot.todayMinutes - weekSnapshot.yesterdayMinutes} min).`
  );
  lines.push(
    `Matières suivies (${profile.subjects.length}) : ${profile.subjects.join(', ')}${profile.specializations?.length ? ` | Spécialités prioritaires : ${profile.specializations.join(', ')}` : ''}.`
  );

  // Subject-by-subject comparison table (Parcours vs Cours vs Devoirs vs Focus vs Cartes vs Annales)
  const extraSubjects = new Set<string>([
    ...profile.subjects,
    ...activeChapters.map((c) => c.subject),
    ...tasks.map((t) => t.subject),
    ...decks.map((d) => d.subject),
  ]);
  extraSubjects.delete('Général');

  const weekAgo = now - 7 * MS_PER_DAY;
  lines.push('\nComparaison par matière (Parcours vs Ressources réelles) :');
  for (const subj of Array.from(extraSubjects)) {
    const isFollowed = profile.subjects.includes(subj);
    const isSpec = profile.specializations?.includes(subj);
    const subjChapters = activeChapters.filter((c) => c.subject === subj);
    const subjFiles = subjChapters.reduce((sum, c) => sum + c.files.length, 0);
    const subjPendingTasks = tasks.filter(
      (t) => t.subject === subj && t.status !== 'completed'
    );
    const subjUrgentTasks = subjPendingTasks.filter(
      (t) => t.dueDate && new Date(t.dueDate).getTime() - now <= MS_PER_DAY
    );
    const subjWeekFocusMins = focusSessions
      .filter((s) => s.subject === subj && s.completedAt >= weekAgo)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const subjDecks = decks.filter((d) => d.subject === subj);
    const subjCardsTotal = subjDecks.reduce((s, d) => s + d.cards.length, 0);
    const subjDueCards = subjDecks.reduce(
      (s, d) => s + d.cards.filter((c) => c.nextReviewAt <= now).length,
      0
    );
    const masteryRow = weekSnapshot.disciplinaryMastery.find(
      (m) => m.subject === subj
    );
    const matchingDocsCount = STUDY_DOCS_CATALOG.filter(
      (d) => d.subject === subj && d.level === expectedExamLevel
    ).length;

    const flags: string[] = [];
    if (isSpec) flags.push('SPÉCIALITÉ');
    if (!isFollowed) flags.push('Hors matières déclarées');
    if (isFollowed && subjChapters.length === 0) flags.push('Aucun chapitre déposé');
    if (isFollowed && subjWeekFocusMins === 0) flags.push('0 min Focus (7j)');
    if (subjUrgentTasks.length > 0)
      flags.push(`${subjUrgentTasks.length} devoir(s) < 24h`);
    if (masteryRow && masteryRow.masteryRate < 60)
      flags.push(`Maîtrise faible (${masteryRow.masteryRate}%)`);

    lines.push(
      `- ${subj}${flags.length ? ` [${flags.join(' · ')}]` : ''} : ${subjChapters.length} chap. (${subjFiles} fichiers) | ${subjPendingTasks.length} devoir(s) actif(s) | ${subjWeekFocusMins} min Focus (7j) | ${subjCardsTotal} cartes (${subjDueCards} dues${masteryRow ? `, maîtrise ${masteryRow.masteryRate}%` : ''}) | ${matchingDocsCount} annale(s) niveau ${profile.level}.`
    );
  }

  // 2. Pinned / Explicitly Selected Elements
  if (pinnedResources.length > 0) {
    lines.push('\n=== 2. RESSOURCES ÉPINGLÉES POUR ANALYSE PRIORITAIRE ===');
    for (const ref of pinnedResources) {
      if (ref.kind === 'chapter') {
        const ch = activeChapters.find((c) => c.id === ref.id);
        if (ch) {
          lines.push(
            `[Chapitre épinglé] ${ch.subject} · ${ch.sequence} · ${ch.title} (${ch.files.length} fichier(s))`
          );
          for (const f of ch.files.slice(0, 4)) {
            const excerpt = f.textContent
              ? truncateText(f.textContent, 1600)
              : '(Fichier binaire/image/PDF sans texte brut extrait)';
            lines.push(`  • Fichier « ${f.name} » (${f.source}) :\n${excerpt}`);
          }
        }
      } else if (ref.kind === 'task') {
        const t = tasks.find((item) => item.id === ref.id);
        if (t) {
          const doneSubs = t.subtasks.filter((s) => s.done).length;
          lines.push(
            `[Devoir épinglé] ${t.title} (${t.subject}) | Priorité: ${t.priority} | Statut: ${t.status} | Échéance: ${t.dueDate || 'Aucune'} | Sous-tâches: ${doneSubs}/${t.subtasks.length} | Focus enregistré: ${t.focusMinutesLogged} min${t.notes ? ` | Notes: ${truncateText(t.notes, 400)}` : ''}`
          );
        }
      } else if (ref.kind === 'deck') {
        const d = decks.find((item) => item.id === ref.id);
        if (d) {
          const due = d.cards.filter((c) => c.nextReviewAt <= now).length;
          lines.push(
            `[Deck épinglé] ${d.title} (${d.subject}) | ${d.cards.length} cartes (${due} à revoir) | Description: ${d.description}`
          );
          for (const c of d.cards.slice(0, 8)) {
            lines.push(
              `  • [${c.type}] Q: ${truncateText(c.prompt, 180)} -> R: ${truncateText(c.answer, 180)}${c.trapHint ? ` (Piège: ${c.trapHint})` : ''}`
            );
          }
        }
      } else if (ref.kind === 'doc') {
        const doc = STUDY_DOCS_CATALOG.find((item) => item.id === ref.id);
        if (doc) {
          lines.push(
            `[Annale épinglée] ${doc.title} (${doc.subject} · ${doc.level} · ${doc.institution} ${doc.year} · ${doc.difficulty})\nRésumé: ${doc.summary}\nExtrait sujet:\n${truncateText(doc.examSubjectContent, 1400)}\nPièges d'examinateurs: ${doc.examinerTraps.join(' ; ')}`
          );
        }
      }
    }
  }

  // 3. Matières & Cours
  if (scope.courses) {
    lines.push('\n=== 3. MATIÈRES & COURS ===');
    if (activeChapters.length === 0) {
      lines.push(
        "Aucun chapitre ou fichier de cours enregistré pour l'instant dans Matières & Cours."
      );
    } else {
      const sortedChapters = [...activeChapters].sort((a, b) => {
        const aMatch = a.subject === activeSubject ? 0 : 1;
        const bMatch = b.subject === activeSubject ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return b.updatedAt - a.updatedAt;
      });
      let textBudget = 4500;
      for (const ch of sortedChapters.slice(0, 12)) {
        const fileNames = ch.files.map((f) => f.name).join(', ') || 'Aucun fichier';
        lines.push(
          `- [${ch.subject}] ${ch.sequence} — ${ch.title} (${ch.files.length} fichier(s) : ${fileNames})`
        );
        if (textBudget > 0) {
          for (const f of ch.files) {
            if (!f.textContent || textBudget <= 0) continue;
            const take = Math.min(textBudget, 900);
            const snippet = truncateText(f.textContent, take);
            textBudget -= snippet.length;
            lines.push(`    Extrait « ${f.name} » : ${snippet}`);
          }
        }
      }
    }
  }

  // 4. Devoirs & Focus
  if (scope.tasks) {
    lines.push('\n=== 4. DEVOIRS & MINUTEUR FOCUS ===');
    const pendingTasks = tasks
      .filter((t) => t.status !== 'completed')
      .sort((a, b) => {
        const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        if (priorityWeight(a.priority) !== priorityWeight(b.priority)) {
          return priorityWeight(a.priority) - priorityWeight(b.priority);
        }
        return aDue - bDue;
      });
    const completedCount = tasks.length - pendingTasks.length;

    lines.push(
      `Total devoirs : ${tasks.length} (${pendingTasks.length} en cours/à venir, ${completedCount} terminé(s)).`
    );
    if (pendingTasks.length > 0) {
      for (const t of pendingTasks.slice(0, 12)) {
        const dueMs = t.dueDate ? new Date(t.dueDate).getTime() - now : null;
        const urgencyTag =
          dueMs === null
            ? 'Sans échéance'
            : dueMs < 0
              ? 'EN RETARD'
              : dueMs <= MS_PER_DAY
                ? 'URGENT < 24H'
                : t.dueDate;
        const doneSubs = t.subtasks.filter((s) => s.done).length;
        lines.push(
          `- [${t.priority.toUpperCase()}] ${t.title} (${t.subject}) · Échéance: ${urgencyTag} · Statut: ${t.status} · Sous-tâches: ${doneSubs}/${t.subtasks.length} · Focus: ${t.focusMinutesLogged} min${t.notes ? ` · Note: ${truncateText(t.notes, 160)}` : ''}`
        );
      }
    }

    if (focusSessions.length > 0) {
      lines.push('Dernières sessions Focus vérifiées :');
      for (const s of focusSessions.slice(0, 6)) {
        const dStr = new Date(s.completedAt).toLocaleDateString('fr-FR');
        lines.push(
          `- ${dStr} : ${s.durationMinutes} min en ${s.subject} (${s.taskTitle})`
        );
      }
    } else {
      lines.push(
        "Aucune session Focus vérifiée enregistrée pour l'instant."
      );
    }
  }

  // 5. Annales & Cartes
  if (scope.flashcards) {
    lines.push('\n=== 5. ANNALES & CARTES MÉMOIRES ===');
    if (decks.length === 0) {
      lines.push('Aucun deck personnel créé pour le moment.');
    } else {
      lines.push(`Decks personnels (${decks.length}) :`);
      for (const d of decks.slice(0, 10)) {
        const due = d.cards.filter((c) => c.nextReviewAt <= now).length;
        const mastered = d.cards.filter(
          (c) => c.repetitions >= 1 && c.intervalDays >= 1
        ).length;
        lines.push(
          `- ${d.title} (${d.subject}) : ${d.cards.length} cartes, ${due} à revoir maintenant, ${mastered} maîtrisée(s).`
        );
      }

      // Highlight weak cards rated again/hard so Nova AI can coach directly on them
      const weakCards: Array<{
        deckTitle: string;
        subject: string;
        prompt: string;
        answer: string;
        rating: string;
        trapHint?: string;
      }> = [];
      for (const d of decks) {
        for (const c of d.cards) {
          if (c.lastRating === 'again' || c.lastRating === 'hard') {
            weakCards.push({
              deckTitle: d.title,
              subject: d.subject,
              prompt: c.prompt,
              answer: c.answer,
              rating: c.lastRating,
              trapHint: c.trapHint,
            });
          }
        }
      }
      if (weakCards.length > 0) {
        lines.push('Notions fragiles détectées dans les révisions (À revoir / Difficile) :');
        for (const wc of weakCards.slice(0, 8)) {
          lines.push(
            `- [${wc.subject} · ${wc.deckTitle}] Question: ${truncateText(wc.prompt, 140)} | Réponse: ${truncateText(wc.answer, 140)}${wc.trapHint ? ` | Piège: ${wc.trapHint}` : ''}`
          );
        }
      }
    }

    const savedDocs = STUDY_DOCS_CATALOG.filter((d) =>
      savedDocIds.includes(d.id)
    );
    const levelMatchedDocs = STUDY_DOCS_CATALOG.filter(
      (d) =>
        d.level === expectedExamLevel &&
        (profile.subjects.includes(d.subject) || d.subject === activeSubject)
    );

    if (savedDocs.length > 0) {
      lines.push(`Annales sauvegardées par l'élève (${savedDocs.length}) :`);
      for (const doc of savedDocs) {
        lines.push(
          `- ${doc.title} (${doc.subject} · ${doc.level} · ${doc.difficulty} · ${doc.institution} ${doc.year}) — Pièges clés : ${doc.examinerTraps.slice(0, 2).join(' ; ')}`
        );
      }
    }
    if (levelMatchedDocs.length > 0) {
      lines.push(
        `Annales du catalogue XELUP alignées sur le niveau ${profile.level} :`
      );
      for (const doc of levelMatchedDocs.slice(0, 6)) {
        lines.push(
          `- ${doc.title} (${doc.subject} · ${doc.difficulty} · ${doc.durationMinutes} min) : ${doc.summary}`
        );
      }
    }
  }

  // 6. Analytique & Progression
  if (scope.analytics) {
    lines.push('\n=== 6. ANALYTIQUE & PROGRESSION ===');
    lines.push(
      `Score global (7j) : ${weekSnapshot.globalScore}/100 | Niveau XP : ${xpState.level} (${totalXp} XP) | Série actuelle : ${streakInfo.currentStreak} j (record ${streakInfo.longestStreak} j, objectif ${streakGoalDays} j).`
    );
    lines.push(
      `7 derniers jours : ${weekSnapshot.totalFocusMinutes} min Focus (${weekSnapshot.sessionsCount} session(s)), taux complétion devoirs ${weekSnapshot.taskCompletionRate}% (${weekSnapshot.completedTasksCount}/${weekSnapshot.totalTasksCount}), maîtrise rappel actif ${weekSnapshot.recallMasteryRate}% (${weekSnapshot.microExercisesCount} révision(s)).`
    );
    lines.push(
      `30 derniers jours : ${monthSnapshot.totalFocusMinutes} min Focus (${monthSnapshot.sessionsCount} session(s)), score global mensuel ${monthSnapshot.globalScore}/100.`
    );

    const bestSlot = [...monthSnapshot.heatmapCells].sort(
      (a, b) => b.minutes - a.minutes
    )[0];
    if (bestSlot && bestSlot.minutes > 0) {
      lines.push(
        `Créneau de concentration maximal observé : ${bestSlot.dayLabel} · ${bestSlot.slotLabel} (${bestSlot.minutes} min).`
      );
    }

    const unlockedTrophies = weekSnapshot.trophies
      .filter((t) => t.unlocked)
      .map((t) => t.title);
    const nextTrophies = weekSnapshot.trophies
      .filter((t) => !t.unlocked)
      .slice(0, 3)
      .map((t) => `${t.title} (${t.progressLabel})`);
    lines.push(
      `Trophées débloqués (${unlockedTrophies.length}/${weekSnapshot.trophies.length})${unlockedTrophies.length ? ` : ${unlockedTrophies.join(', ')}` : ''}. Prochains paliers : ${nextTrophies.join(', ')}.`
    );
  }

  // 7. Emploi du temps & Calendrier
  if (scope.calendar) {
    const todayIso = toLocalDateKey(now);
    const upcomingEvents = [...scheduleEvents]
      .filter((e) => e.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

    lines.push('\n=== 7. EMPLOI DU TEMPS & CALENDRIER ===');
    if (upcomingEvents.length === 0) {
      lines.push("Aucun créneau planifié à venir dans l'emploi du temps.");
    } else {
      lines.push(`Créneaux planifiés à venir (${upcomingEvents.length}) :`);
      for (const ev of upcomingEvents.slice(0, 12)) {
        const linkedChap = ev.chapterId
          ? activeChapters.find((c) => c.id === ev.chapterId)
          : undefined;
        const linkedTask = ev.taskId
          ? tasks.find((t) => t.id === ev.taskId)
          : undefined;
        lines.push(
          `- ${ev.date} · ${ev.startTime}-${ev.endTime} [${ev.kind.toUpperCase()}] ${ev.title} (${ev.subject})${linkedChap ? ` · Chapitre : ${linkedChap.title}` : ''}${linkedTask ? ` · Devoir lié : ${linkedTask.title}` : ''}${ev.notes ? ` · Note : ${truncateText(ev.notes, 120)}` : ''}`
        );
      }
    }
  }

  return {
    enabledModules,
    pinnedLabels: pinnedResources.map((p) => p.label),
    summaryText: lines.join('\n'),
  };
}
