import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BookOpenIcon,
  CalendarPlusIcon,
  CheckIcon,
  ClockIcon,
  EllipsisIcon,
  FlagIcon,
  ListChecksIcon,
  MessageSquareIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TimerIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useAnimate,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { cn } from '../lib/utils';
import type { StudentProfile, StudyToolId } from '../types/chat';
import type {
  CourseChapter,
  FocusSession,
  FocusSoundId,
  StudyTask,
  TaskPriority,
  TaskStatus,
} from '../types/xelup';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

export interface FocusTimerState {
  phase: 'work' | 'break';
  isRunning: boolean;
  workMinutes: number;
  breakMinutes: number;
  secondsLeft: number;
  soundId: FocusSoundId;
  linkedTaskId: string | null;
  activeSubject: string;
}

interface TasksFocusViewProps {
  profile: StudentProfile;
  tasks: StudyTask[];
  chapters?: CourseChapter[];
  focusSessions: FocusSession[];
  timer: FocusTimerState;
  subjectColors?: Record<string, string>;
  onCreateTask: (
    task: Omit<StudyTask, 'id' | 'focusMinutesLogged' | 'createdAt' | 'updatedAt'>
  ) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onUpdateTaskFocusTarget?: (taskId: string, minutes: number | null) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleArchiveTask?: (taskId: string) => void;
  onAssignTaskToFocus: (task: StudyTask) => void;
  onToggleTimerRun: () => void;
  onResetTimer: () => void;
  onTakeBreakNow: () => void;
  onCompleteWorkNow: () => void;
  onChangeWorkMinutes: (minutes: number) => void;
  onChangeBreakMinutes: (minutes: 5 | 15 | 20) => void;
  onChangeSound: (soundId: FocusSoundId) => void;
  onChangeTimerSubject: (subject: string) => void;
  onAskNovaForTask: (subject: string, prompt: string, tool?: StudyToolId | null) => void;
  onScheduleTaskInCalendar?: (task: StudyTask) => void;
}

const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

const STATUSES: Array<{ id: TaskStatus; label: string; dot: string }> = [
  { id: 'todo', label: 'À faire', dot: 'var(--fy-hatch)' },
  { id: 'in_progress', label: 'En cours', dot: '#e8a317' },
  { id: 'review', label: 'À réviser', dot: '#3b5bdb' },
  { id: 'completed', label: 'Terminé', dot: 'var(--fy-600)' },
];

const PRI_LABEL: Record<TaskPriority, string> = {
  high: 'Haute',
  medium: 'Moyenne',
  low: 'Basse',
};

type TaskFilter = 'all' | 'high' | 'week';

interface DragState {
  id: string;
  pointerId: number;
  sx: number;
  sy: number;
  offX: number;
  offY: number;
  w: number;
  active: boolean;
  from: TaskStatus;
  beforeId: string | null;
  overCol: TaskStatus | null;
}

function formatTimerClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getDueBadge(task: StudyTask): { text: string; late: boolean } {
  if (!task.dueDate) return { text: 'Sans date', late: false };
  const target = new Date(task.dueDate);
  if (Number.isNaN(target.getTime())) return { text: 'Sans date', late: false };
  if (task.status === 'completed') {
    return {
      text: target.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
      late: false,
    };
  }
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMid = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((targetMid - todayMid) / 86_400_000);
  if (diffDays < 0) return { text: `${-diffDays}j retard`, late: true };
  if (diffDays === 0) return { text: "Aujourd'hui", late: true };
  if (diffDays === 1) return { text: 'Demain', late: false };
  return { text: `Dans ${diffDays} j`, late: false };
}

function getTaskProgress(task: StudyTask): number {
  if (task.status === 'completed') return 1;
  if (task.subtasks.length > 0) {
    const done = task.subtasks.filter((s) => s.done).length;
    return Math.max(task.status === 'todo' ? 0 : 0.15, done / task.subtasks.length);
  }
  if (task.status === 'review') return 0.85;
  if (task.status === 'in_progress') return 0.45;
  return 0;
}

function getSubjectTagClass(subject: string): string {
  const s = subject.toLowerCase();
  if (s.includes('math') || s.includes('info') || s.includes('nsi')) {
    return 'bg-[#e8eefd] text-[#2f55c9] dark:bg-[#9db3ff]/15 dark:text-[#9db3ff]';
  }
  if (s.includes('phys') || s.includes('svt') || s.includes('bio')) {
    return 'bg-[var(--fy-soft)] text-[var(--fy-text)]';
  }
  if (s.includes('philo') || s.includes('fran') || s.includes('hist')) {
    return 'bg-[#f0e9fc] text-[#7a4bc9] dark:bg-[#c7a9ff]/15 dark:text-[#c7a9ff]';
  }
  if (s.includes('lang') || s.includes('ang') || s.includes('éco') || s.includes('ses')) {
    return 'bg-[#fdf3e2] text-[#a5620a] dark:bg-[#f0b45a]/15 dark:text-[#f0b45a]';
  }
  return 'bg-[#fbe9f2] text-[#a6457a] dark:bg-[#f39cc8]/15 dark:text-[#f39cc8]';
}

