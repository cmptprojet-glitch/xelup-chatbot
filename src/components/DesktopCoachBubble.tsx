import {
  CalendarClockIcon,
  CheckIcon,
  PlusCircleIcon,
  SendIcon,
  TrendingUpIcon,
  XIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { StudentProfile, StudyToolId } from '../types/chat';
import type {
  FlashcardDeck,
  FocusSession,
  StudyTask,
  TaskPriority,
  TaskStatus,
} from '../types/xelup';
import { PipMascot } from './PipMascot';

interface DesktopCoachBubbleProps {
  profile: StudentProfile;
  tasks: StudyTask[];
  decks: FlashcardDeck[];
  focusSessions: FocusSession[];
  streakDays: number;
  totalXp: number;
  accentColor?: string;
  isNovaActive?: boolean;
  onQuickCreateTask: (
    task: Omit<StudyTask, 'id' | 'focusMinutesLogged' | 'createdAt' | 'updatedAt'>
  ) => void;
  onAskCoachInNova: (subject: string, prompt: string, tool?: StudyToolId) => void;
}

export function DesktopCoachBubble({
  profile,
  tasks,
  decks,
  focusSessions,
  streakDays,
  totalXp,
  accentColor,
  isNovaActive = false,
  onQuickCreateTask,
  onAskCoachInNova,
}: DesktopCoachBubbleProps) {
  const [open, setOpen] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [coachInput, setCoachInput] = useState('');

  // Quick assignment programming form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState(
    profile.subjects[0] ?? 'Mathématiques'
  );
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('high');
  const [taskDue, setTaskDue] = useState(() => {
    const d = new Date(Date.now() + 86_400_000 * 2);
    return d.toISOString().slice(0, 16);
  });
  const [taskSavedToast, setTaskSavedToast] = useState(false);

  const summary = useMemo(() => {
    const activeTasks = tasks.filter((t) => !t.archivedAt);
    const pendingTasks = activeTasks.filter((t) => t.status !== 'completed');
    const dueCards = decks
      .filter((d) => !d.archivedAt)
      .reduce(
        (sum, d) =>
          sum + d.cards.filter((c) => c.nextReviewAt <= Date.now()).length,
        0
      );
    const totalFocusMins = focusSessions.reduce(
      (sum, s) => sum + s.durationMinutes,
      0
    );
    return {
      pendingCount: pendingTasks.length,
      dueCards,
      totalFocusMins,
      urgentTitles: pendingTasks
        .filter((t) => t.priority === 'high')
        .slice(0, 3)
        .map((t) => `${t.title} (${t.subject})`),
    };
  }, [decks, focusSessions, tasks]);

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onQuickCreateTask({
      title: taskTitle.trim(),
      subject: taskSubject,
      priority: taskPriority,
      status: 'in_progress' as TaskStatus,
      dueDate: taskDue,
      notes: 'Programmé via Coach XELUP',
      subtasks: [],
    });
    setTaskTitle('');
    setShowTaskForm(false);
    setTaskSavedToast(true);
    setTimeout(() => setTaskSavedToast(false), 2200);
  };

  const launchPlanningPrompt = () => {
    const prompt = `Agis comme mon coach XELUP (${profile.level}${profile.schoolType ? `, ${profile.schoolType}` : ''}${profile.country ? `, ${profile.country}` : ''}, objectif ${profile.weeklyGoalHours}h/semaine).
Objectif académique : ${profile.mainGoal || 'Progression régulière'}
Spécialités : ${profile.specializations?.join(', ') || 'Aucune spécifiée'} | Matières suivies : ${profile.subjects.join(', ')}
Devoirs prioritaires repérés : ${summary.pendingCount}${summary.urgentTitles.length ? ` (${summary.urgentTitles.join(' ; ')})` : ''} · Flashcards dues : ${summary.dueCards} · Temps Focus total : ${summary.totalFocusMins} min · Série : ${streakDays} j.

Analyse mes ressources XELUP complètes et crée un planning de révision concret sur les 7 prochains jours en alternant blocs Pomodoro (25/50 min), rappels actifs, annales adaptées à mon niveau et devoirs prioritaires.`;
    setOpen(false);
    onAskCoachInNova('Général', prompt, 'fiche');
  };

  const launchImproveAnalysis = () => {
    const prompt = `Analyse mes points d'amélioration en tant que coach XELUP en croisant mon parcours (${profile.level}, ${profile.track}, objectif « ${profile.mainGoal} ») et toutes mes données XELUP :
- XP : ${totalXp} | Série : ${streakDays} jours | Temps Focus vérifié : ${summary.totalFocusMins} min
- Devoirs actifs : ${summary.pendingCount} | Cartes à revoir : ${summary.dueCards}
Identifie 3 axes concrets (matières négligées, pièges fréquents, rythme hebdomadaire) pour améliorer mes notes cette semaine.`;
    setOpen(false);
    onAskCoachInNova('Général', prompt, 'explain');
  };

  const handleFreeCoachSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!coachInput.trim()) return;
    const text = coachInput.trim();
    setCoachInput('');
    setOpen(false);
    onAskCoachInNova(
      'Général',
      `[Coach Bureau XELUP · Contexte : ${summary.pendingCount} devoirs actifs, ${summary.dueCards} flashcards dues, ${summary.totalFocusMins} min Focus] ${text}`,
      'explain'
    );
  };

  return (
    /* Strictly desktop-only per PRD: "only available on desktop" */
    <div
      className={`fixed right-5 z-30 hidden lg:block transition-all ${
        isNovaActive ? 'bottom-5' : 'bottom-5'
      }`}
    >
      {open && (
        <div className="mb-3 w-[340px] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]">
          <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <PipMascot
                size="xs"
                mood="happy"
                accentColor={accentColor}
                hideHands
                interactive={false}
              />
              <div>
                <span className="block text-[13.5px] font-semibold leading-tight text-[var(--foreground)]">
                  Pip · Coach XELUP
                </span>
                <span className="block text-[11px] text-[var(--muted-foreground)]">
                  Assistant personnel
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex size-7 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              aria-label="Fermer le coach"
            >
              <XIcon className="size-4" />
            </button>
          </header>

          <div className="p-4 space-y-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[12px] text-[var(--muted-foreground)] tabular-nums">
              <span className="font-semibold text-[var(--foreground)]">
                Bilan rapide :{' '}
              </span>
              {summary.pendingCount} devoir{summary.pendingCount > 1 ? 's' : ''} actif{summary.pendingCount > 1 ? 's' : ''} · {summary.dueCards} carte{summary.dueCards > 1 ? 's' : ''} à revoir · {summary.totalFocusMins} min Focus
            </div>

            {taskSavedToast && (
              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckIcon className="size-3.5" />
                <span>Devoir ajouté à Devoirs &amp; Focus.</span>
              </div>
            )}

            {/* Quick Coach Actions */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setShowTaskForm((prev) => !prev)}
                className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12.5px] font-medium text-[var(--foreground)] hover:border-[var(--primary)]/50"
              >
                <PlusCircleIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span>Programmer un devoir rapidement</span>
              </button>

              <button
                type="button"
                onClick={launchPlanningPrompt}
                className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12.5px] font-medium text-[var(--foreground)] hover:border-[var(--primary)]/50"
              >
                <CalendarClockIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span>Créer un planning de révision</span>
              </button>

              <button
                type="button"
                onClick={launchImproveAnalysis}
                className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-[12.5px] font-medium text-[var(--foreground)] hover:border-[var(--primary)]/50"
              >
                <TrendingUpIcon className="size-4 shrink-0 text-[var(--primary)]" />
                <span>Analyser mes points à améliorer</span>
              </button>
            </div>

            {showTaskForm && (
              <form
                onSubmit={handleTaskSubmit}
                className="rounded-xl border border-[var(--primary)]/40 bg-[var(--background)] p-3 space-y-2"
              >
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Titre du devoir..."
                  autoFocus
                  className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12.5px]"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={taskSubject}
                    onChange={(e) => setTaskSubject(e.target.value)}
                    className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-[11.5px]"
                  >
                    {profile.subjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={taskPriority}
                    onChange={(e) =>
                      setTaskPriority(e.target.value as TaskPriority)
                    }
                    className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-[11.5px]"
                  >
                    <option value="high">Haute</option>
                    <option value="medium">Moyenne</option>
                    <option value="low">Basse</option>
                  </select>
                </div>
                <input
                  type="datetime-local"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-[11.5px] tabular-nums"
                />
                <button
                  type="submit"
                  className="h-8 w-full rounded-lg bg-[var(--primary)] text-[12px] font-medium text-[var(--primary-foreground)]"
                >
                  Enregistrer le devoir
                </button>
              </form>
            )}

            <form onSubmit={handleFreeCoachSubmit} className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={coachInput}
                onChange={(e) => setCoachInput(e.target.value)}
                placeholder="Demander conseil au coach..."
                className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
              />
              <button
                type="submit"
                disabled={!coachInput.trim()}
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] disabled:opacity-40"
                aria-label="Envoyer au coach"
              >
                <SendIcon className="size-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Floating Desktop Coach Trigger with Pip */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="ml-auto flex h-11 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] pl-1.5 pr-3.5 text-[12.5px] font-semibold text-[var(--foreground)] shadow-[var(--shadow-float)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.04] hover:border-[var(--primary)]/50 active:scale-[0.97]"
        title="Pip · Coach XELUP (Bureau)"
      >
        <PipMascot
          size="xs"
          mood={open ? 'happy' : 'wave'}
          accentColor={accentColor}
          hideHands
          interactive={false}
        />
        <span>{isNovaActive ? 'Coach Pip' : 'Coach XELUP'}</span>
      </button>
    </div>
  );
}
