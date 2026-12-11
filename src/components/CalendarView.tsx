import {
  BookOpenIcon,
  CalendarDaysIcon,
  CheckSquareIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { toLocalDateKey } from '../lib/analytics';
import type { StudentProfile, StudyToolId, XelupSection } from '../types/chat';
import type {
  CourseChapter,
  FocusSession,
  ScheduleEvent,
  ScheduleEventKind,
  StudyTask,
} from '../types/xelup';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

interface CalendarViewProps {
  profile: StudentProfile;
  weekStart: 0 | 1;
  scheduleEvents: ScheduleEvent[];
  tasks: StudyTask[];
  chapters: CourseChapter[];
  focusSessions: FocusSession[];
  subjectColors?: Record<string, string>;
  onCreateEvent: (event: Omit<ScheduleEvent, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onDeleteEvent: (eventId: string) => void;
  onStartFocusOnSubject: (subject: string, task?: StudyTask | null) => void;
  onAskNova: (subject: string, prompt: string, tool?: StudyToolId | null) => void;
  onNavigateSection: (section: XelupSection) => void;
}

const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const E_IN: [number, number, number, number] = [0.4, 0, 1, 1];

const KIND_LABELS: Record<ScheduleEventKind, string> = {
  cours: 'Cours',
  revision: 'Révision',
  examen: 'Examen',
  devoir: 'Devoir',
  focus: 'Focus',
};

const fmtMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const fmtDow = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' });
const fmtDowShort = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
const fmtDayLong = new Intl.DateTimeFormat('fr-FR', { month: 'long', day: 'numeric' });
const fmtFull = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const fmtMon = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

function isoFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function parseIsoDate(k: string): Date {
  return new Date(`${k}T12:00:00`);
}

function dayOffset(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}

interface ProjectedCalendarItem {
  id: string;
  isTaskDue: boolean;
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  kind: ScheduleEventKind;
  subject: string;
  chapterId?: string | null;
  taskId?: string | null;
  notes?: string;
}

export function CalendarView({
  profile,
  weekStart,
  scheduleEvents,
  tasks,
  chapters,
  focusSessions,
  subjectColors,
  onCreateEvent,
  onDeleteEvent,
  onStartFocusOnSubject,
  onAskNova,
  onNavigateSection,
}: CalendarViewProps) {
  const todayIso = toLocalDateKey(Date.now());
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1, 12);
  });
  const [dir, setDir] = useState(1);
  const [sel, setSel] = useState(todayIso);
  const [focusSel, setFocusSel] = useState(false);
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // Add event modal form state
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ScheduleEventKind>('revision');
  const [subject, setSubject] = useState(profile.subjects[0] ?? 'Général');
  const [date, setDate] = useState(sel);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('15:30');
  const [chapterId, setChapterId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [notes, setNotes] = useState('');

  const gridRef = useRef<HTMLDivElement | null>(null);
  const activeChapters = useMemo(() => chapters.filter((c) => c.deletedAt === null), [chapters]);
  const activeTasks = useMemo(() => tasks.filter((t) => !t.archivedAt), [tasks]);

  const q = query.trim().toLowerCase();

  // Combine manual ScheduleEvents + pending StudyTasks with dueDate so everything coordinates automatically
  const allItems = useMemo<ProjectedCalendarItem[]>(() => {
    const list: ProjectedCalendarItem[] = scheduleEvents.map((ev) => ({
      id: ev.id,
      isTaskDue: false,
      date: ev.date,
      startTime: ev.startTime,
      endTime: ev.endTime,
      title: ev.title,
      kind: ev.kind,
      subject: ev.subject,
      chapterId: ev.chapterId,
      taskId: ev.taskId,
      notes: ev.notes,
    }));

    for (const t of activeTasks) {
      if (!t.dueDate || t.status === 'completed') continue;
      const datePart = t.dueDate.slice(0, 10);
      const timePart = t.dueDate.length >= 16 ? t.dueDate.slice(11, 16) : '18:00';
      // Avoid duplicating if an event already links this task on that date
      const alreadyScheduled = scheduleEvents.some(
        (ev) => ev.taskId === t.id && ev.date === datePart
      );
      if (alreadyScheduled) continue;
      list.push({
        id: `due_${t.id}`,
        isTaskDue: true,
        date: datePart,
        startTime: timePart,
        endTime: timePart,
        title: `Échéance : ${t.title}`,
        kind: 'devoir',
        subject: t.subject,
        chapterId: t.chapterId,
        taskId: t.id,
        notes: t.notes,
      });
    }

    return list.filter(
      (item) => !q || `${item.title} ${item.subject} ${item.notes ?? ''}`.toLowerCase().includes(q)
    );
  }, [activeTasks, q, scheduleEvents]);

  const byDay = useMemo(() => {
    const map: Record<string, ProjectedCalendarItem[]> = {};
    for (const item of allItems) {
      (map[item.date] ??= []).push(item);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [allItems]);

  const lead = (month.getDay() - weekStart + 7) % 7;
  const dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const total = Math.ceil((lead + dim) / 7) * 7;
  const cells = Array.from(
    { length: total },
    (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - lead + i, 12)
  );
  const mKey = `${month.getFullYear()}-${month.getMonth()}`;

  const goto = (k: string) => {
    const d = parseIsoDate(k);
    const m = new Date(d.getFullYear(), d.getMonth(), 1, 12);
    if (m.getTime() !== month.getTime()) {
      setDir(m > month ? 1 : -1);
      setMonth(m);
    }
    setSel(k);
  };

  const step = (n: number) => {
    setDir(n);
    const m = new Date(month.getFullYear(), month.getMonth() + n, 1, 12);
    setMonth(m);
    const s = parseIsoDate(sel);
    const day = Math.min(s.getDate(), new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate());
    setSel(isoFromDate(new Date(m.getFullYear(), m.getMonth(), day, 12)));
  };

  useEffect(() => {
    if (!focusSel) return;
    const t = window.setTimeout(() => {
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${sel}"]`)?.focus();
      setFocusSel(false);
    }, 30);
    return () => window.clearTimeout(t);
  }, [focusSel, sel, mKey]);

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const n = moves[e.key];
    if (n === undefined) return;
    e.preventDefault();
    goto(isoFromDate(dayOffset(parseIsoDate(sel), n)));
    setFocusSel(true);
  };

  const selDate = parseIsoDate(sel);
  const agenda = byDay[sel] ?? [];
  const upcoming = useMemo(
    () =>
      allItems
        .filter((e) => e.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
        .slice(0, 5),
    [allItems, todayIso]
  );

  const dow = Array.from({ length: 7 }, (_, i) =>
    fmtDowShort.format(new Date(2026, 0, 4 + weekStart + i)).replace('.', '')
  );

  // Weekly planned vs actual Focus stats for coordination insight
  const weekStats = useMemo(() => {
    const d = new Date();
    const shift = (d.getDay() - weekStart + 7) % 7;
    const start = new Date(d);
    start.setDate(d.getDate() - shift);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const startIso = isoFromDate(start);
    const endIso = isoFromDate(end);

    const plannedMinutes = scheduleEvents
      .filter((ev) => ev.date >= startIso && ev.date <= endIso)
      .reduce((sum, ev) => {
        const [sh, sm] = ev.startTime.split(':').map(Number);
        const [eh, em] = ev.endTime.split(':').map(Number);
        return sum + Math.max(15, eh * 60 + em - (sh * 60 + sm));
      }, 0);

    const actualMinutes = focusSessions
      .filter((s) => s.completedAt >= start.getTime() && s.completedAt <= end.getTime() + 86_400_000)
      .reduce((sum, s) => sum + s.durationMinutes, 0);

    return { plannedMinutes, actualMinutes };
  }, [focusSessions, scheduleEvents, weekStart]);

  const openAddModal = () => {
    setDate(sel);
    setTitle('');
    setNotes('');
    setModalOpen(true);
  };

  const handleSubmitEvent = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreateEvent({
      title: title.trim(),
      kind,
      subject,
      date,
      startTime,
      endTime: endTime > startTime ? endTime : startTime,
      chapterId: chapterId || null,
      taskId: taskId || null,
      notes: notes.trim() || undefined,
    });
    toast.success('Créneau ajouté à l’emploi du temps', {
      description: `${title.trim()} · ${date} à ${startTime}`,
    });
    setModalOpen(false);
    goto(date);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 pb-24 md:px-8 md:py-7">
      <div className="mx-auto max-w-[1360px]">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--foreground)] sm:text-[34px]">
              Emploi du temps
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--muted-foreground)] tabular-nums">
              Cours, révisions, devoirs et examens reliés à l&apos;Analytique ({weekStats.plannedMinutes} min prévues / {weekStats.actualMinutes} min Focus cette semaine).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un créneau..."
                className="h-10 w-48 rounded-full border border-[var(--border)] bg-[var(--card)] pl-8 pr-3 text-[13px] text-[var(--foreground)] placeholder:text-[var(--fy-faint)] focus:outline-none focus:ring-2 focus:ring-[var(--fy-600)]"
              />
            </div>

            <button
              type="button"
              onClick={() => goto(todayIso)}
              className="fy-ghost fy-focus inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium"
            >
              <CalendarDaysIcon className="size-4" />
              <span>Aujourd&apos;hui</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onAskNova(
                  profile.subjects[0] ?? 'Général',
                  'Analyse mon emploi du temps actuel avec mes devoirs urgents, mes chapitres de cours et mon objectif hebdomadaire Focus, et propose-moi une répartition optimale de mes créneaux de révision cette semaine.',
                  'explain'
                )
              }
              className="fy-chip fy-focus inline-flex h-10 items-center gap-2 rounded-full bg-[var(--card)] px-4 text-[13.5px] font-medium text-[var(--foreground)]"
            >
              <SparklesIcon className="size-4 text-[var(--fy-text)]" />
              <span>Optimiser avec Nova AI</span>
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="fy-primary fy-focus inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium"
            >
              <PlusIcon className="size-4" />
              <span>Ajouter un créneau</span>
            </button>
          </div>
        </div>

        {/* Fernly Calendar Bento */}
        <div className="fy-cal">
          {/* Month Grid */}
          <section
            aria-label="Calendrier mensuel"
            className="flex min-w-0 flex-col rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
            style={{ gridArea: 'month' }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                aria-live="polite"
                className="text-[21px] font-semibold capitalize tracking-[-0.03em]"
              >
                {fmtMonth.format(month)}
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label="Mois précédent"
                  onClick={() => step(-1)}
                  className="fy-focus grid h-9 w-9 place-items-center rounded-full bg-[var(--muted)] transition-colors hover:bg-[var(--fy-soft)]"
                >
                  <ChevronLeftIcon className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Mois suivant"
                  onClick={() => step(1)}
                  className="fy-focus grid h-9 w-9 place-items-center rounded-full bg-[var(--muted)] transition-colors hover:bg-[var(--fy-soft)]"
                >
                  <ChevronRightIcon className="size-4" />
                </button>
              </div>
            </div>

            <div aria-hidden="true" className="mb-2 mt-4 grid grid-cols-7 gap-1 md:gap-1.5">
              {dow.map((d) => (
                <span
                  key={d}
                  className="text-center text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--fy-faint)]"
                >
                  {d}
                </span>
              ))}
            </div>

            <div className="flex-1 overflow-hidden rounded-[14px]">
              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div
                  key={mKey}
                  ref={gridRef}
                  custom={dir}
                  variants={{
                    enter: (d: number) => ({ x: `${d * 6}%`, opacity: 0 }),
                    center: { x: '0%', opacity: 1, transition: { duration: 0.35, ease: E_OUT } },
                    out: (d: number) => ({ x: `${-d * 6}%`, opacity: 0, transition: { duration: 0.16, ease: E_IN } }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="out"
                  onKeyDown={onKey}
                  className="grid h-full auto-rows-[52px] grid-cols-7 gap-1 md:auto-rows-[minmax(84px,1fr)] md:gap-1.5"
                >
                  {cells.map((d) => {
                    const k = isoFromDate(d);
                    const evts = byDay[k] ?? [];
                    const out = d.getMonth() !== month.getMonth();
                    const isToday = k === todayIso;
                    const on = k === sel;
                    return (
                      <button
                        key={k}
                        type="button"
                        data-date={k}
                        aria-pressed={on}
                        tabIndex={on ? 0 : -1}
                        aria-label={`${fmtFull.format(d)}${isToday ? ", aujourd'hui" : ''}, ${evts.length} élément(s)`}
                        onClick={() => goto(k)}
                        className={`fy-focus relative flex min-w-0 flex-col items-center gap-[3px] rounded-[12px] p-1 text-left transition-[background-color,box-shadow] duration-200 md:items-start md:gap-1.5 md:rounded-[14px] md:p-2 ${
                          on
                            ? 'bg-[var(--card)] shadow-[inset_0_0_0_2px_var(--fy-600)]'
                            : out
                              ? 'bg-transparent hover:bg-[var(--fy-soft)]'
                              : 'bg-[var(--muted)] hover:bg-[var(--fy-soft)]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`grid h-7 w-7 place-items-center rounded-full text-[13px] font-semibold tabular-nums md:h-[28px] md:w-[28px] md:text-[13.5px] ${
                            isToday
                              ? 'bg-[var(--fy-700)] text-[#f2f8f4]'
                              : out
                                ? 'text-[var(--fy-faint)] opacity-60'
                                : ''
                          }`}
                        >
                          {d.getDate()}
                        </span>

                        {/* Mobile dots */}
                        <span aria-hidden="true" className="flex flex-wrap gap-1 md:hidden">
                          {evts.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              className={`h-[6px] w-[6px] rounded-full bg-[var(--c)] fy-k-${ev.kind}`}
                            />
                          ))}
                        </span>

                        {/* Desktop colored pills */}
                        <span aria-hidden="true" className="hidden w-full min-w-0 flex-col gap-1 md:flex">
                          {evts.slice(0, 2).map((ev) => (
                            <span
                              key={ev.id}
                              className={`fy-evt block max-w-full truncate rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold fy-k-${ev.kind}`}
                            >
                              {ev.title}
                            </span>
                          ))}
                          {evts.length > 2 && (
                            <span className="px-1.5 text-[10.5px] font-semibold text-[var(--muted-foreground)]">
                              +{evts.length - 2} autre{evts.length - 2 > 1 ? 's' : ''}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            </div>

            <ul className="mt-4 flex flex-wrap gap-x-[18px] gap-y-1.5 text-[12.5px] text-[var(--muted-foreground)]">
              {(Object.keys(KIND_LABELS) as ScheduleEventKind[]).map((k) => (
                <li key={k} className="inline-flex items-center gap-[7px]">
                  <span aria-hidden="true" className={`h-2 w-2 rounded-full bg-[var(--c)] fy-k-${k}`} />
                  {KIND_LABELS[k]}
                </li>
              ))}
            </ul>
          </section>

          {/* Selected Day Agenda */}
          <section
            style={{ gridArea: 'agenda' }}
            aria-labelledby="fy-agenda-h"
            className="min-w-0 rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={sel}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
                transition={{ duration: 0.3, ease: E_OUT }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--fy-text)]">
                      {fmtDow.format(selDate)}
                      {sel === todayIso ? " · Aujourd'hui" : ''}
                    </p>
                    <h2 id="fy-agenda-h" className="mt-0.5 text-[24px] font-semibold capitalize tracking-[-0.03em]">
                      {fmtDayLong.format(selDate)}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="fy-chip fy-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-medium"
                  >
                    <PlusIcon className="size-3.5" />
                    Créneau
                  </button>
                </div>

                {agenda.length > 0 ? (
                  <ol className="mt-4 grid gap-2.5">
                    {agenda.map((ev) => {
                      const linkedChap = ev.chapterId
                        ? activeChapters.find((c) => c.id === ev.chapterId)
                        : undefined;
                      const linkedTask = ev.taskId
                        ? activeTasks.find((t) => t.id === ev.taskId)
                        : undefined;
                      return (
                        <li
                          key={ev.id}
                          className={`fy-agenda grid grid-cols-[58px_1fr] gap-3 rounded-[14px] bg-[var(--muted)] p-3 fy-k-${ev.kind}`}
                        >
                          <span className="text-[12px] font-semibold leading-[1.4] text-[var(--muted-foreground)] tabular-nums">
                            {ev.startTime}
                            {ev.endTime !== ev.startTime && (
                              <small className="block font-medium text-[var(--fy-faint)]">
                                {ev.endTime}
                              </small>
                            )}
                          </span>

                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <span className="block text-[14px] font-semibold leading-[1.3]">
                                {ev.title}
                              </span>
                              {!ev.isTaskDue && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteEvent(ev.id)}
                                  className="rounded-md p-1 text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
                                  aria-label={`Supprimer ${ev.title}`}
                                >
                                  <Trash2Icon className="size-3.5" />
                                </button>
                              )}
                            </div>

                            <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--c)]">
                              <SubjectIcon
                                subject={ev.subject}
                                subjectColors={subjectColors}
                                className="size-3 shrink-0"
                                colored
                              />
                              <span>
                                {KIND_LABELS[ev.kind]} · {ev.subject}
                              </span>
                            </span>

                            {(linkedChap || linkedTask) && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {linkedChap && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateSection('courses')}
                                    className="inline-flex items-center gap-1 rounded-md bg-[var(--card)] px-2 py-0.5 text-[11px] font-medium text-[var(--foreground)]"
                                  >
                                    <BookOpenIcon className="size-3 text-[var(--fy-text)]" />
                                    {linkedChap.title}
                                  </button>
                                )}
                                {linkedTask && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateSection('tasks')}
                                    className="inline-flex items-center gap-1 rounded-md bg-[var(--card)] px-2 py-0.5 text-[11px] font-medium text-[var(--foreground)]"
                                  >
                                    <CheckSquareIcon className="size-3 text-[var(--fy-text)]" />
                                    {linkedTask.title}
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => onStartFocusOnSubject(ev.subject, linkedTask)}
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--card)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--fy-soft)]"
                              >
                                <PlayIcon className="size-3 text-[var(--fy-text)]" />
                                Focus
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onAskNova(
                                    ev.subject,
                                    `Prépare ma séance « ${ev.title} » (${KIND_LABELS[ev.kind]} en ${ev.subject}) : notions clés, plan d'étude et questions types.`,
                                    'explain'
                                  )
                                }
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--card)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--fy-soft)]"
                              >
                                <SparklesIcon className="size-3 text-[var(--fy-text)]" />
                                Nova AI
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="mt-4 text-[13.5px] text-[var(--fy-faint)]">
                    Rien de prévu ce jour-là. Profitez-en pour avancer vos devoirs ou lancer une session Focus.
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </section>

          {/* Coming Up List */}
          <section
            style={{ gridArea: 'next' }}
            aria-labelledby="fy-next-h"
            className="min-w-0 rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
          >
            <h2 id="fy-next-h" className="text-[17px] font-medium tracking-[-0.02em]">
              À venir
            </h2>
            <ol className="mt-3 grid gap-1.5">
              {upcoming.map((ev) => {
                const d = parseIsoDate(ev.date);
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => goto(ev.date)}
                      aria-pressed={ev.date === sel}
                      className={`fy-focus flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[var(--muted)] ${
                        ev.date === sel ? 'bg-[var(--muted)]' : ''
                      }`}
                    >
                      <span className="grid h-[44px] w-[44px] flex-none place-items-center content-center rounded-xl bg-[var(--fy-soft)] leading-none text-[var(--fy-text)]">
                        <b className="text-[16px] tabular-nums">{d.getDate()}</b>
                        <small className="text-[10px] font-semibold uppercase">
                          {fmtMon.format(d).replace('.', '')}
                        </small>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">
                          {ev.title}
                        </span>
                        <span className="flex items-center gap-1.5 truncate text-[12px] text-[var(--muted-foreground)] tabular-nums">
                          <SubjectIcon
                            subject={ev.subject}
                            subjectColors={subjectColors}
                            className="size-3 shrink-0"
                            colored
                          />
                          <span className="truncate">
                            {ev.date === todayIso
                              ? "Aujourd'hui"
                              : fmtDowShort.format(d).replace('.', '')}{' '}
                            · {ev.startTime} · {ev.subject}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {upcoming.length === 0 && (
                <li className="p-2 text-[13px] text-[var(--fy-faint)]">
                  Aucun événement ou échéance à venir.
                </li>
              )}
            </ol>
          </section>
        </div>
      </div>

      {/* Add Schedule Event Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            className="fixed inset-0 z-[60] grid place-items-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Fermer"
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[3px]"
            />
            <motion.form
              onSubmit={handleSubmitEvent}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              className="relative grid w-full max-w-[460px] gap-3.5 rounded-[22px] bg-[var(--card)] p-6 text-[var(--foreground)] shadow-[var(--fy-pop)]"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em]">
                  Planifier un créneau
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Fermer"
                  className="fy-focus grid h-9 w-9 place-items-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                >
                  <XIcon className="size-5" />
                </button>
              </div>

              <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                Titre du créneau
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Révision chapitre intégrales"
                  autoFocus
                  className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3.5 text-[14.5px] text-[var(--foreground)] outline-none focus:border-[var(--fy-600)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Type
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as ScheduleEventKind)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[14px] text-[var(--foreground)]"
                  >
                    {(Object.keys(KIND_LABELS) as ScheduleEventKind[]).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Matière
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[14px] text-[var(--foreground)]"
                  >
                    {['Général', ...profile.subjects.filter((s) => s !== 'Général')].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Date
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-2.5 text-[13px] text-[var(--foreground)] tabular-nums"
                  />
                </label>
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Début
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-2.5 text-[13.5px] text-[var(--foreground)] tabular-nums"
                  />
                </label>
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Fin
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-2.5 text-[13.5px] text-[var(--foreground)] tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Chapitre lié (Cours)
                  <select
                    value={chapterId}
                    onChange={(e) => setChapterId(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-2.5 text-[13px] text-[var(--foreground)]"
                  >
                    <option value="">Aucun</option>
                    {activeChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.subject} · {c.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Devoir lié (Tâches)
                  <select
                    value={taskId}
                    onChange={(e) => setTaskId(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-2.5 text-[13px] text-[var(--foreground)]"
                  >
                    <option value="">Aucun</option>
                    {activeTasks
                      .filter((t) => t.status !== 'completed')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                Notes (optionnel)
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Objectif ou salle..."
                  className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3.5 text-[14px] text-[var(--foreground)]"
                />
              </label>

              <div className="mt-1 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="fy-ghost fy-focus h-10 rounded-full px-5 text-[14px] font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="fy-primary fy-focus h-10 rounded-full px-5 text-[14px] font-medium"
                >
                  Ajouter
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