function TaskCardBody({
  task,
  isFocusLinked,
  subjectColors,
  menuTrigger,
}: {
  task: StudyTask;
  isFocusLinked: boolean;
  subjectColors?: Record<string, string>;
  menuTrigger?: React.ReactNode;
}) {
  const due = getDueBadge(task);
  const prog = getTaskProgress(task);
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const hasTarget = Boolean(task.targetFocusMinutes && task.targetFocusMinutes > 0);
  const targetReached =
    hasTarget && task.focusMinutesLogged >= (task.targetFocusMinutes ?? 0);

  return (
    <>
      <div className="flex items-center gap-2">
        <span
          className={`inline-flex max-w-[152px] items-center gap-1 truncate rounded-full px-2.5 py-[3px] text-[11px] font-semibold ${getSubjectTagClass(
            task.subject
          )}`}
        >
          <SubjectIcon
            subject={task.subject}
            subjectColors={subjectColors}
            className="size-3 shrink-0"
          />
          <span className="truncate">{task.subject}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
            task.priority === 'high'
              ? 'text-[var(--fy-rose)]'
              : task.priority === 'medium'
                ? 'text-[var(--fy-amber)]'
                : 'text-[var(--muted-foreground)]'
          }`}
        >
          <FlagIcon className="size-3" />
          {PRI_LABEL[task.priority]}
        </span>
        {menuTrigger}
      </div>

      <p
        className={`mb-3 mt-2.5 text-[14.5px] font-semibold leading-[1.35] tracking-[-0.01em] ${
          task.status === 'completed'
            ? 'text-[var(--muted-foreground)] line-through decoration-[var(--fy-hatch)]'
            : 'text-[var(--foreground)]'
        }`}
      >
        {task.title}
      </p>

      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[var(--muted)]">
        <motion.div
          className="h-full origin-left rounded-full bg-[var(--fy-600)]"
          initial={false}
          animate={{ scaleX: prog }}
          transition={{ duration: 0.55, ease: E_OUT }}
        />
      </div>

      <div className="mt-3 flex items-center gap-2.5 whitespace-nowrap text-[11.5px] text-[var(--muted-foreground)] tabular-nums">
        <span
          className={`inline-flex items-center gap-1 ${
            due.late ? 'font-semibold text-[var(--fy-rose)]' : ''
          }`}
        >
          <ClockIcon className="size-3.5" />
          {due.text}
        </span>

        {task.subtasks.length > 0 ? (
          <span className="inline-flex items-center gap-1">
            <ListChecksIcon className="size-3.5" />
            {doneSubs}/{task.subtasks.length}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <MessageSquareIcon className="size-3.5" />
            {task.notes ? 1 : 0}
          </span>
        )}

        <span
          title={
            hasTarget
              ? targetReached
                ? 'Objectif Focus atteint (+XP bonus)'
                : `Objectif Focus : ${task.targetFocusMinutes} min`
              : undefined
          }
          className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
            isFocusLinked
              ? 'bg-[var(--fy-soft)] text-[var(--fy-text)]'
              : targetReached
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
          }`}
        >
          {isFocusLinked
            ? 'Focus actif'
            : hasTarget
              ? `${task.focusMinutesLogged}/${task.targetFocusMinutes}m${targetReached ? ' ✓' : ''}`
              : `${task.focusMinutesLogged}m`}
        </span>
      </div>
    </>
  );
}

