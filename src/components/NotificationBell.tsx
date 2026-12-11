import { BellIcon, CalendarDaysIcon, CheckSquareIcon, LayersIcon, SparklesIcon, TrendingUpIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { NotificationPreferences, XelupSection } from '../types/chat';
import type { FlashcardDeck, ScheduleEvent, StudyTask } from '../types/xelup';
import { toLocalDateKey } from '../lib/analytics';

export interface AppNotice {
  id: string;
  kind: 'deadline' | 'schedule' | 'flashcards' | 'digest' | 'update';
  title: string;
  detail: string;
  meta: string;
  section: XelupSection;
}

interface NotificationBellProps {
  tasks: StudyTask[];
  scheduleEvents: ScheduleEvent[];
  decks: FlashcardDeck[];
  notifications: NotificationPreferences;
  weeklyFocusMinutes: number;
  weeklyGoalHours: number;
  hasUpdateAvailable?: boolean;
  onNavigateSection: (section: XelupSection) => void;
}

export function NotificationBell({
  tasks,
  scheduleEvents,
  decks,
  notifications,
  weeklyFocusMinutes,
  weeklyGoalHours,
  hasUpdateAvailable = false,
  onNavigateSection,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const bellRef = useRef<HTMLButtonElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);

  const items = useMemo<AppNotice[]>(() => {
    const list: AppNotice[] = [];
    const now = Date.now();
    const todayIso = toLocalDateKey(now);

    if (notifications.urgentDeadlines) {
      const urgent = tasks.filter((t) => {
        if (t.archivedAt || t.status === 'completed' || !t.dueDate) return false;
        const diff = new Date(t.dueDate).getTime() - now;
        return !Number.isNaN(diff) && diff <= 86_400_000;
      });
      for (const t of urgent.slice(0, 3)) {
        const overdue = new Date(t.dueDate).getTime() < now;
        list.push({
          id: `deadline_${t.id}`,
          kind: 'deadline',
          title: t.title,
          detail: `${t.subject} · ${overdue ? 'En retard' : 'Échéance < 24 h'}`,
          meta: 'Devoirs',
          section: 'tasks',
        });
      }
    }

    if (notifications.scheduleReminders) {
      const upcoming = scheduleEvents
        .filter((e) => e.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
        .slice(0, 2);
      for (const ev of upcoming) {
        list.push({
          id: `sched_${ev.id}`,
          kind: 'schedule',
          title: ev.title,
          detail: `${ev.date === todayIso ? "Aujourd'hui" : ev.date} à ${ev.startTime} · ${ev.subject}`,
          meta: 'Emploi du temps',
          section: 'calendar',
        });
      }
    }

    if (notifications.flashcardsDue) {
      const dueCount = decks
        .filter((d) => !d.archivedAt)
        .reduce((sum, d) => sum + d.cards.filter((c) => c.nextReviewAt <= now).length, 0);
      if (dueCount > 0) {
        list.push({
          id: `cards_due_${todayIso}`,
          kind: 'flashcards',
          title: `${dueCount} carte${dueCount > 1 ? 's' : ''} à réviser`,
          detail: 'Session de rappel actif prête dans Annales & Cartes.',
          meta: 'Rappel actif',
          section: 'flashcards',
        });
      }
    }

    if (notifications.weeklyDigest) {
      const pct = Math.min(
        100,
        Math.round((weeklyFocusMinutes / Math.max(1, weeklyGoalHours * 60)) * 100)
      );
      list.push({
        id: `digest_${todayIso}`,
        kind: 'digest',
        title: `Bilan hebdo : ${weeklyFocusMinutes} min Focus`,
        detail: `${pct}% de ton objectif de ${weeklyGoalHours} h atteint cette semaine.`,
        meta: 'Analytique',
        section: 'analytics',
      });
    }

    if (notifications.productUpdates && hasUpdateAvailable) {
      list.push({
        id: 'xelup_update',
        kind: 'update',
        title: 'Nouvelle mise à jour XELUP',
        detail: 'Améliorations disponibles pour Nova AI et votre espace.',
        meta: 'XELUP',
        section: 'profile',
      });
    }

    return list;
  }, [
    decks,
    hasUpdateAvailable,
    notifications.flashcardsDue,
    notifications.productUpdates,
    notifications.scheduleReminders,
    notifications.urgentDeadlines,
    notifications.weeklyDigest,
    scheduleEvents,
    tasks,
    weeklyFocusMinutes,
    weeklyGoalHours,
  ]);

  const unreadCount = items.filter((i) => !readIds.has(i.id)).length;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (
        !trayRef.current?.contains(e.target as Node) &&
        !bellRef.current?.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const iconForKind = (kind: AppNotice['kind']) => {
    if (kind === 'deadline') return CheckSquareIcon;
    if (kind === 'schedule') return CalendarDaysIcon;
    if (kind === 'flashcards') return LayersIcon;
    if (kind === 'digest') return TrendingUpIcon;
    return SparklesIcon;
  };

  return (
    <div className="relative">
      <button
        ref={bellRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} nouvelles)` : 'Notifications'}
        className="fy-focus relative grid h-10 w-10 place-items-center rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] transition-transform hover:-translate-y-0.5"
      >
        <BellIcon className="size-[18px]" strokeWidth={1.9} />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--fy-rose)] shadow-[0_0_0_2px_var(--card)]"
          />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={trayRef}
            role="dialog"
            aria-label="Notifications XELUP"
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.14 } }}
            transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
            className="fixed inset-x-3 top-16 z-50 rounded-[20px] bg-[var(--card)] p-4 shadow-[var(--fy-pop)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[350px]"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-[14px] font-semibold text-[var(--foreground)]">
                Notifications
              </p>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReadIds(new Set(items.map((i) => i.id)))}
                  className="fy-focus rounded-md text-[12.5px] font-semibold text-[var(--fy-text)] hover:underline hover:underline-offset-[3px]"
                >
                  Tout marquer lu
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <p className="rounded-xl bg-[var(--muted)] px-3 py-4 text-center text-[13px] text-[var(--muted-foreground)]">
                Aucune notification active selon vos préférences.
              </p>
            ) : (
              <ul className="grid max-h-[320px] gap-1 overflow-y-auto">
                {items.map((n) => {
                  const Icon = iconForKind(n.kind);
                  const unread = !readIds.has(n.id);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setReadIds((prev) => new Set(prev).add(n.id));
                          setOpen(false);
                          onNavigateSection(n.section);
                        }}
                        className={`fy-focus flex w-full items-start gap-3 rounded-[14px] p-2.5 text-left text-[13px] transition-colors hover:bg-[var(--muted)] ${
                          unread ? 'bg-[var(--fy-soft)]' : ''
                        }`}
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--card)] text-[var(--fy-text)] shadow-[inset_0_0_0_1px_var(--border)]">
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-[var(--foreground)]">
                            {n.title}
                          </span>
                          <span className="mt-0.5 block text-[12px] text-[var(--muted-foreground)]">
                            {n.detail}
                          </span>
                          <span className="mt-0.5 block text-[11px] font-medium text-[var(--fy-faint)]">
                            {n.meta}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