function KanbanTaskCard({
  task,
  isPlaceholder,
  isFresh,
  celebrate,
  isFocusLinked,
  subjectColors,
  menuOpen,
  onToggleMenu,
  onMoveStatus,
  onOpenDetail,
  onStartFocus,
  onAskNova,
  onArchive,
  onDelete,
  onPointerDown,
}: {
  task: StudyTask;
  isPlaceholder: boolean;
  isFresh: boolean;
  celebrate: boolean;
  isFocusLinked: boolean;
  subjectColors?: Record<string, string>;
  menuOpen: boolean;
  onToggleMenu: (open: boolean) => void;
  onMoveStatus: (s: TaskStatus) => void;
  onOpenDetail: () => void;
  onStartFocus: () => void;
  onAskNova: () => void;
  onArchive?: () => void;
  onDelete: () => void;
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
}) {
  const [scope, run] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (celebrate && !reduce && scope.current) {
      run(scope.current, { scale: [1, 1.03, 1] }, { duration: 0.45, ease: E_INOUT });
    }
  }, [celebrate, reduce, run, scope]);

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const away = (e: PointerEvent) => {
      if (
        !menuRef.current?.contains(e.target as Node) &&
        !btnRef.current?.contains(e.target as Node)
      ) {
        onToggleMenu(false);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onToggleMenu(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [menuOpen, onToggleMenu]);

  const menuTrigger = (
    <button
      ref={btnRef}
      type="button"
      aria-label={`Actions pour "${task.title}"`}
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      onClick={(e) => {
        e.stopPropagation();
        onToggleMenu(!menuOpen);
      }}
      className="fy-focus ml-auto grid h-[28px] w-[28px] place-items-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
    >
      <EllipsisIcon className="size-4" />
    </button>
  );

  return (
    <motion.article
      layout
      data-fy-task={task.id}
      initial={isFresh ? { opacity: 0, y: -14, scale: 0.96 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        layout: { type: 'spring', bounce: 0, duration: 0.4 },
        default: { type: 'spring', bounce: 0, duration: 0.4 },
      }}
      onPointerDown={onPointerDown}
      onClick={() => {
        if (!menuOpen) onOpenDetail();
      }}
      className={`relative select-none rounded-2xl ${menuOpen ? 'z-20' : 'z-0'} ${
        isPlaceholder
          ? 'bg-transparent shadow-[inset_0_0_0_1.5px_var(--fy-400)]'
          : 'cursor-grab bg-[var(--card)] shadow-[var(--fy-shadow)] active:cursor-grabbing'
      } ${isFocusLinked && !isPlaceholder ? 'ring-2 ring-[var(--fy-600)]' : ''}`}
    >
      {isPlaceholder && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl bg-[var(--fy-soft)] opacity-60"
        />
      )}
      <div ref={scope} className={`px-3.5 pb-3 pt-3.5 ${isPlaceholder ? 'invisible' : ''}`}>
        <TaskCardBody
          task={task}
          isFocusLinked={isFocusLinked}
          subjectColors={subjectColors}
          menuTrigger={menuTrigger}
        />
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            ref={menuRef}
            role="menu"
            aria-label="Déplacer ou agir"
            initial={{ opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
            transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-2 top-11 z-30 min-w-[200px] origin-top-right rounded-[14px] bg-[var(--card)] p-1.5 shadow-[var(--fy-pop)]"
          >
            <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fy-faint)]">
              Déplacer vers
            </p>
            {STATUSES.map((s) => {
              const here = s.id === task.status;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="menuitem"
                  aria-disabled={here}
                  onClick={() => {
                    if (here) return;
                    onMoveStatus(s.id);
                    onToggleMenu(false);
                  }}
                  onKeyDown={(e: ReactKeyboardEvent<HTMLButtonElement>) => {
                    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                    e.preventDefault();
                    const items = [
                      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ??
                        []),
                    ];
                    const at = items.indexOf(e.currentTarget);
                    items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left text-[13px] outline-none ${
                    here
                      ? 'cursor-default text-[var(--fy-faint)]'
                      : 'hover:bg-[var(--fy-soft)] focus-visible:bg-[var(--fy-soft)]'
                  }`}
                >
                  <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: s.dot }} />
                  {s.label}
                  {here && <span className="ml-auto text-[11px]">Actuel</span>}
                </button>
              );
            })}

            <div className="my-1 border-t border-[var(--border)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onStartFocus();
                onToggleMenu(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--fy-soft)]"
            >
              <PlayIcon className="size-3.5 text-[var(--fy-text)]" />
              Lancer Focus
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onAskNova();
                onToggleMenu(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--fy-soft)]"
            >
              <SparklesIcon className="size-3.5 text-[var(--fy-text)]" />
              Aide Nova AI
            </button>

            {onArchive && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onArchive();
                  onToggleMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--fy-soft)]"
              >
                <ArchiveIcon className="size-3.5 text-[var(--muted-foreground)]" />
                Archiver
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDelete();
                onToggleMenu(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left text-[13px] text-[var(--fy-rose)] hover:bg-[var(--fy-rose-bg)]"
            >
              <Trash2Icon className="size-3.5" />
              Supprimer
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

export function TasksFocusView({
  profile,
  tasks,
  chapters = [],
  focusSessions,
  timer,
  subjectColors,
  onCreateTask,
  onUpdateTaskStatus,
  onUpdateTaskFocusTarget,
  onToggleSubtask,
  onAddSubtask,
  onDeleteTask,
  onToggleArchiveTask,
  onAssignTaskToFocus,
  onToggleTimerRun,
  onCompleteWorkNow,
  onAskNovaForTask,
  onScheduleTaskInCalendar,
}: TasksFocusViewProps) {
  const reduce = useReducedMotion();
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [menuTaskId, setMenuTaskId] = useState<string | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');

  // Drag state
  const [drag, setDrag] = useState<{ id: string; w: number; dropping: boolean } | null>(null);
  const [overCol, setOverCol] = useState<TaskStatus | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set());
  const [celebrateId, setCelebrateId] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const gx = useMotionValue(0);
  const gy = useMotionValue(0);

  // New task modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState(profile.subjects[0] ?? 'Général');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newStatus, setNewStatus] = useState<TaskStatus>('todo');
  const [newDueDate, setNewDueDate] = useState(() => {
    const d = new Date(Date.now() + 86_400_000);
    return d.toISOString().slice(0, 16);
  });
  const [newChapterId, setNewChapterId] = useState('');
  const [newTargetFocusMinutes, setNewTargetFocusMinutes] = useState<number | null>(null);
  const [newNotes, setNewNotes] = useState('');
  const [newSubtasksText, setNewSubtasksText] = useState('');

  const activeChapters = useMemo(() => chapters.filter((c) => c.deletedAt === null), [chapters]);
  const activeTasks = useMemo(() => tasks.filter((t) => !t.archivedAt), [tasks]);
  const archivedTasks = useMemo(() => tasks.filter((t) => Boolean(t.archivedAt)), [tasks]);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const onUpdateStatusRef = useRef(onUpdateTaskStatus);
  onUpdateStatusRef.current = onUpdateTaskStatus;

  const todayMinutes = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return focusSessions
      .filter((s) => s.completedAt >= start.getTime())
      .reduce((sum, s) => sum + s.durationMinutes, 0);
  }, [focusSessions]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    return activeTasks.filter((t) => {
      if (subjectFilter !== 'ALL' && t.subject !== subjectFilter) return false;
      if (filter === 'high' && t.priority !== 'high') return false;
      if (filter === 'week') {
        if (t.status === 'completed' || !t.dueDate) return false;
        const diff = new Date(t.dueDate).getTime() - now;
        if (Number.isNaN(diff) || diff > 7 * 86_400_000) return false;
      }
      if (q) {
        const hay = `${t.title} ${t.subject} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTasks, filter, searchQuery, subjectFilter]);

  const detailTask = useMemo(
    () => tasks.find((t) => t.id === detailTaskId) ?? null,
    [detailTaskId, tasks]
  );

  const handleMoveStatus = (taskId: string, newSt: TaskStatus) => {
    const prev = tasksRef.current.find((t) => t.id === taskId);
    if (!prev || prev.status === newSt) return;
    onUpdateStatusRef.current(taskId, newSt);
    if (newSt === 'completed') {
      setCelebrateId(taskId);
      toast.success('Tâche terminée ! +25 XP', { description: prev.title });
      window.setTimeout(() => setCelebrateId((c) => (c === taskId ? null : c)), 900);
    }
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      const wrap = wrapRef.current;
      if (!d || !wrap || e.pointerId !== d.pointerId) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
        d.active = true;
        setMenuTaskId(null);
        setDrag({ id: d.id, w: d.w, dropping: false });
      }
      const wr = wrap.getBoundingClientRect();
      gx.set(e.clientX - wr.left - d.offX);
      gy.set(e.clientY - wr.top - d.offY);
      const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const col = under?.closest<HTMLElement>('[data-fy-col]');
      if (!col) {
        setOverCol(null);
        d.overCol = null;
        return;
      }
      const status = col.dataset.fyCol as TaskStatus;
      d.overCol = status;
      setOverCol(status);
    };

    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      dragRef.current = null;
      if (!d.active) return;
      const targetCol = d.overCol;
      setOverCol(null);
      if (targetCol && targetCol !== d.from) {
        handleMoveStatus(d.id, targetCol);
      }
      setDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gx, gy, reduce]);

  const startDrag = (e: ReactPointerEvent<HTMLElement>, task: StudyTask) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button,[role=menu]')) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = e.currentTarget.getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    gx.set(r.left - wr.left);
    gy.set(r.top - wr.top);
    dragRef.current = {
      id: task.id,
      pointerId: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      offX: e.clientX - r.left,
      offY: e.clientY - r.top,
      w: r.width,
      active: false,
      from: task.status,
      beforeId: null,
      overCol: task.status,
    };
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const subtasks = newSubtasksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((title, idx) => ({
        id: `sub_${Date.now()}_${idx}`,
        title,
        done: false,
      }));
    const title = newTitle.trim();
    onCreateTask({
      title,
      subject: newSubject,
      priority: newPriority,
      status: newStatus,
      dueDate: newDueDate,
      chapterId: newChapterId || null,
      targetFocusMinutes: newTargetFocusMinutes,
      focusTargetAwarded: false,
      notes: newNotes.trim(),
      subtasks,
    });
    setFreshIds((prev) => new Set(prev).add(title));
    toast.success('Tâche ajoutée au tableau Kanban', { description: `${title} · ${newSubject}` });
    setNewTitle('');
    setNewNotes('');
    setNewSubtasksText('');
    setNewChapterId('');
    setNewTargetFocusMinutes(null);
    setShowNewModal(false);
  };

  const ghostTask = drag ? tasks.find((t) => t.id === drag.id) : undefined;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 py-6 pb-24 md:px-8 md:py-7">
        <div className="mx-auto max-w-[1360px]">
          {/* Header + Compact Focus Pill (powered by XELUP Time Tracker) */}
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--foreground)] sm:text-[34px]">
                Tâches &amp; Devoirs
              </h1>
              <p className="mt-1.5 text-[14px] text-[var(--muted-foreground)] tabular-nums">
                Glisse une carte entre les colonnes ou clique dessus pour gérer ses sous-tâches · {todayMinutes} min Focus aujourd&apos;hui.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Compact Live Focus Bar synced with Dashboard Time Tracker */}
              <div className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] pl-3.5 pr-1.5 shadow-[var(--fy-shadow)]">
                <span className="text-[12px] font-semibold text-[var(--fy-text)]">
                  Focus
                </span>
                <span className="font-mono text-[13.5px] font-semibold text-[var(--foreground)] tabular-nums">
                  {formatTimerClock(timer.secondsLeft)}
                </span>
                <button
                  type="button"
                  onClick={onToggleTimerRun}
                  aria-label={timer.isRunning ? 'Pause Focus' : 'Démarrer Focus'}
                  className="fy-primary grid size-7 place-items-center rounded-full"
                >
                  {timer.isRunning ? (
                    <PauseIcon className="size-3.5" fill="currentColor" strokeWidth={0} />
                  ) : (
                    <PlayIcon className="size-3.5 translate-x-px" fill="currentColor" strokeWidth={0} />
                  )}
                </button>
                {(timer.isRunning || timer.secondsLeft < timer.workMinutes * 60) && (
                  <button
                    type="button"
                    onClick={onCompleteWorkNow}
                    title="Enregistrer le Focus"
                    className="grid size-7 place-items-center rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] hover:brightness-95"
                  >
                    <CheckIcon className="size-3.5" strokeWidth={2.5} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="fy-primary fy-focus inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14px] font-medium"
              >
                <PlusIcon className="size-4" />
                <span>Nouvelle tâche</span>
              </button>
            </div>
          </div>

          {/* Segmented Filters & Search */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filtrer les tâches"
              className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-[var(--card)] p-[4px] shadow-[var(--fy-shadow)]"
            >
              {(
                [
                  { id: 'all', label: 'Toutes' },
                  { id: 'high', label: 'Priorité haute' },
                  { id: 'week', label: 'Cette semaine' },
                ] as Array<{ id: TaskFilter; label: string }>
              ).map((o) => {
                const on = filter === o.id && !showArchived;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setShowArchived(false);
                      setFilter(o.id);
                    }}
                    className={`relative h-9 flex-none whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ${
                      on
                        ? 'text-[#f2f8f4]'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {on && (
                      <motion.span
                        layoutId="fy-kanban-filter-pill"
                        className="fy-primary absolute inset-0 rounded-full"
                        transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                      />
                    )}
                    <span className="relative">{o.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher..."
                  className="h-9 w-44 rounded-full border border-[var(--border)] bg-[var(--card)] pl-8 pr-3 text-[13px] text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--fy-600)]"
                />
              </div>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filtrer par matière"
                className="h-9 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 text-[13px] text-[var(--foreground)]"
              >
                <option value="ALL">Toutes matières</option>
                {profile.subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {onToggleArchiveTask && (
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors',
                    showArchived
                      ? 'border-[var(--fy-600)] bg-[var(--fy-soft)] text-[var(--fy-text)]'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  )}
                >
                  <ArchiveIcon className="size-3.5" />
                  <span>Archives ({archivedTasks.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Kanban Board OR Archived View */}
          {showArchived ? (
            <div className="rounded-[20px] bg-[var(--card)] p-5 shadow-[var(--fy-shadow)]">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h2 className="text-[16px] font-semibold">
                  Tâches archivées ({archivedTasks.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowArchived(false)}
                  className="fy-chip rounded-full px-3 py-1 text-[12.5px] font-medium"
                >
                  Retour au tableau
                </button>
              </div>
              {archivedTasks.length === 0 ? (
                <p className="py-8 text-center text-[13.5px] text-[var(--muted-foreground)]">
                  Aucune tâche archivée pour le moment.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {archivedTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4"
                    >
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-[var(--fy-text)]">
                          {t.subject}
                        </span>
                        <p className="mt-0.5 text-[14px] font-semibold">{t.title}</p>
                        {t.notes && (
                          <p className="mt-1 truncate text-[12px] text-[var(--muted-foreground)]">
                            {t.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {onToggleArchiveTask && (
                          <button
                            type="button"
                            onClick={() => {
                              onToggleArchiveTask(t.id);
                              toast.success('Tâche restaurée', { description: t.title });
                            }}
                            className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]"
                            title="Restaurer"
                          >
                            <ArchiveRestoreIcon className="size-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTask(t.id)}
                          className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--fy-rose)]"
                          title="Supprimer"
                        >
                          <Trash2Icon className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div ref={wrapRef} className="relative">
              <div className="fy-kanban">
                {STATUSES.map((col) => {
                  const list = filteredTasks.filter((t) => t.status === col.id);
                  const isOver = overCol === col.id && drag && drag.id !== '';
                  return (
                    <section
                      key={col.id}
                      data-fy-col={col.id}
                      aria-label={`${col.label}, ${list.length} tâche(s)`}
                      className={`flex min-h-[430px] min-w-0 flex-col rounded-[20px] p-3.5 transition-[background-color,box-shadow] duration-200 ${
                        isOver
                          ? 'bg-[var(--fy-soft)] shadow-[inset_0_0_0_2px_var(--fy-400)]'
                          : 'bg-[color-mix(in_srgb,var(--card)_60%,transparent)] shadow-[inset_0_0_0_1px_var(--border)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 px-1 pb-3 pt-1">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: col.dot }}
                        />
                        <h2 className="text-[14.5px] font-semibold">{col.label}</h2>
                        <span className="ml-auto min-w-7 rounded-full bg-[var(--card)] px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums shadow-[inset_0_0_0_1px_var(--border)]">
                          {list.length}
                        </span>
                      </div>

                      <div className="grid min-h-[80px] min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3">
                        {list.map((task) => (
                          <KanbanTaskCard
                            key={task.id}
                            task={task}
                            isPlaceholder={drag?.id === task.id}
                            isFresh={freshIds.has(task.title)}
                            celebrate={celebrateId === task.id}
                            isFocusLinked={timer.linkedTaskId === task.id}
                            subjectColors={subjectColors}
                            menuOpen={menuTaskId === task.id}
                            onToggleMenu={(open) => setMenuTaskId(open ? task.id : null)}
                            onMoveStatus={(st) => handleMoveStatus(task.id, st)}
                            onOpenDetail={() => setDetailTaskId(task.id)}
                            onStartFocus={() => {
                              onAssignTaskToFocus(task);
                              toast.info('Cycle Focus lancé', { description: task.title });
                            }}
                            onAskNova={() =>
                              onAskNovaForTask(
                                task.subject,
                                `Aide-moi à réussir cette tâche : « ${task.title} » (${task.subject}).${
                                  task.notes ? ` Consignes : ${task.notes}` : ''
                                } Propose-moi un plan clair par étapes.`,
                                'explain'
                              )
                            }
                            onArchive={
                              onToggleArchiveTask
                                ? () => {
                                    onToggleArchiveTask(task.id);
                                    toast.info('Tâche archivée', { description: task.title });
                                  }
                                : undefined
                            }
                            onDelete={() => {
                              onDeleteTask(task.id);
                              toast.warning('Tâche supprimée', { description: task.title });
                            }}
                            onPointerDown={(e) => startDrag(e, task)}
                          />
                        ))}

                        {list.length === 0 && (
                          <p className="rounded-[14px] px-2.5 py-6 text-center text-[12.5px] text-[var(--fy-faint)] shadow-[inset_0_0_0_1.5px_var(--border)]">
                            Dépose une carte ici
                          </p>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>

              {drag && ghostTask && (
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-0 z-40 cursor-grabbing rounded-2xl bg-[var(--card)] px-3.5 pb-3 pt-3.5 shadow-[0_24px_50px_-16px_rgb(19_26_21/0.4)]"
                  style={{ x: gx, y: gy, width: drag.w }}
                  initial={{ scale: 1 }}
                  animate={{ scale: 1.03 }}
                  transition={{ duration: 0.2, ease: E_OUT }}
                >
                  <TaskCardBody
                    task={ghostTask}
                    isFocusLinked={timer.linkedTaskId === ghostTask.id}
                    subjectColors={subjectColors}
                    menuTrigger={<span className="ml-auto h-[28px] w-[28px]" />}
                  />
                </motion.div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Task Modal */}
      <AnimatePresence>
        {showNewModal && (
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
              onClick={() => setShowNewModal(false)}
              className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[3px]"
            />
            <motion.form
              onSubmit={handleCreateSubmit}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              className="relative grid w-full max-w-[480px] gap-3.5 rounded-[22px] bg-[var(--card)] p-6 text-[var(--foreground)] shadow-[var(--fy-pop)]"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em]">
                  Nouvelle tâche
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  aria-label="Fermer"
                  className="fy-focus grid h-9 w-9 place-items-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                >
                  <XIcon className="size-5" />
                </button>
              </div>

              <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                Titre
                <input
                  type="text"
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex : DM d'analyse sur les intégrales"
                  className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3.5 text-[14.5px] text-[var(--foreground)] outline-none focus:border-[var(--fy-600)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Matière
                  <select
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[13.5px] text-[var(--foreground)]"
                  >
                    {['Général', ...profile.subjects.filter((s) => s !== 'Général')].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Priorité
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[13.5px] text-[var(--foreground)]"
                  >
                    <option value="high">Haute</option>
                    <option value="medium">Moyenne</option>
                    <option value="low">Basse</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Colonne initiale
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[13.5px] text-[var(--foreground)]"
                  >
                    {STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                  Échéance
                  <input
                    type="datetime-local"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-2.5 text-[12.5px] text-[var(--foreground)] tabular-nums"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {activeChapters.length > 0 && (
                  <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                    Chapitre lié (Cours)
                    <select
                      value={newChapterId}
                      onChange={(e) => setNewChapterId(e.target.value)}
                      className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[13.5px] text-[var(--foreground)]"
                    >
                      <option value="">Aucun</option>
                      {activeChapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.subject} · {c.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className={cn('grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]', activeChapters.length === 0 && 'sm:col-span-2')}>
                  Durée Focus (optionnel · +XP bonus)
                  <select
                    value={newTargetFocusMinutes ?? ''}
                    onChange={(e) =>
                      setNewTargetFocusMinutes(e.target.value ? Number(e.target.value) : null)
                    }
                    className="h-11 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3 text-[13.5px] text-[var(--foreground)]"
                  >
                    <option value="">Libre (sans objectif)</option>
                    <option value="15">15 min (+25 XP bonus)</option>
                    <option value="25">25 min (+25 XP bonus)</option>
                    <option value="45">45 min (+36 XP bonus)</option>
                    <option value="60">60 min (+48 XP bonus)</option>
                    <option value="90">90 min (+72 XP bonus)</option>
                  </select>
                </label>
              </div>

              <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                Notes (optionnel)
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Consignes, exercices ou chapitres à revoir..."
                  className="resize-none rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] p-3 text-[13.5px] text-[var(--foreground)]"
                />
              </label>

              <label className="grid gap-1 text-[13px] font-medium text-[var(--muted-foreground)]">
                Sous-tâches (une par ligne)
                <textarea
                  rows={2}
                  value={newSubtasksText}
                  onChange={(e) => setNewSubtasksText(e.target.value)}
                  placeholder={'Relire le cours\nFaire les exercices 1 à 4'}
                  className="resize-none rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] p-3 text-[13.5px] text-[var(--foreground)]"
                />
              </label>

              <div className="mt-1 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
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

      {/* Task Detail & Subtasks Modal */}
      <AnimatePresence>
        {detailTask && (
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
              onClick={() => setDetailTaskId(null)}
              className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[3px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              className="relative grid w-full max-w-[520px] gap-4 rounded-[22px] bg-[var(--card)] p-6 text-[var(--foreground)] shadow-[var(--fy-pop)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getSubjectTagClass(
                      detailTask.subject
                    )}`}
                  >
                    <SubjectIcon
                      subject={detailTask.subject}
                      subjectColors={subjectColors}
                      className="size-3 shrink-0"
                    />
                    <span>
                      {detailTask.subject} · Priorité {PRI_LABEL[detailTask.priority]}
                    </span>
                  </span>
                  <h2 className="mt-2 text-[20px] font-semibold tracking-[-0.02em]">
                    {detailTask.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailTaskId(null)}
                  className="fy-focus grid h-9 w-9 place-items-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                >
                  <XIcon className="size-5" />
                </button>
              </div>

              {detailTask.notes && (
                <p className="rounded-xl bg-[var(--muted)] p-3 text-[13.5px] leading-relaxed text-[var(--muted-foreground)]">
                  {detailTask.notes}
                </p>
              )}

              {onUpdateTaskFocusTarget && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                    <TimerIcon className="size-4 text-[var(--primary)]" />
                    <span>
                      Objectif Focus :{' '}
                      <strong className="tabular-nums">
                        {detailTask.focusMinutesLogged}
                        {detailTask.targetFocusMinutes
                          ? ` / ${detailTask.targetFocusMinutes} min`
                          : ' min effectuées'}
                      </strong>
                    </span>
                  </span>
                  <select
                    value={detailTask.targetFocusMinutes ?? ''}
                    onChange={(e) =>
                      onUpdateTaskFocusTarget(
                        detailTask.id,
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                    aria-label="Durée Focus assignée"
                    className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-[12px] text-[var(--foreground)]"
                  >
                    <option value="">Libre</option>
                    <option value="15">15 min</option>
                    <option value="25">25 min</option>
                    <option value="45">45 min</option>
                    <option value="60">60 min</option>
                    <option value="90">90 min</option>
                  </select>
                </div>
              )}

              {detailTask.chapterId && (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-[12.5px]">
                  <BookOpenIcon className="size-4 text-[var(--fy-text)]" />
                  <span>
                    Chapitre lié :{' '}
                    <strong>
                      {activeChapters.find((c) => c.id === detailTask.chapterId)?.title ??
                        'Chapitre'}
                    </strong>
                  </span>
                </div>
              )}

              {/* Subtasks */}
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                  Sous-tâches ({detailTask.subtasks.filter((s) => s.done).length}/
                  {detailTask.subtasks.length})
                </h3>
                <ul className="mt-2 grid max-h-[180px] gap-1.5 overflow-y-auto">
                  {detailTask.subtasks.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => onToggleSubtask(detailTask.id, s.id)}
                        className="flex w-full items-center gap-2.5 rounded-xl bg-[var(--muted)] px-3 py-2 text-left text-[13.5px] hover:bg-[var(--fy-soft)]"
                      >
                        <span
                          className={`grid size-4 place-items-center rounded border ${
                            s.done
                              ? 'border-[var(--fy-700)] bg-[var(--fy-700)] text-white'
                              : 'border-[var(--border)] bg-[var(--card)]'
                          }`}
                        >
                          {s.done && <CheckIcon className="size-3" strokeWidth={3} />}
                        </span>
                        <span className={s.done ? 'line-through text-[var(--muted-foreground)]' : ''}>
                          {s.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  className="mt-2.5 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!subtaskDraft.trim()) return;
                    onAddSubtask(detailTask.id, subtaskDraft.trim());
                    setSubtaskDraft('');
                  }}
                >
                  <input
                    type="text"
                    value={subtaskDraft}
                    onChange={(e) => setSubtaskDraft(e.target.value)}
                    placeholder="Ajouter une étape..."
                    className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3 text-[13px]"
                  />
                  <button
                    type="submit"
                    className="fy-chip h-9 rounded-xl px-3 text-[12.5px] font-medium"
                  >
                    Ajouter
                  </button>
                </form>
              </div>

              {/* Action Strip */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    onAssignTaskToFocus(detailTask);
                    toast.info('Focus lancé', { description: detailTask.title });
                  }}
                  className="fy-primary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium"
                >
                  <PlayIcon className="size-3.5" fill="currentColor" strokeWidth={0} />
                  Lancer Focus
                </button>

                {onScheduleTaskInCalendar && (
                  <button
                    type="button"
                    onClick={() => {
                      onScheduleTaskInCalendar(detailTask);
                      setDetailTaskId(null);
                    }}
                    className="fy-ghost inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"
                  >
                    <CalendarPlusIcon className="size-3.5" />
                    Planifier
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onAskNovaForTask(
                      detailTask.subject,
                      `Aide-moi sur ce devoir : « ${detailTask.title} » (${detailTask.subject}).${
                        detailTask.notes ? ` Notes : ${detailTask.notes}` : ''
                      }`,
                      'explain'
                    );
                    setDetailTaskId(null);
                  }}
                  className="fy-chip inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"
                >
                  <SparklesIcon className="size-3.5 text-[var(--fy-text)]" />
                  Nova AI
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
