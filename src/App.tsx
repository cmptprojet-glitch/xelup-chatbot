/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  FileTextIcon,
  HistoryIcon,
  PanelLeftIcon,
  PenSquareIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { AnnalesCartesView } from './components/AnnalesCartesView';
import { AppRail } from './components/AppRail';
import { ArchivedZoneDrawer } from './components/ArchivedZoneDrawer';
import { ArtifactPanel } from './components/ArtifactPanel';
import { CalendarView } from './components/CalendarView';
import { CameraScannerModal } from './components/CameraScannerModal';
import { CoursesView, courseFileToAttachment } from './components/CoursesView';
import { DashboardView } from './components/DashboardView';
import { DesktopCoachBubble } from './components/DesktopCoachBubble';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MessageList } from './components/MessageList';
import {
  MultimodalComposer,
  type SlashCommand,
} from './components/MultimodalComposer';
import { ProfileView } from './components/ProfileView';
import { RevisionSheetModal } from './components/RevisionSheetModal';
import { SubjectIcon } from './components/SubjectIcon';
import {
  TasksFocusView,
  type FocusTimerState,
} from './components/TasksFocusView';
import { Toaster, toast } from './components/Toast';
import { COMMUNITY_STARTER_DECKS } from './data/studyDocsData';
import { parseAiInterruption } from './lib/aiErrors';
import { computeStreak } from './lib/analytics';
import { playFocusSound } from './lib/sounds';
import { cn, parseCsv } from './lib/utils';
import {
  buildWorkspaceContextPayload,
  DEFAULT_CONTEXT_SCOPE,
  getWorkspaceScopeOverview,
  type PinnedResourceRef,
  type WorkspaceContextScope,
} from './lib/workspaceContext';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_DASHBOARD_WIDGETS,
  DEFAULT_PROFILE,
  DEFAULT_SUBJECTS,
  type AppSettings,
  type ArtifactItem,
  type Attachment,
  type ChatMessage,
  type ChatSession,
  type DashboardWidgetConfig,
  type GroundingSource,
  type MessageVote,
  type ModelMode,
  type StudentProfile,
  type StudyToolId,
  type XelupSection,
} from './types/chat';
import type {
  ActivityEvent,
  ActivityKind,
  CourseChapter,
  CourseFile,
  FlashcardDeck,
  FlashcardItem,
  FocusSession,
  FocusSoundId,
  ReviewLogEntry,
  ReviewRating,
  ScheduleEvent,
  StreakGoalDays,
  StudyDocItem,
  StudyTask,
  TaskStatus,
} from './types/xelup';

const STORAGE_CHATS_KEY = 'xelup_nova_chats_v1';
const STORAGE_THEME_KEY = 'xelup_theme_v1';
const STORAGE_PROFILE_KEY = 'xelup_profile_v1';
const STORAGE_SETTINGS_KEY = 'xelup_settings_v1';
const STORAGE_CHAPTERS_KEY = 'xelup_chapters_v1';
const STORAGE_TASKS_KEY = 'xelup_tasks_v1';
const STORAGE_SCHEDULE_KEY = 'xelup_schedule_events_v1';
const STORAGE_FOCUS_SESSIONS_KEY = 'xelup_focus_sessions_v1';
const STORAGE_FOCUS_PREFS_KEY = 'xelup_focus_prefs_v1';
const STORAGE_DECKS_KEY = 'xelup_decks_v1';
const STORAGE_SAVED_DOCS_KEY = 'xelup_saved_docs_v1';
const STORAGE_REVIEW_LOGS_KEY = 'xelup_review_logs_v1';
const STORAGE_XP_EVENTS_KEY = 'xelup_xp_events_v1';
const STORAGE_STREAK_GOAL_KEY = 'xelup_streak_goal_v1';
const STORAGE_AI_CONTEXT_SCOPE_KEY = 'xelup_ai_context_scope_v1';

const TRASH_RETENTION_MS = 30 * 86_400_000;
const XELUP_APP_VERSION = '1.5.0';
const STORAGE_WARNING_BYTES = 3.8 * 1024 * 1024;

let lastQuotaToastAt = 0;
let nearLimitWarnedThisSession = false;

function estimateLocalStorageBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k) ?? '';
      total += (k.length + v.length) * 2;
    }
  } catch {
    return 0;
  }
  return total;
}

function safeSaveStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
    if (!nearLimitWarnedThisSession) {
      const bytes = estimateLocalStorageBytes();
      if (bytes >= STORAGE_WARNING_BYTES) {
        nearLimitWarnedThisSession = true;
        const mb = (bytes / (1024 * 1024)).toFixed(1);
        toast.warning('Stockage navigateur presque plein', {
          description: `${mb} Mo utilisés sur ~5 Mo. Archive ou supprime des fichiers volumineux.`,
        });
      }
    }
  } catch (err) {
    const now = Date.now();
    if (now - lastQuotaToastAt > 15_000) {
      lastQuotaToastAt = now;
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.code === 22);
      toast.warning(
        isQuota ? 'Espace de stockage saturé' : 'Sauvegarde locale impossible',
        {
          description:
            'Certaines modifications récentes risquent de ne pas être conservées. Libère de l’espace dans Matières & Cours.',
        }
      );
    }
  }
}

function formatTimerClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function createEmptyChat(
  modelMode: ModelMode = 'hydrogen',
  subject = 'Général'
): ChatSession {
  const now = Date.now();
  return {
    id: `chat_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'Nouvelle discussion',
    subject,
    modelMode,
    messages: [],
    artifacts: {},
    createdAt: now,
    updatedAt: now,
  };
}

function loadInitialChats(): ChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_CHATS_KEY);
    if (!raw) return [createEmptyChat()];
    const parsed = JSON.parse(raw) as ChatSession[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((c) => ({
        ...c,
        subject: c.subject || 'Général',
      }));
    }
  } catch {
    // ignore corrupted storage
  }
  return [createEmptyChat()];
}

function loadInitialProfile(): StudentProfile {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<StudentProfile>;
    const subjects =
      Array.isArray(parsed.subjects) && parsed.subjects.length > 0
        ? parsed.subjects
        : DEFAULT_PROFILE.subjects;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      lastName: parsed.lastName ?? DEFAULT_PROFILE.lastName,
      schoolType: parsed.schoolType ?? DEFAULT_PROFILE.schoolType,
      country: parsed.country ?? DEFAULT_PROFILE.country,
      establishment: parsed.establishment ?? DEFAULT_PROFILE.establishment,
      mainGoal: parsed.mainGoal ?? DEFAULT_PROFILE.mainGoal,
      specializations: Array.isArray(parsed.specializations)
        ? parsed.specializations.filter((s) => subjects.includes(s))
        : DEFAULT_PROFILE.specializations.filter((s) => subjects.includes(s)),
      subjects,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function loadInitialContextScope(): WorkspaceContextScope {
  try {
    const raw = localStorage.getItem(STORAGE_AI_CONTEXT_SCOPE_KEY);
    if (!raw) return DEFAULT_CONTEXT_SCOPE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceContextScope>;
    return {
      courses: parsed.courses ?? true,
      tasks: parsed.tasks ?? true,
      calendar: parsed.calendar ?? true,
      flashcards: parsed.flashcards ?? true,
      analytics: parsed.analytics ?? true,
    };
  } catch {
    return DEFAULT_CONTEXT_SCOPE;
  }
}

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const knownIds = new Set(DEFAULT_DASHBOARD_WIDGETS.map((w) => w.id));
    const savedWidgets = Array.isArray(parsed.dashboardWidgets)
      ? parsed.dashboardWidgets.filter(
          (w): w is DashboardWidgetConfig =>
            Boolean(w) && typeof w.id === 'string' && knownIds.has(w.id)
        )
      : [];
    const savedMap = new Map(savedWidgets.map((w) => [w.id, w]));
    const mergedWidgets: DashboardWidgetConfig[] = [
      ...savedWidgets,
      ...DEFAULT_DASHBOARD_WIDGETS.filter((w) => !savedMap.has(w.id)),
    ];

    return {
      accentColor: parsed.accentColor || DEFAULT_APP_SETTINGS.accentColor,
      weekStart:
        parsed.weekStart === 0 || parsed.weekStart === 1
          ? parsed.weekStart
          : DEFAULT_APP_SETTINGS.weekStart,
      sendShortcut:
        parsed.sendShortcut === 'enter' ||
        parsed.sendShortcut === 'ctrl_enter' ||
        parsed.sendShortcut === 'alt_enter'
          ? parsed.sendShortcut
          : DEFAULT_APP_SETTINGS.sendShortcut,
      dictateShortcut:
        parsed.dictateShortcut === 'ctrl_m' ||
        parsed.dictateShortcut === 'ctrl_shift_v' ||
        parsed.dictateShortcut === 'alt_d' ||
        parsed.dictateShortcut === 'off'
          ? parsed.dictateShortcut
          : DEFAULT_APP_SETTINGS.dictateShortcut,
      subjectColors:
        parsed.subjectColors && typeof parsed.subjectColors === 'object'
          ? parsed.subjectColors
          : DEFAULT_APP_SETTINGS.subjectColors,
      stepColors:
        Array.isArray(parsed.stepColors) && parsed.stepColors.length >= 2
          ? parsed.stepColors
          : DEFAULT_APP_SETTINGS.stepColors,
      notifications: {
        ...DEFAULT_APP_SETTINGS.notifications,
        ...(parsed.notifications ?? {}),
      },
      dashboardWidgets: mergedWidgets,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

function loadInitialChapters(): CourseChapter[] {
  try {
    const raw = localStorage.getItem(STORAGE_CHAPTERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CourseChapter[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (c) => c.deletedAt === null || now - c.deletedAt < TRASH_RETENTION_MS
    );
  } catch {
    return [];
  }
}

function loadInitialTasks(): StudyTask[] {
  try {
    const raw = localStorage.getItem(STORAGE_TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StudyTask[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((t) => ({
      ...t,
      status: ((t.status as string) === 'upcoming' ? 'todo' : t.status) as TaskStatus,
    }));
  } catch {
    return [];
  }
}

function loadInitialScheduleEvents(): ScheduleEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_SCHEDULE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScheduleEvent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialFocusSessions(): FocusSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_FOCUS_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FocusSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialTimer(defaultSubject: string): FocusTimerState {
  try {
    const raw = localStorage.getItem(STORAGE_FOCUS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        workMinutes: number;
        breakMinutes: 5 | 15 | 20;
        soundId: FocusSoundId;
        activeSubject: string;
      }>;
      const workMinutes =
        typeof parsed.workMinutes === 'number' && parsed.workMinutes > 0
          ? parsed.workMinutes
          : 25;
      const breakMinutes =
        parsed.breakMinutes === 5 ||
        parsed.breakMinutes === 15 ||
        parsed.breakMinutes === 20
          ? parsed.breakMinutes
          : 5;
      return {
        phase: 'work',
        isRunning: false,
        workMinutes,
        breakMinutes,
        secondsLeft: workMinutes * 60,
        soundId: parsed.soundId ?? 'zen_bell',
        linkedTaskId: null,
        activeSubject: parsed.activeSubject || defaultSubject,
      };
    }
  } catch {
    // ignore
  }
  return {
    phase: 'work',
    isRunning: false,
    workMinutes: 25,
    breakMinutes: 5,
    secondsLeft: 25 * 60,
    soundId: 'zen_bell',
    linkedTaskId: null,
    activeSubject: defaultSubject,
  };
}

function loadInitialDecks(): FlashcardDeck[] {
  try {
    const raw = localStorage.getItem(STORAGE_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FlashcardDeck[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialSavedDocIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialReviewLogs(): ReviewLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_REVIEW_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ReviewLogEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialXpEvents(): ActivityEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_XP_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ActivityEvent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialStreakGoal(): StreakGoalDays {
  try {
    const raw = Number(localStorage.getItem(STORAGE_STREAK_GOAL_KEY));
    if (raw === 7 || raw === 15 || raw === 30) return raw;
  } catch {
    // ignore
  }
  return 7;
}

export default function App() {
  const [chats, setChats] = useState<ChatSession[]>(loadInitialChats);
  const [activeChatId, setActiveChatId] = useState<string>(() => {
    const initial = loadInitialChats();
    return initial.find((c) => !c.archivedAt)?.id ?? initial[0].id;
  });
  const [profile, setProfile] = useState<StudentProfile>(loadInitialProfile);
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);

  const [chapters, setChapters] = useState<CourseChapter[]>(loadInitialChapters);
  const [tasks, setTasks] = useState<StudyTask[]>(loadInitialTasks);
  const [scheduleEvents, setScheduleEvents] = useState<ScheduleEvent[]>(
    loadInitialScheduleEvents
  );
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(
    loadInitialFocusSessions
  );
  const [decks, setDecks] = useState<FlashcardDeck[]>(loadInitialDecks);
  const [savedDocIds, setSavedDocIds] = useState<string[]>(
    loadInitialSavedDocIds
  );
  const [reviewLogs, setReviewLogs] = useState<ReviewLogEntry[]>(
    loadInitialReviewLogs
  );
  const [xpEvents, setXpEvents] = useState<ActivityEvent[]>(loadInitialXpEvents);
  const [streakGoalDays, setStreakGoalDays] = useState<StreakGoalDays>(
    loadInitialStreakGoal
  );
  const [timer, setTimer] = useState<FocusTimerState>(() =>
    loadInitialTimer(loadInitialProfile().subjects[0] ?? 'Général')
  );

  const [activeSection, setActiveSection] = useState<XelupSection>('dashboard');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [archiveZoneOpen, setArchiveZoneOpen] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [studyTool, setStudyTool] = useState<StudyToolId | null>(null);
  const [contextScope, setContextScope] = useState<WorkspaceContextScope>(
    loadInitialContextScope
  );
  const [pinnedResources, setPinnedResources] = useState<PinnedResourceRef[]>(
    []
  );
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [hasUpdateAvailable, setHasUpdateAvailable] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [revisionSheetOpen, setRevisionSheetOpen] = useState(false);
  const [isNovaDictating, setIsNovaDictating] = useState(false);
  const [pipModelAnnouncement, setPipModelAnnouncement] = useState<string | null>(
    null
  );
  const [pendingFlightFromRect, setPendingFlightFromRect] = useState<DOMRect | null>(
    null
  );
  const [sheetPrefill, setSheetPrefill] = useState<{
    subject?: string;
    title?: string;
    sourceText?: string;
    detailLevel?: 'express' | 'complete' | 'formulas';
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const deadlineWarnedRef = useRef(false);
  const updateNotifiedVersionRef = useRef<string | null>(null);
  const modelAnnounceTimerRef = useRef<number | null>(null);

  const triggerModelAnnouncement = useCallback((ledLabel: string) => {
    if (modelAnnounceTimerRef.current) {
      window.clearTimeout(modelAnnounceTimerRef.current);
    }
    setPipModelAnnouncement(ledLabel);
    modelAnnounceTimerRef.current = window.setTimeout(() => {
      setPipModelAnnouncement(null);
      modelAnnounceTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (modelAnnounceTimerRef.current) {
        window.clearTimeout(modelAnnounceTimerRef.current);
      }
    };
  }, []);

  const handleUpdateSubjectColor = useCallback(
    (subjectName: string, hexColor: string) => {
      setSettings((prev) => ({
        ...prev,
        subjectColors: {
          ...(prev.subjectColors ?? {}),
          [subjectName]: hexColor,
        },
      }));
    },
    []
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    safeSaveStorage(STORAGE_THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty('--fy-a', settings.accentColor);
    safeSaveStorage(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    safeSaveStorage(STORAGE_CHATS_KEY, JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    safeSaveStorage(STORAGE_PROFILE_KEY, JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    safeSaveStorage(STORAGE_CHAPTERS_KEY, JSON.stringify(chapters));
  }, [chapters]);

  useEffect(() => {
    safeSaveStorage(STORAGE_TASKS_KEY, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    safeSaveStorage(STORAGE_SCHEDULE_KEY, JSON.stringify(scheduleEvents));
  }, [scheduleEvents]);

  useEffect(() => {
    safeSaveStorage(
      STORAGE_FOCUS_SESSIONS_KEY,
      JSON.stringify(focusSessions)
    );
  }, [focusSessions]);

  useEffect(() => {
    safeSaveStorage(STORAGE_DECKS_KEY, JSON.stringify(decks));
  }, [decks]);

  useEffect(() => {
    safeSaveStorage(STORAGE_SAVED_DOCS_KEY, JSON.stringify(savedDocIds));
  }, [savedDocIds]);

  useEffect(() => {
    safeSaveStorage(STORAGE_REVIEW_LOGS_KEY, JSON.stringify(reviewLogs));
  }, [reviewLogs]);

  useEffect(() => {
    safeSaveStorage(STORAGE_XP_EVENTS_KEY, JSON.stringify(xpEvents));
  }, [xpEvents]);

  useEffect(() => {
    safeSaveStorage(STORAGE_STREAK_GOAL_KEY, String(streakGoalDays));
  }, [streakGoalDays]);

  useEffect(() => {
    safeSaveStorage(
      STORAGE_AI_CONTEXT_SCOPE_KEY,
      JSON.stringify(contextScope)
    );
  }, [contextScope]);

  useEffect(() => {
    safeSaveStorage(
      STORAGE_FOCUS_PREFS_KEY,
      JSON.stringify({
        workMinutes: timer.workMinutes,
        breakMinutes: timer.breakMinutes,
        soundId: timer.soundId,
        activeSubject: timer.activeSubject,
      })
    );
  }, [
    timer.workMinutes,
    timer.breakMinutes,
    timer.soundId,
    timer.activeSubject,
  ]);

  // Warn once at startup if urgent deadlines (< 24h or overdue) exist and user opted in
  useEffect(() => {
    if (deadlineWarnedRef.current) return;
    deadlineWarnedRef.current = true;
    if (!settings.notifications.urgentDeadlines) return;
    const now = Date.now();
    const urgent = tasks.filter((t) => {
      if (t.archivedAt || t.status === 'completed' || !t.dueDate) return false;
      const target = new Date(t.dueDate).getTime();
      return !Number.isNaN(target) && target - now <= 86_400_000;
    });
    if (urgent.length > 0) {
      toast.warning(
        urgent.length === 1
          ? '1 devoir urgent (< 24 h)'
          : `${urgent.length} devoirs urgents (< 24 h)`,
        {
          description: urgent
            .slice(0, 2)
            .map((t) => t.title)
            .join(' · '),
          action: {
            label: 'Voir',
            onClick: () => setActiveSection('tasks'),
          },
        }
      );
    }
  }, [settings.notifications.urgentDeadlines, tasks]);

  // App update check against /api/version
  const checkForUpdates = useCallback(async (manual = false) => {
    if (manual) setCheckingUpdates(true);
    try {
      const res = await fetch('/api/version', { cache: 'no-store' });
      if (!res.ok) throw new Error('Vérification indisponible');
      const data = (await res.json()) as {
        version?: string;
        title?: string;
        notes?: string;
      };
      if (data.version && data.version !== XELUP_APP_VERSION) {
        setHasUpdateAvailable(true);
        if (
          manual ||
          (settings.notifications.productUpdates &&
            updateNotifiedVersionRef.current !== data.version)
        ) {
          updateNotifiedVersionRef.current = data.version;
          toast.info(data.title || 'Mise à jour disponible', {
            description:
              data.notes ||
              `Version v${data.version} prête à être appliquée.`,
            duration: 12000,
            action: {
              label: 'Mettre à jour',
              onClick: () => window.location.reload(),
            },
          });
        }
      } else {
        setHasUpdateAvailable(false);
        if (manual) {
          toast.success('XELUP est à jour', {
            description: `Version v${XELUP_APP_VERSION} active.`,
          });
        }
      }
    } catch {
      if (manual) {
        toast.error('Vérification impossible', {
          description: 'Impossible de joindre le serveur de mise à jour.',
          action: {
            label: 'Réessayer',
            onClick: () => void checkForUpdates(true),
          },
        });
      }
    } finally {
      if (manual) setCheckingUpdates(false);
    }
  }, [settings.notifications.productUpdates]);

  useEffect(() => {
    void checkForUpdates(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [checkForUpdates]);

  const addXpEvent = useCallback(
    (kind: ActivityKind, xp: number, label: string, subject?: string) => {
      if (xp <= 0) return;
      const evt: ActivityEvent = {
        id: `xp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        xp,
        label,
        subject,
        createdAt: Date.now(),
      };
      setXpEvents((prev) => [evt, ...prev].slice(0, 1000));
    },
    []
  );

  const totalXp = useMemo(
    () => xpEvents.reduce((sum, e) => sum + e.xp, 0),
    [xpEvents]
  );

  const streakInfo = useMemo(
    () => computeStreak(focusSessions, reviewLogs, xpEvents),
    [focusSessions, reviewLogs, xpEvents]
  );

  const scopeOverview = useMemo(
    () =>
      getWorkspaceScopeOverview({
        profile,
        chapters,
        tasks,
        focusSessions,
        decks,
        savedDocIds,
        reviewLogs,
        xpEvents,
        streakGoalDays,
        scheduleEvents,
      }),
    [
      chapters,
      decks,
      focusSessions,
      profile,
      reviewLogs,
      savedDocIds,
      scheduleEvents,
      streakGoalDays,
      tasks,
      xpEvents,
    ]
  );

  const handleToggleContextScope = useCallback(
    (key: keyof WorkspaceContextScope) => {
      setContextScope((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    []
  );

  const handleTogglePinnedResource = useCallback((ref: PinnedResourceRef) => {
    setPinnedResources((prev) => {
      const exists = prev.some((p) => p.kind === ref.kind && p.id === ref.id);
      if (exists) {
        return prev.filter((p) => !(p.kind === ref.kind && p.id === ref.id));
      }
      return [...prev, ref].slice(0, 6);
    });
  }, []);

  const recordFocusMinutes = useCallback(
    (minutes: number, taskId: string | null, fallbackSubject: string) => {
      if (minutes <= 0) return;
      const linkedTask = taskId
        ? tasks.find((t) => t.id === taskId) ?? null
        : null;
      const resolvedSubject = linkedTask ? linkedTask.subject : fallbackSubject;
      const newSession: FocusSession = {
        id: `focus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        taskId: linkedTask ? linkedTask.id : null,
        taskTitle: linkedTask ? linkedTask.title : 'Session libre',
        subject: resolvedSubject,
        durationMinutes: minutes,
        completedAt: Date.now(),
      };
      setFocusSessions((prev) => [newSession, ...prev]);
      addXpEvent(
        'focus',
        20 + minutes * 2,
        `Session Focus (${minutes} min)`,
        resolvedSubject
      );

      if (linkedTask) {
        const newLogged = linkedTask.focusMinutesLogged + minutes;
        const targetMins = linkedTask.targetFocusMinutes ?? 0;
        const reachedTarget =
          targetMins > 0 &&
          newLogged >= targetMins &&
          !linkedTask.focusTargetAwarded;

        if (reachedTarget) {
          const bonusXp = Math.max(25, Math.round(targetMins * 0.8));
          addXpEvent(
            'focus',
            bonusXp,
            `Objectif Focus atteint (${targetMins} min) : ${linkedTask.title}`,
            resolvedSubject
          );
          toast.success(`Objectif Focus atteint (+${bonusXp} XP) !`, {
            description: `${linkedTask.title} · ${newLogged}/${targetMins} min`,
          });
        }

        setTasks((prev) =>
          prev.map((t) =>
            t.id === linkedTask.id
              ? {
                  ...t,
                  focusMinutesLogged: newLogged,
                  focusTargetAwarded: t.focusTargetAwarded || reachedTarget,
                  updatedAt: Date.now(),
                }
              : t
          )
        );
      }
    },
    [addXpEvent, tasks]
  );

  // Pomodoro tick interval
  useEffect(() => {
    if (!timer.isRunning) return;
    const id = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.isRunning || prev.secondsLeft <= 0) return prev;
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timer.isRunning]);

  // Handle countdown reaching 0 cleanly outside state updater
  useEffect(() => {
    if (!timer.isRunning || timer.secondsLeft > 0) return;

    playFocusSound(timer.soundId);

    if (timer.phase === 'work') {
      recordFocusMinutes(
        timer.workMinutes,
        timer.linkedTaskId,
        timer.activeSubject
      );
      toast.success('Session Focus terminée !', {
        description: `${timer.workMinutes} min enregistrées en ${timer.activeSubject}.`,
      });
      setTimer((prev) => ({
        ...prev,
        phase: 'break',
        isRunning: false,
        secondsLeft: prev.breakMinutes * 60,
      }));
    } else {
      toast.info('Pause terminée', {
        description: 'Prêt pour une nouvelle session Focus.',
      });
      setTimer((prev) => ({
        ...prev,
        phase: 'work',
        isRunning: false,
        secondsLeft: prev.workMinutes * 60,
      }));
    }
  }, [
    recordFocusMinutes,
    timer.activeSubject,
    timer.isRunning,
    timer.linkedTaskId,
    timer.phase,
    timer.secondsLeft,
    timer.soundId,
    timer.workMinutes,
  ]);

  const activeChat = useMemo(
    () =>
      chats.find((c) => c.id === activeChatId) ??
      chats.find((c) => !c.archivedAt) ??
      chats[0],
    [chats, activeChatId]
  );

  const activeChatsCount = useMemo(
    () => chats.filter((c) => !c.archivedAt).length,
    [chats]
  );

  useEffect(() => {
    if (activeChat && activeChat.id !== activeChatId) {
      setActiveChatId(activeChat.id);
    }
  }, [activeChat, activeChatId]);

  const subjectOptions = useMemo(() => {
    return Array.from(
      new Set(['Général', ...profile.subjects, ...DEFAULT_SUBJECTS])
    );
  }, [profile.subjects]);

  const activeArtifact: ArtifactItem | null = useMemo(() => {
    if (!activeChat || !activeArtifactId) return null;
    return activeChat.artifacts[activeArtifactId] ?? null;
  }, [activeChat, activeArtifactId]);

  const latestChatArtifact: ArtifactItem | null = useMemo(() => {
    if (!activeChat) return null;
    const list = Object.values(activeChat.artifacts);
    if (list.length === 0) return null;
    return list.sort((a, b) => b.updatedAt - a.updatedAt)[0];
  }, [activeChat]);

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleNewChat = useCallback(
    (subjectOverride?: string) => {
      handleStopStreaming();
      setActiveArtifactId(null);
      setAttachments([]);
      setInput('');
      setStudyTool(null);
      setPinnedResources([]);
      setActiveSection('nova');

      if (activeChat && activeChat.messages.length === 0 && !subjectOverride) {
        return;
      }

      const fresh = createEmptyChat(
        activeChat?.modelMode ?? 'hydrogen',
        subjectOverride ?? activeChat?.subject ?? 'Général'
      );
      setChats((prev) => [fresh, ...prev]);
      setActiveChatId(fresh.id);
    },
    [activeChat, handleStopStreaming]
  );

  const handleSelectChat = useCallback(
    (chatId: string) => {
      setActiveSection('nova');
      if (chatId === activeChatId) return;
      handleStopStreaming();
      setActiveChatId(chatId);
      setActiveArtifactId(null);
      setAttachments([]);
      setInput('');
      setStudyTool(null);
      setPinnedResources([]);
    },
    [activeChatId, handleStopStreaming]
  );

  const handleRenameChat = useCallback((chatId: string, newTitle: string) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId ? { ...c, title: newTitle, updatedAt: Date.now() } : c
      )
    );
  }, []);

  const handleDeleteChat = useCallback(
    (chatId: string) => {
      if (chatId === activeChatId) {
        handleStopStreaming();
        setActiveArtifactId(null);
      }
      setChats((prev) => {
        const remaining = prev.filter((c) => c.id !== chatId);
        const remainingUnarchived = remaining.filter((c) => !c.archivedAt);
        if (remainingUnarchived.length === 0) {
          const fresh = createEmptyChat();
          setActiveChatId(fresh.id);
          return [fresh, ...remaining];
        }
        if (chatId === activeChatId) {
          setActiveChatId(remainingUnarchived[0].id);
        }
        return remaining;
      });
      toast.warning('Discussion supprimée');
    },
    [activeChatId, handleStopStreaming]
  );

  const handleUnarchiveChat = useCallback((chatId: string) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? { ...c, archivedAt: null, updatedAt: Date.now() }
          : c
      )
    );
    toast.success('Discussion restaurée');
  }, []);

  const handleArchiveChat = useCallback(
    (chatId: string) => {
      const target = chats.find((c) => c.id === chatId);
      const now = Date.now();
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? { ...c, archivedAt: now, updatedAt: now }
            : c
        )
      );
      toast.info('Discussion archivée', {
        description: target?.title
          ? `« ${target.title} » reste accessible dans votre espace.`
          : 'La discussion reste consultable ici.',
        action: {
          label: 'Annuler',
          onClick: () => handleUnarchiveChat(chatId),
        },
      });
    },
    [chats, handleUnarchiveChat]
  );

  const handleDeleteAllChats = useCallback(() => {
    handleStopStreaming();
    setActiveArtifactId(null);
    const fresh = createEmptyChat();
    setChats([fresh]);
    setActiveChatId(fresh.id);
    toast.warning('Historique effacé');
  }, [handleStopStreaming]);

  const handleModelChange = useCallback(
    (mode: ModelMode) => {
      if (!activeChat) return;
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id ? { ...c, modelMode: mode } : c
        )
      );
    },
    [activeChat]
  );

  const handleSubjectChange = useCallback(
    (subject: string) => {
      if (!activeChat) return;
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id ? { ...c, subject } : c
        )
      );
    },
    [activeChat]
  );

  const runAssistantCompletion = useCallback(
    async (
      targetChatId: string,
      historyMessages: ChatMessage[],
      modelMode: ModelMode,
      subject: string,
      activeTool: StudyToolId | null,
      currentOpenArtifact: ArtifactItem | null
    ) => {
      const assistantMsgId = `msg_${Date.now()}_ai`;
      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
      };

      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                messages: [...historyMessages, placeholderAssistant],
                updatedAt: Date.now(),
              }
            : c
        )
      );

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      try {
        const workspaceContext = buildWorkspaceContextPayload({
          scope: contextScope,
          activeSubject: subject,
          profile,
          chapters,
          tasks,
          focusSessions,
          decks,
          savedDocIds,
          reviewLogs,
          xpEvents,
          streakGoalDays,
          scheduleEvents,
          pinnedResources,
        });

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            modelMode,
            subject,
            studyTool: activeTool,
            studentProfile: profile,
            workspaceContext,
            activeArtifact: currentOpenArtifact
              ? {
                  id: currentOpenArtifact.id,
                  title: currentOpenArtifact.title,
                  kind: currentOpenArtifact.kind,
                  content: currentOpenArtifact.content,
                }
              : null,
            messages: historyMessages
              .filter(
                (m) =>
                  !(
                    m.role === 'assistant' &&
                    (m.isError || m.isInterrupted) &&
                    (!m.content || m.content === m.interruptionReason)
                  )
              )
              .map((m) => ({
                role: m.role,
                content: m.content,
                attachments: m.attachments?.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  dataUrl: a.dataUrl,
                })),
                artifactId: m.artifactId,
                artifactTitle: m.artifactTitle,
              })),
          }),
        });

        if (!response.ok || !response.body) {
          throw new Error(`Erreur serveur (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;

            let event: {
              type: string;
              text?: string;
              message?: string;
              sources?: GroundingSource[];
              artifact?: {
                id: string;
                title: string;
                kind: 'text' | 'code' | 'sheet';
                content: string;
                language?: string;
              };
              task?: {
                id: string;
                title: string;
                subject: string;
                priority: 'high' | 'medium' | 'low';
                status: TaskStatus;
                dueDate: string;
                notes: string;
                subtasks: Array<{ id: string; title: string; done: boolean }>;
              };
            };

            try {
              event = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (event.type === 'thought' && event.text) {
              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== targetChatId) return c;
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? { ...m, thought: (m.thought ?? '') + event.text }
                        : m
                    ),
                  };
                })
              );
            } else if (event.type === 'text' && event.text) {
              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== targetChatId) return c;
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? { ...m, content: m.content + event.text }
                        : m
                    ),
                    updatedAt: Date.now(),
                  };
                })
              );
            } else if (event.type === 'sources' && event.sources) {
              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== targetChatId) return c;
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? { ...m, sources: event.sources }
                        : m
                    ),
                  };
                })
              );
            } else if (event.type === 'artifact' && event.artifact) {
              const art = event.artifact;
              const now = Date.now();
              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== targetChatId) return c;
                  const existing = c.artifacts[art.id];
                  const newVersion = {
                    id: `ver_${now}_${Math.random().toString(36).slice(2, 5)}`,
                    title: art.title,
                    kind: art.kind,
                    content: art.content,
                    language: art.language,
                    createdAt: now,
                  };
                  const updatedArtifact: ArtifactItem = existing
                    ? {
                        ...existing,
                        title: art.title || existing.title,
                        content: art.content,
                        language: art.language ?? existing.language,
                        versions: [...existing.versions, newVersion],
                        updatedAt: now,
                      }
                    : {
                        id: art.id,
                        title: art.title,
                        kind: art.kind,
                        content: art.content,
                        language: art.language,
                        versions: [newVersion],
                        updatedAt: now,
                      };

                  return {
                    ...c,
                    artifacts: {
                      ...c.artifacts,
                      [art.id]: updatedArtifact,
                    },
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            artifactId: art.id,
                            artifactTitle: updatedArtifact.title,
                            artifactKind: updatedArtifact.kind,
                          }
                        : m
                    ),
                    updatedAt: now,
                  };
                })
              );
              setActiveArtifactId(art.id);
            } else if (event.type === 'task_created' && event.task) {
              const t = event.task;
              const now = Date.now();
              const newTask: StudyTask = {
                id: t.id,
                title: t.title,
                subject: t.subject,
                priority: t.priority,
                status: ((t.status as string) === 'upcoming' ? 'todo' : t.status) || 'todo',
                dueDate: t.dueDate,
                notes: t.notes,
                subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
                focusMinutesLogged: 0,
                createdAt: now,
                updatedAt: now,
              };
              setTasks((prev) => [newTask, ...prev]);
              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== targetChatId) return c;
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            createdTasks: [
                              ...(m.createdTasks ?? []),
                              {
                                id: newTask.id,
                                title: newTask.title,
                                subject: newTask.subject,
                                priority: newTask.priority,
                                dueDate: newTask.dueDate,
                              },
                            ],
                          }
                        : m
                    ),
                    updatedAt: now,
                  };
                })
              );
            } else if (event.type === 'error') {
              const details = parseAiInterruption(event.message);
              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== targetChatId) return c;
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: m.content || details.reason,
                            isError: true,
                            isInterrupted: true,
                            interruptionReason: details.reason,
                          }
                        : m
                    ),
                  };
                })
              );
              toast.error(details.title, {
                description: details.reason,
                action: {
                  label: 'Réessayer',
                  onClick: () =>
                    void runAssistantCompletion(
                      targetChatId,
                      historyMessages,
                      modelMode,
                      subject,
                      activeTool,
                      currentOpenArtifact
                    ),
                },
              });
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          const details = parseAiInterruption(err);
          setChats((prev) =>
            prev.map((c) => {
              if (c.id !== targetChatId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: m.content || details.reason,
                        isError: !m.content,
                        isInterrupted: true,
                        interruptionReason: details.reason,
                      }
                    : m
                ),
              };
            })
          );
          toast.error(details.title, {
            description: details.reason,
            action: {
              label: 'Réessayer',
              onClick: () =>
                void runAssistantCompletion(
                  targetChatId,
                  historyMessages,
                  modelMode,
                  subject,
                  activeTool,
                  currentOpenArtifact
                ),
            },
          });
        }
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);
      }
    },
    [
      chapters,
      contextScope,
      decks,
      focusSessions,
      pinnedResources,
      profile,
      reviewLogs,
      savedDocIds,
      scheduleEvents,
      streakGoalDays,
      tasks,
      xpEvents,
    ]
  );

  const sendUserMessage = useCallback(
    async (
      textOverride?: string,
      toolOverride?: StudyToolId | null,
      targetChatOverride?: ChatSession,
      attachmentsOverride?: Attachment[],
      originEl?: HTMLElement | null
    ) => {
      const targetChat = targetChatOverride ?? activeChat;
      if (!targetChat || isStreaming) return;

      const text = (textOverride ?? input).trim();
      const files = attachmentsOverride ?? attachments;
      if (!text && files.length === 0) return;

      const sourceEl =
        originEl ??
        (typeof document !== 'undefined'
          ? (document.querySelector('[data-nova-composer-send="true"]') as HTMLElement | null) ??
            (document.querySelector('[data-pip-hero="true"]') as HTMLElement | null)
          : null);
      if (sourceEl) {
        setPendingFlightFromRect(sourceEl.getBoundingClientRect());
      }

      const effectiveTool =
        toolOverride !== undefined ? toolOverride : studyTool;

      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}_user`,
        role: 'user',
        content: text,
        attachments: files.length > 0 ? files : undefined,
        studyTool: effectiveTool ?? undefined,
        createdAt: Date.now(),
      };

      const isFirstMessage = targetChat.messages.length === 0;
      const updatedHistory = [...targetChat.messages, userMsg];

      setInput('');
      setAttachments([]);
      setStudyTool(null);
      if (effectiveTool === 'exam') {
        addXpEvent('exam', 12, 'Session Mode Examen', targetChat.subject);
      } else if (effectiveTool === 'solve_steps') {
        addXpEvent('nova', 10, 'Résolution pas à pas', targetChat.subject);
      } else {
        addXpEvent('nova', 8, 'Question Nova AI', targetChat.subject);
      }

      if (targetChat.archivedAt) {
        setChats((prev) =>
          prev.map((c) =>
            c.id === targetChat.id
              ? { ...c, archivedAt: null, updatedAt: Date.now() }
              : c
          )
        );
      }

      if (isFirstMessage && text) {
        fetch('/api/chat/title', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: text }),
        })
          .then((r) => r.json())
          .then((data: { title?: string }) => {
            if (data.title) {
              handleRenameChat(targetChat.id, data.title);
            }
          })
          .catch(() => {
            // non-fatal
          });
      }

      await runAssistantCompletion(
        targetChat.id,
        updatedHistory,
        targetChat.modelMode,
        targetChat.subject,
        effectiveTool,
        activeArtifact
      );
    },
    [
      activeArtifact,
      activeChat,
      addXpEvent,
      attachments,
      handleRenameChat,
      input,
      isStreaming,
      runAssistantCompletion,
      studyTool,
    ]
  );

  const handleLaunchFromModule = useCallback(
    (subject: string, prompt: string, tool?: StudyToolId) => {
      handleStopStreaming();
      setActiveArtifactId(null);
      setAttachments([]);
      setInput('');
      setStudyTool(null);
      setActiveSection('nova');

      const fresh = createEmptyChat(activeChat?.modelMode ?? 'hydrogen', subject);
      setChats((prev) => [fresh, ...prev]);
      setActiveChatId(fresh.id);
      void sendUserMessage(prompt, tool ?? null, fresh);
    },
    [activeChat?.modelMode, handleStopStreaming, sendUserMessage]
  );

  const handleSendCourseFileToNova = useCallback(
    (
      subject: string,
      file: CourseFile,
      prompt?: string,
      tool?: StudyToolId
    ) => {
      handleStopStreaming();
      setActiveArtifactId(null);
      setAttachments([]);
      setInput('');
      setStudyTool(null);
      setActiveSection('nova');

      const att = courseFileToAttachment(file);
      const fresh = createEmptyChat(activeChat?.modelMode ?? 'hydrogen', subject);
      setChats((prev) => [fresh, ...prev]);
      setActiveChatId(fresh.id);
      void sendUserMessage(
        prompt || `Analyse ce document : ${file.name}`,
        tool ?? null,
        fresh,
        [att]
      );
    },
    [activeChat?.modelMode, handleStopStreaming, sendUserMessage]
  );

  const handleSubmitCameraScan = useCallback(
    ({
      attachment,
      subject,
      prompt,
      mode,
    }: {
      attachment: Attachment;
      subject: string;
      prompt: string;
      mode: 'solve_steps' | 'exam' | 'attach';
    }) => {
      setActiveSection('nova');
      addXpEvent('scan', 12, 'Exercice scanné (Caméra)', subject);

      if (mode === 'attach') {
        if (activeChat && subject && activeChat.subject !== subject) {
          handleSubjectChange(subject);
        }
        setAttachments((prev) => [...prev, attachment].slice(0, 6));
        if (prompt) {
          setInput(prompt);
        }
        toast.success('Exercice scanné ajouté au chat', {
          description: `${subject} · Prêt à envoyer à Nova AI.`,
        });
        return;
      }

      handleStopStreaming();
      setActiveArtifactId(null);
      setAttachments([]);
      setInput('');
      setStudyTool(null);

      const fresh = createEmptyChat(activeChat?.modelMode ?? 'hydrogen', subject);
      setChats((prev) => [fresh, ...prev]);
      setActiveChatId(fresh.id);
      void sendUserMessage(prompt, mode, fresh, [attachment]);
    },
    [
      activeChat,
      addXpEvent,
      handleStopStreaming,
      handleSubjectChange,
      sendUserMessage,
    ]
  );

  // Courses handlers
  const handleCreateChapter = useCallback(
    (subject: string, title: string, sequence: string) => {
      const now = Date.now();
      const chapter: CourseChapter = {
        id: `chap_${now}_${Math.random().toString(36).slice(2, 6)}`,
        subject,
        title,
        sequence,
        files: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      setChapters((prev) => [chapter, ...prev]);
    },
    []
  );

  const handleRenameChapter = useCallback(
    (chapterId: string, newTitle: string) => {
      setChapters((prev) =>
        prev.map((c) =>
          c.id === chapterId
            ? { ...c, title: newTitle, updatedAt: Date.now() }
            : c
        )
      );
    },
    []
  );

  const handleTrashChapter = useCallback((chapterId: string) => {
    setChapters((prev) =>
      prev.map((c) =>
        c.id === chapterId ? { ...c, deletedAt: Date.now() } : c
      )
    );
  }, []);

  const handleRestoreChapter = useCallback((chapterId: string) => {
    setChapters((prev) =>
      prev.map((c) =>
        c.id === chapterId ? { ...c, deletedAt: null, updatedAt: Date.now() } : c
      )
    );
  }, []);

  const handlePurgeChapter = useCallback((chapterId: string) => {
    setChapters((prev) => prev.filter((c) => c.id !== chapterId));
  }, []);

  const handleAddFilesToChapter = useCallback(
    (chapterId: string, files: CourseFile[]) => {
      setChapters((prev) =>
        prev.map((c) =>
          c.id === chapterId
            ? { ...c, files: [...files, ...c.files], updatedAt: Date.now() }
            : c
        )
      );
    },
    []
  );

  const handleDeleteFileFromChapter = useCallback(
    (chapterId: string, fileId: string) => {
      setChapters((prev) =>
        prev.map((c) =>
          c.id === chapterId
            ? {
                ...c,
                files: c.files.filter((f) => f.id !== fileId),
                updatedAt: Date.now(),
              }
            : c
        )
      );
    },
    []
  );

  const handleSaveArtifactToChapter = useCallback(
    (artifact: ArtifactItem, chapterId: string) => {
      const ext =
        artifact.kind === 'sheet'
          ? 'csv'
          : artifact.kind === 'code'
            ? artifact.language === 'python'
              ? 'py'
              : artifact.language === 'typescript'
                ? 'ts'
                : artifact.language === 'javascript'
                  ? 'js'
                  : 'txt'
            : 'md';
      const mimeType =
        artifact.kind === 'sheet'
          ? 'text/csv'
          : artifact.kind === 'code'
            ? 'text/plain'
            : 'text/markdown';
      const safeName =
        artifact.title
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/gi, '_')
          .replace(/^_+|_+$/g, '') || 'fiche_nova';
      const bytes = new TextEncoder().encode(artifact.content);
      let binary = '';
      bytes.forEach((b) => {
        binary += String.fromCharCode(b);
      });
      const base64 = btoa(binary);
      const courseFile: CourseFile = {
        id: `cfile_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${safeName}.${ext}`,
        mimeType,
        size: bytes.byteLength,
        dataUrl: `data:${mimeType};base64,${base64}`,
        textContent: artifact.content,
        source: 'nova',
        createdAt: Date.now(),
      };
      handleAddFilesToChapter(chapterId, [courseFile]);
    },
    [handleAddFilesToChapter]
  );

  const handleSaveRevisionSheetToChapter = useCallback(
    (chapterId: string, title: string, content: string) => {
      const safeName =
        title
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/gi, '_')
          .replace(/^_+|_+$/g, '') || 'fiche_revision';
      const bytes = new TextEncoder().encode(content);
      let binary = '';
      bytes.forEach((b) => {
        binary += String.fromCharCode(b);
      });
      const base64 = btoa(binary);
      const courseFile: CourseFile = {
        id: `cfile_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${safeName}.md`,
        mimeType: 'text/markdown',
        size: bytes.byteLength,
        dataUrl: `data:text/markdown;base64,${base64}`,
        textContent: content,
        source: 'nova',
        createdAt: Date.now(),
      };
      handleAddFilesToChapter(chapterId, [courseFile]);
      const chapter = chapters.find((c) => c.id === chapterId);
      addXpEvent(
        'fiche',
        15,
        `Fiche enregistrée : ${title}`,
        chapter?.subject
      );
    },
    [addXpEvent, chapters, handleAddFilesToChapter]
  );

  const handleGenerateFlashcardsFromSheet = useCallback(
    async (subject: string, title: string, content: string) => {
      const now = Date.now();
      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          subject,
          level: profile.level,
          sourceText: content,
          count: 8,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        cards?: FlashcardItem[];
        error?: string;
      };
      const generatedCards = data.cards;
      if (!res.ok || data.error || !generatedCards || generatedCards.length === 0) {
        throw new Error(data.error || 'Création des flashcards impossible');
      }
      setDecks((prev) => [
        {
          id: `deck_${now}_${Math.random().toString(36).slice(2, 6)}`,
          title: data.title || title,
          subject,
          description:
            data.description || 'Flashcards créées depuis une fiche de révision.',
          source: 'nova_artifact',
          cards: generatedCards,
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
      addXpEvent('fiche', 12, `Flashcards créées : ${title}`, subject);
    },
    [addXpEvent, profile.level]
  );

  // Tasks & Focus handlers
  const handleCreateTask = useCallback(
    (
      taskData: Omit<
        StudyTask,
        'id' | 'focusMinutesLogged' | 'createdAt' | 'updatedAt'
      >
    ) => {
      const now = Date.now();
      const newTask: StudyTask = {
        ...taskData,
        id: `task_${now}_${Math.random().toString(36).slice(2, 6)}`,
        focusMinutesLogged: 0,
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [newTask, ...prev]);
    },
    []
  );

  const handleUpdateTaskStatus = useCallback(
    (taskId: string, status: TaskStatus) => {
      const target = tasks.find((t) => t.id === taskId);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, status, updatedAt: Date.now() } : t
        )
      );
      if (status === 'completed' && target && target.status !== 'completed') {
        addXpEvent('task', 25, `Devoir terminé : ${target.title}`, target.subject);
      }
      if (status === 'completed') {
        setTimer((prev) =>
          prev.linkedTaskId === taskId && !prev.isRunning
            ? { ...prev, linkedTaskId: null }
            : prev
        );
      }
    },
    [addXpEvent, tasks]
  );

  const handleToggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((s) =>
                  s.id === subtaskId ? { ...s, done: !s.done } : s
                ),
                updatedAt: Date.now(),
              }
            : t
        )
      );
    },
    []
  );

  const handleAddSubtask = useCallback((taskId: string, title: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                {
                  id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                  title,
                  done: false,
                },
              ],
              updatedAt: Date.now(),
            }
          : t
      )
    );
  }, []);

  const handleDeleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setTimer((prev) =>
      prev.linkedTaskId === taskId ? { ...prev, linkedTaskId: null } : prev
    );
  }, []);

  const handleToggleArchiveTask = useCallback((taskId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              archivedAt: t.archivedAt ? null : Date.now(),
              updatedAt: Date.now(),
            }
          : t
      )
    );
    setTimer((prev) =>
      prev.linkedTaskId === taskId && !prev.isRunning
        ? { ...prev, linkedTaskId: null }
        : prev
    );
  }, []);

  const handleUpdateTaskFocusTarget = useCallback(
    (taskId: string, minutes: number | null) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                targetFocusMinutes: minutes,
                focusTargetAwarded:
                  minutes && t.focusMinutesLogged >= minutes
                    ? t.focusTargetAwarded
                    : false,
                updatedAt: Date.now(),
              }
            : t
        )
      );
    },
    []
  );

  const handleAssignTaskToFocus = useCallback((task: StudyTask) => {
    setTimer((prev) => {
      const targetWork =
        task.targetFocusMinutes && task.targetFocusMinutes > 0
          ? task.targetFocusMinutes
          : prev.workMinutes;
      return {
        ...prev,
        phase: 'work',
        isRunning: true,
        workMinutes: targetWork,
        secondsLeft: targetWork * 60,
        linkedTaskId: task.id,
        activeSubject: task.subject,
      };
    });
  }, []);

  const handleStartFocusOnSubject = useCallback(
    (subject: string, task?: StudyTask | null) => {
      setTimer((prev) => ({
        ...prev,
        phase: 'work',
        isRunning: true,
        secondsLeft: prev.workMinutes * 60,
        linkedTaskId: task ? task.id : null,
        activeSubject: task ? task.subject : subject,
      }));
      toast.success('Minuteur Focus lancé', {
        description: task ? `${task.title} · ${task.subject}` : `Session libre · ${subject}`,
      });
    },
    []
  );

  // Emploi du temps / Calendrier handlers
  const handleCreateScheduleEvent = useCallback(
    (eventData: Omit<ScheduleEvent, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now();
      const created: ScheduleEvent = {
        ...eventData,
        id: `evt_${now}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      setScheduleEvents((prev) => [created, ...prev]);
      addXpEvent('task', 5, `Créneau planifié : ${created.title}`, created.subject);
    },
    [addXpEvent]
  );

  const handleDeleteScheduleEvent = useCallback((eventId: string) => {
    setScheduleEvents((prev) => prev.filter((e) => e.id !== eventId));
  }, []);

  const handleScheduleTaskInCalendar = useCallback(
    (task: StudyTask) => {
      const now = Date.now();
      const d = task.dueDate ? new Date(`${task.dueDate.slice(0, 10)}T12:00:00`) : new Date();
      const dateStr = Number.isNaN(d.getTime())
        ? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const newEvt: ScheduleEvent = {
        id: `evt_${now}_${Math.random().toString(36).slice(2, 6)}`,
        title: `Révision : ${task.title}`,
        date: dateStr,
        startTime: '17:00',
        endTime: '18:00',
        kind: 'devoir',
        subject: task.subject,
        chapterId: task.chapterId ?? null,
        taskId: task.id,
        notes: task.notes || 'Créneau planifié depuis le tableau Kanban',
        createdAt: now,
        updatedAt: now,
      };
      setScheduleEvents((prev) => [newEvt, ...prev]);
      setActiveSection('calendar');
      toast.success('Créneau ajouté à l’emploi du temps', {
        description: `${newEvt.title} · ${dateStr} à 17:00`,
      });
    },
    []
  );

  const handleToggleTimerRun = useCallback(() => {
    setTimer((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  }, []);

  const handleResetTimer = useCallback(() => {
    setTimer((prev) => ({
      ...prev,
      isRunning: false,
      secondsLeft:
        (prev.phase === 'work' ? prev.workMinutes : prev.breakMinutes) * 60,
    }));
  }, []);

  const handleTakeBreakNow = useCallback(() => {
    const elapsedSeconds = timer.workMinutes * 60 - timer.secondsLeft;
    if (timer.phase === 'work' && elapsedSeconds >= 60) {
      recordFocusMinutes(
        Math.floor(elapsedSeconds / 60),
        timer.linkedTaskId,
        timer.activeSubject
      );
    }
    setTimer((prev) => ({
      ...prev,
      phase: 'break',
      isRunning: true,
      secondsLeft: prev.breakMinutes * 60,
    }));
  }, [
    recordFocusMinutes,
    timer.activeSubject,
    timer.linkedTaskId,
    timer.phase,
    timer.secondsLeft,
    timer.workMinutes,
  ]);

  const handleCompleteWorkNow = useCallback(() => {
    if (timer.phase !== 'work') return;
    const elapsedSeconds = timer.workMinutes * 60 - timer.secondsLeft;
    // Strict PRD compliance: only log focus time if Focus Mode actually ran
    if (timer.isRunning || elapsedSeconds > 0) {
      const minsToLog = Math.max(1, Math.round(elapsedSeconds / 60));
      recordFocusMinutes(minsToLog, timer.linkedTaskId, timer.activeSubject);
      playFocusSound(timer.soundId);
    }
    setTimer((prev) => ({
      ...prev,
      phase: 'break',
      isRunning: false,
      secondsLeft: prev.breakMinutes * 60,
    }));
  }, [
    recordFocusMinutes,
    timer.activeSubject,
    timer.isRunning,
    timer.linkedTaskId,
    timer.phase,
    timer.secondsLeft,
    timer.soundId,
    timer.workMinutes,
  ]);

  const handleChangeWorkMinutes = useCallback((minutes: number) => {
    setTimer((prev) => ({
      ...prev,
      workMinutes: minutes,
      secondsLeft:
        prev.phase === 'work' && !prev.isRunning
          ? minutes * 60
          : prev.phase === 'work'
            ? minutes * 60
            : prev.secondsLeft,
      isRunning: prev.phase === 'work' ? false : prev.isRunning,
    }));
  }, []);

  const handleChangeBreakMinutes = useCallback((minutes: 5 | 15 | 20) => {
    setTimer((prev) => ({
      ...prev,
      breakMinutes: minutes,
      secondsLeft: prev.phase === 'break' ? minutes * 60 : prev.secondsLeft,
      isRunning: prev.phase === 'break' ? false : prev.isRunning,
    }));
  }, []);

  const handleChangeSound = useCallback((soundId: FocusSoundId) => {
    setTimer((prev) => ({ ...prev, soundId }));
  }, []);

  const handleChangeTimerSubject = useCallback((subject: string) => {
    setTimer((prev) => ({ ...prev, activeSubject: subject }));
  }, []);

  // Flashcards & Study Docs handlers (Step 3)
  const handleCreateDeck = useCallback((deck: FlashcardDeck) => {
    setDecks((prev) => [deck, ...prev]);
  }, []);

  const handleUpdateDeck = useCallback((updatedDeck: FlashcardDeck) => {
    setDecks((prev) =>
      prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d))
    );
  }, []);

  const handleDeleteDeck = useCallback((deckId: string) => {
    setDecks((prev) => prev.filter((d) => d.id !== deckId));
  }, []);

  const handleCardReviewed = useCallback(
    (deckId: string, cardId: string, rating: ReviewRating) => {
      const deck = decks.find((d) => d.id === deckId);
      const subject = deck?.subject ?? 'Général';
      const entry: ReviewLogEntry = {
        id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        deckId,
        cardId,
        subject,
        rating,
        reviewedAt: Date.now(),
      };
      setReviewLogs((prev) => [entry, ...prev].slice(0, 3000));
      addXpEvent(
        'flashcard',
        rating === 'easy' || rating === 'good' ? 6 : 2,
        'Carte révisée',
        subject
      );
    },
    [addXpEvent, decks]
  );

  const handleCloneCommunityDeck = useCallback(
    (communityDeck: FlashcardDeck): FlashcardDeck => {
      const now = Date.now();
      const cloned: FlashcardDeck = {
        ...communityDeck,
        id: `deck_${now}_${Math.random().toString(36).slice(2, 6)}`,
        title: `${communityDeck.title} (Copie)`,
        source: 'manual',
        cards: communityDeck.cards.map((c, idx) => ({
          ...c,
          id: `card_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          intervalDays: 0,
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          lastRating: undefined,
        })),
        createdAt: now,
        updatedAt: now,
      };
      setDecks((prev) => [cloned, ...prev]);
      return cloned;
    },
    []
  );

  const handleToggleSaveDoc = useCallback((docId: string) => {
    setSavedDocIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [docId, ...prev]
    );
  }, []);

  const handleAddStudyDocToChapter = useCallback(
    (doc: StudyDocItem, chapterId: string) => {
      const content = `# ${doc.title}\n\n*${doc.subject} · ${doc.level} · ${doc.institution} (${doc.year}) · Difficulté : ${doc.difficulty}*\n\n---\n\n${doc.examSubjectContent}\n\n---\n\n${doc.solvedExercisesContent}\n\n---\n\n### Pièges d'examinateurs à éviter\n${doc.examinerTraps.map((t) => `- ${t}`).join('\n')}\n`;
      const bytes = new TextEncoder().encode(content);
      let binary = '';
      bytes.forEach((b) => {
        binary += String.fromCharCode(b);
      });
      const base64 = btoa(binary);
      const safeName = doc.title
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '_')
        .replace(/^_+|_+$/g, '');
      const file: CourseFile = {
        id: `cfile_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `annale_${safeName || doc.id}.md`,
        mimeType: 'text/markdown',
        size: bytes.byteLength,
        dataUrl: `data:text/markdown;base64,${base64}`,
        textContent: content,
        source: 'nova',
        createdAt: Date.now(),
      };
      handleAddFilesToChapter(chapterId, [file]);
    },
    [handleAddFilesToChapter]
  );

  const handleLaunchFocusForStudyDoc = useCallback((doc: StudyDocItem) => {
    setTimer((prev) => ({
      ...prev,
      phase: 'work',
      isRunning: true,
      secondsLeft: prev.workMinutes * 60,
      linkedTaskId: null,
      activeSubject: doc.subject,
    }));
    setActiveSection('tasks');
  }, []);

  const handleSaveArtifactToDecks = useCallback(
    async (artifact: ArtifactItem) => {
      const subject = activeChat?.subject ?? profile.subjects[0] ?? 'Général';
      const now = Date.now();

      if (artifact.kind === 'sheet') {
        const rows = parseCsv(artifact.content);
        const bodyRows = rows.length > 1 ? rows.slice(1) : rows;
        const cards: FlashcardItem[] = bodyRows
          .filter((r) => r[0] && r[1])
          .map((r, idx) => ({
            id: `card_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            type: 'qa',
            prompt: r[0],
            answer: r[1],
            trapHint: r[2] || undefined,
            intervalDays: 0,
            easeFactor: 2.5,
            repetitions: 0,
            nextReviewAt: now,
          }));
        if (cards.length > 0) {
          setDecks((prev) => [
            {
              id: `deck_${now}_${Math.random().toString(36).slice(2, 6)}`,
              title: artifact.title,
              subject,
              description: 'Deck importé depuis un artefact Nova AI.',
              source: 'nova_artifact',
              cards,
              createdAt: now,
              updatedAt: now,
            },
            ...prev,
          ]);
          return;
        }
      }

      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: artifact.title,
          subject,
          level: profile.level,
          sourceText: artifact.content,
          count: 6,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        cards?: FlashcardItem[];
        error?: string;
      };
      const generatedCards = data.cards;
      if (!res.ok || data.error || !generatedCards || generatedCards.length === 0) {
        throw new Error(data.error || 'Conversion en deck impossible');
      }
      setDecks((prev) => [
        {
          id: `deck_${now}_${Math.random().toString(36).slice(2, 6)}`,
          title: data.title || artifact.title,
          subject,
          description:
            data.description || 'Deck généré depuis un artefact Nova AI.',
          source: 'nova_artifact',
          cards: generatedCards,
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
    },
    [activeChat?.subject, profile.level, profile.subjects]
  );

  const handleEditMessage = useCallback(
    async (messageId: string, newText: string) => {
      if (!activeChat || isStreaming) return;
      const idx = activeChat.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const truncated = activeChat.messages.slice(0, idx + 1).map((m, i) =>
        i === idx ? { ...m, content: newText } : m
      );

      await runAssistantCompletion(
        activeChat.id,
        truncated,
        activeChat.modelMode,
        activeChat.subject,
        studyTool,
        activeArtifact
      );
    },
    [activeArtifact, activeChat, isStreaming, runAssistantCompletion, studyTool]
  );

  const handleRegenerate = useCallback(
    async (assistantMessageId: string) => {
      if (!activeChat || isStreaming) return;
      const idx = activeChat.messages.findIndex(
        (m) => m.id === assistantMessageId
      );
      if (idx <= 0) return;

      const historyUpToUser = activeChat.messages.slice(0, idx);
      await runAssistantCompletion(
        activeChat.id,
        historyUpToUser,
        activeChat.modelMode,
        activeChat.subject,
        studyTool,
        activeArtifact
      );
    },
    [activeArtifact, activeChat, isStreaming, runAssistantCompletion, studyTool]
  );

  const handleVote = useCallback(
    (messageId: string, vote: MessageVote) => {
      if (!activeChat) return;
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId ? { ...m, vote } : m
                ),
              }
            : c
        )
      );
    },
    [activeChat]
  );

  const handleToggleArchiveMessage = useCallback(
    (messageId: string) => {
      if (!activeChat) return;
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId ? { ...m, archived: !m.archived } : m
                ),
                updatedAt: Date.now(),
              }
            : c
        )
      );
    },
    [activeChat]
  );

  const handleUpdateArtifactContent = useCallback(
    (artifactId: string, newContent: string) => {
      if (!activeChat) return;
      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== activeChat.id) return c;
          const art = c.artifacts[artifactId];
          if (!art) return c;
          const versions = [...art.versions];
          if (versions.length > 0) {
            versions[versions.length - 1] = {
              ...versions[versions.length - 1],
              content: newContent,
            };
          }
          return {
            ...c,
            artifacts: {
              ...c.artifacts,
              [artifactId]: {
                ...art,
                content: newContent,
                versions,
                updatedAt: Date.now(),
              },
            },
          };
        })
      );
    },
    [activeChat]
  );

  const handleSlashAction = useCallback(
    (action: SlashCommand['action']) => {
      if (!activeChat) return;
      if (action === 'new') {
        handleNewChat();
      } else if (action === 'clear') {
        handleStopStreaming();
        setActiveArtifactId(null);
        setChats((prev) =>
          prev.map((c) =>
            c.id === activeChat.id
              ? { ...c, messages: [], artifacts: {}, updatedAt: Date.now() }
              : c
          )
        );
      } else if (action === 'rename') {
        setRenameDraft(activeChat.title);
        setRenameModalOpen(true);
      } else if (action === 'theme') {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
      } else if (action === 'archive') {
        handleArchiveChat(activeChat.id);
      } else if (action === 'delete') {
        handleDeleteChat(activeChat.id);
      }
    },
    [
      activeChat,
      handleArchiveChat,
      handleDeleteChat,
      handleNewChat,
      handleStopStreaming,
    ]
  );

  const isArtifactOpen = activeSection === 'nova' && Boolean(activeArtifact);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--sidebar)]">
      {/* Global XELUP Navigation Rail + Mobile Bottom Bar */}
      <AppRail
        activeSection={activeSection}
        onSelectSection={(sec) => setActiveSection(sec)}
        isCollapsed={railCollapsed}
        onToggleCollapse={() => setRailCollapsed((prev) => !prev)}
        isMobileOpen={mobileRailOpen}
        onCloseMobile={() => setMobileRailOpen(false)}
        profile={profile}
        activeTimerText={
          timer.isRunning ? formatTimerClock(timer.secondsLeft) : null
        }
        totalXp={totalXp}
        streakDays={streakInfo.currentStreak}
        appVersion={XELUP_APP_VERSION}
      />

      {/* Main Workspace */}
      <main
        className={cn(
          'flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--background)] pb-14 md:pb-0 transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
          isArtifactOpen && 'md:w-[44%] md:flex-none'
        )}
      >
        {activeSection === 'dashboard' ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Dashboard
              </span>
            </header>
            <div className="flex-1 overflow-y-auto px-4 py-5 pb-20 md:px-8">
              <DashboardView
                profile={profile}
                settings={settings}
                chapters={chapters}
                tasks={tasks}
                decks={decks}
                focusSessions={focusSessions}
                scheduleEvents={scheduleEvents}
                reviewLogs={reviewLogs}
                xpEvents={xpEvents}
                streakGoalDays={streakGoalDays}
                timer={timer}
                hasUpdateAvailable={hasUpdateAvailable}
                onNavigateSection={(sec) => setActiveSection(sec)}
                onUpdateSettings={setSettings}
                onToggleTimerRun={handleToggleTimerRun}
                onResetTimer={handleResetTimer}
                onCompleteWorkNow={handleCompleteWorkNow}
                onChangeWorkMinutes={handleChangeWorkMinutes}
                onChangeTimerSubject={handleChangeTimerSubject}
                onAssignTaskToFocus={handleAssignTaskToFocus}
                onAskNova={(subject, prompt, tool) =>
                  handleLaunchFromModule(subject, prompt, tool ?? undefined)
                }
                onOpenCameraScanner={() => setScannerOpen(true)}
                onOpenRevisionSheetModal={() => setRevisionSheetOpen(true)}
                onOpenExamModeInNova={() => {
                  setStudyTool('exam');
                  setActiveSection('nova');
                }}
                onOpenStepSolverInNova={() => {
                  setStudyTool('solve_steps');
                  setActiveSection('nova');
                }}
              />
            </div>
          </>
        ) : activeSection === 'nova' ? (
          <>
            {/* Top Bar */}
            <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] px-3 md:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileRailOpen(true)}
                  className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] md:hidden"
                  aria-label="Menu XELUP"
                >
                  <PanelLeftIcon className="size-4" />
                </button>

                <span className="text-[15px] font-semibold tracking-tight text-[var(--foreground)] whitespace-nowrap shrink-0">
                  Nova AI
                </span>

                {/* Subject Context Selector */}
                <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1">
                  <SubjectIcon
                    subject={activeChat?.subject ?? 'Général'}
                    subjectColors={settings.subjectColors}
                    className="size-3.5 shrink-0"
                    colored
                  />
                  <select
                    value={activeChat?.subject ?? 'Général'}
                    onChange={(e) => handleSubjectChange(e.target.value)}
                    aria-label="Matière active"
                    className="max-w-[140px] sm:max-w-[190px] bg-transparent text-[12.5px] font-medium text-[var(--foreground)] focus:outline-none"
                  >
                    {subjectOptions.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {latestChatArtifact && !isArtifactOpen && (
                  <button
                    type="button"
                    onClick={() => setActiveArtifactId(latestChatArtifact.id)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] whitespace-nowrap shrink-0"
                  >
                    <FileTextIcon className="size-3.5" />
                    <span className="hidden sm:inline max-w-[140px] truncate">
                      {latestChatArtifact.title}
                    </span>
                  </button>
                )}

                {/* Highlighted Archive Zone Button */}
                <button
                  type="button"
                  onClick={() => setArchiveZoneOpen(true)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0',
                    (activeChat?.messages.some((m) => m.archived) || Boolean(activeChat?.archivedAt))
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 hover:bg-amber-500/20 dark:text-amber-200'
                      : 'border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--accent)]'
                  )}
                  title="Zone des Archives (messages et discussions)"
                >
                  <ArchiveIcon className="size-3.5 text-amber-600 dark:text-amber-400" />
                  <span className="hidden sm:inline">Zone d&apos;Archives</span>
                  {(activeChat?.messages.filter((m) => m.archived).length ?? 0) > 0 && (
                    <span className="rounded-full bg-amber-500/25 px-1.5 py-0.2 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                      {activeChat?.messages.filter((m) => m.archived).length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] whitespace-nowrap shrink-0"
                  title="Historique des discussions"
                >
                  <HistoryIcon className="size-3.5" />
                  <span className="hidden sm:inline">
                    Historique ({activeChatsCount})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNewChat()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 text-[12px] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                  title="Nouvelle discussion"
                >
                  <PenSquareIcon className="size-3.5" />
                  <span className="hidden sm:inline">Nouveau</span>
                </button>
              </div>
            </header>

            {/* Archived discussion in-room banner */}
            {activeChat?.archivedAt && (
              <div className="flex items-center justify-between gap-3 border-b border-amber-500/25 bg-amber-500/[0.08] px-4 py-2 text-[12.5px] text-amber-950 dark:text-amber-200">
                <div className="flex items-center gap-2 min-w-0">
                  <ArchiveIcon className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="truncate">
                    <strong>Discussion archivée</strong> — Ce fil reste consultable et utilisable ici sans interruption.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnarchiveChat(activeChat.id)}
                  className="inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-[var(--card)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                >
                  <ArchiveRestoreIcon className="size-3 text-amber-600 dark:text-amber-400" />
                  <span>Désarchiver</span>
                </button>
              </div>
            )}

            {/* Scrollable Message Thread */}
            <MessageList
              messages={activeChat?.messages ?? []}
              isStreaming={isStreaming}
              activeArtifactId={activeArtifactId}
              subject={activeChat?.subject ?? 'Général'}
              profile={profile}
              accentColor={settings.accentColor}
              subjectColors={settings.subjectColors}
              stepColors={settings.stepColors}
              isDictating={isNovaDictating}
              modelAnnouncement={pipModelAnnouncement}
              pendingFlightFromRect={pendingFlightFromRect}
              onClearPendingFlight={() => setPendingFlightFromRect(null)}
              onSelectStudyToolOnly={setStudyTool}
              onSelectSuggestion={(prompt, tool, originEl) =>
                sendUserMessage(prompt, tool ?? null, undefined, undefined, originEl)
              }
              onEditMessage={handleEditMessage}
              onRegenerate={handleRegenerate}
              onVote={handleVote}
              onOpenArtifact={(id) => setActiveArtifactId(id)}
              onOpenProfileSetup={() => setActiveSection('profile')}
              onOpenTasksSection={() => setActiveSection('tasks')}
              onToggleArchiveMessage={handleToggleArchiveMessage}
              onOpenArchiveZone={() => setArchiveZoneOpen(true)}
              onOpenCameraScanner={() => setScannerOpen(true)}
              onOpenRevisionSheetModal={() => {
                setSheetPrefill(null);
                setRevisionSheetOpen(true);
              }}
              onCreateExpressSheet={(sourceText) => {
                const firstLine = sourceText
                  .split('\n')
                  .map((l) => l.replace(/^[#*\-\s`]+/, '').trim())
                  .find((l) => l.length > 4);
                const derivedTitle = firstLine
                  ? firstLine.slice(0, 56)
                  : `Fiche express · ${activeChat?.subject ?? 'Révision'}`;
                const resolvedSubject =
                  activeChat?.subject && activeChat.subject !== 'Général'
                    ? activeChat.subject
                    : profile.subjects[0] || 'Mathématiques';
                setSheetPrefill({
                  subject: resolvedSubject,
                  title: derivedTitle,
                  sourceText,
                  detailLevel: 'express',
                });
                setRevisionSheetOpen(true);
              }}
            />

            {/* Composer — right padding clears DesktopCoachBubble so Send is never covered */}
            <div
              className={cn(
                'shrink-0 px-3 pt-2 pb-3 md:px-6 md:pb-5',
                !isArtifactOpen && 'lg:pr-36'
              )}
            >
              <MultimodalComposer
                input={input}
                setInput={setInput}
                attachments={attachments}
                setAttachments={setAttachments}
                modelMode={activeChat?.modelMode ?? 'hydrogen'}
                onModelChange={handleModelChange}
                studyTool={studyTool}
                onStudyToolChange={setStudyTool}
                contextScope={contextScope}
                onToggleContextScope={handleToggleContextScope}
                scopeOverview={scopeOverview}
                pinnedResources={pinnedResources}
                onTogglePinnedResource={handleTogglePinnedResource}
                onClearPinnedResources={() => setPinnedResources([])}
                isStreaming={isStreaming}
                accentColor={settings.accentColor}
                sendShortcut={settings.sendShortcut}
                dictateShortcut={settings.dictateShortcut}
                onDictatingChange={setIsNovaDictating}
                onModelAnnounce={triggerModelAnnouncement}
                onOpenCameraScanner={() => setScannerOpen(true)}
                onOpenRevisionSheetModal={() => {
                  setSheetPrefill(null);
                  setRevisionSheetOpen(true);
                }}
                onSubmit={(overrideText, overrideTool, originEl) =>
                  sendUserMessage(overrideText, overrideTool, undefined, undefined, originEl)
                }
                onStop={handleStopStreaming}
                onSlashAction={handleSlashAction}
              />
            </div>
          </>
        ) : activeSection === 'calendar' ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Emploi du temps
              </span>
            </header>
            <div className="flex-1 overflow-y-auto px-4 py-5 pb-20 md:px-8">
              <CalendarView
                profile={profile}
                weekStart={settings.weekStart}
                scheduleEvents={scheduleEvents}
                tasks={tasks}
                chapters={chapters}
                focusSessions={focusSessions}
                subjectColors={settings.subjectColors}
                onCreateEvent={handleCreateScheduleEvent}
                onDeleteEvent={handleDeleteScheduleEvent}
                onStartFocusOnSubject={handleStartFocusOnSubject}
                onAskNova={(subject, prompt, tool) =>
                  handleLaunchFromModule(subject, prompt, tool ?? undefined)
                }
                onNavigateSection={(sec) => setActiveSection(sec)}
              />
            </div>
          </>
        ) : activeSection === 'profile' ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Paramètres &amp; Profil
              </span>
            </header>
            <ProfileView
              profile={profile}
              theme={theme}
              settings={settings}
              chapters={chapters}
              tasks={tasks}
              decks={decks}
              focusSessions={focusSessions}
              appVersion={XELUP_APP_VERSION}
              hasUpdateAvailable={hasUpdateAvailable}
              checkingUpdates={checkingUpdates}
              onCheckForUpdates={() => void checkForUpdates(true)}
              onSaveProfile={(updated) => setProfile(updated)}
              onChangeTheme={setTheme}
              onUpdateSettings={setSettings}
              onReturnToNova={() => setActiveSection('nova')}
              onAnalyzeProfileWithNova={() =>
                handleLaunchFromModule(
                  'Général',
                  `Compare mon profil étudiant (${profile.level}, ${profile.schoolType}, ${profile.country}, filière ${profile.track}, spécialités ${profile.specializations.join(', ') || 'aucune'}, objectif « ${profile.mainGoal} », ${profile.weeklyGoalHours}h/semaine) avec mes données actuelles dans XELUP. Indique les écarts entre mes matières suivies et mon travail réel, ainsi que les priorités de la semaine.`,
                  'explain'
                )
              }
            />
          </>
        ) : activeSection === 'courses' ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Matières &amp; Cours
              </span>
            </header>
            <CoursesView
              profile={profile}
              chapters={chapters}
              subjectColors={settings.subjectColors}
              stepColors={settings.stepColors}
              onUpdateSubjectColor={handleUpdateSubjectColor}
              onCreateChapter={handleCreateChapter}
              onRenameChapter={handleRenameChapter}
              onTrashChapter={handleTrashChapter}
              onRestoreChapter={handleRestoreChapter}
              onPurgeChapter={handlePurgeChapter}
              onAddFilesToChapter={handleAddFilesToChapter}
              onDeleteFileFromChapter={handleDeleteFileFromChapter}
              onSendFileToNova={handleSendCourseFileToNova}
            />
          </>
        ) : activeSection === 'tasks' ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Tâches Kanban &amp; Focus
              </span>
            </header>
            <TasksFocusView
              profile={profile}
              tasks={tasks}
              chapters={chapters}
              focusSessions={focusSessions}
              timer={timer}
              subjectColors={settings.subjectColors}
              onCreateTask={handleCreateTask}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onUpdateTaskFocusTarget={handleUpdateTaskFocusTarget}
              onToggleSubtask={handleToggleSubtask}
              onAddSubtask={handleAddSubtask}
              onDeleteTask={handleDeleteTask}
              onToggleArchiveTask={handleToggleArchiveTask}
              onAssignTaskToFocus={handleAssignTaskToFocus}
              onToggleTimerRun={handleToggleTimerRun}
              onResetTimer={handleResetTimer}
              onTakeBreakNow={handleTakeBreakNow}
              onCompleteWorkNow={handleCompleteWorkNow}
              onChangeWorkMinutes={handleChangeWorkMinutes}
              onChangeBreakMinutes={handleChangeBreakMinutes}
              onChangeSound={handleChangeSound}
              onChangeTimerSubject={handleChangeTimerSubject}
              onAskNovaForTask={(subject, prompt, tool) =>
                handleLaunchFromModule(subject, prompt, tool ?? undefined)
              }
              onScheduleTaskInCalendar={handleScheduleTaskInCalendar}
            />
          </>
        ) : activeSection === 'analytics' ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Analytique &amp; XP
              </span>
            </header>
            <AnalyticsView
              profile={profile}
              focusSessions={focusSessions}
              tasks={tasks}
              decks={decks}
              chapters={chapters}
              reviewLogs={reviewLogs}
              xpEvents={xpEvents}
              scheduleEvents={scheduleEvents}
              weekStart={settings.weekStart}
              accentColor={settings.accentColor}
              subjectColors={settings.subjectColors}
              streakGoalDays={streakGoalDays}
              onChangeStreakGoal={setStreakGoalDays}
              onNavigateSection={(sec) => setActiveSection(sec)}
              onAnalyzeAnalyticsWithNova={() =>
                handleLaunchFromModule(
                  'Général',
                  `Analyse mes statistiques XELUP (Score global, évolution Focus, répartition par matière, carte de chaleur horaire, rétention des flashcards et planning hebdomadaire) en les comparant à mon niveau (${profile.level}), mes spécialités (${profile.specializations.join(', ') || 'générales'}) et mon objectif de ${profile.weeklyGoalHours}h/semaine. Propose des ajustements concrets pour progresser.`,
                  'explain'
                )
              }
            />
          </>
        ) : (
          <>
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="flex size-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                aria-label="Menu XELUP"
              >
                <PanelLeftIcon className="size-4" />
              </button>
              <span className="text-[15px] font-semibold text-[var(--foreground)]">
                Annales &amp; Cartes
              </span>
            </header>
            <AnnalesCartesView
              profile={profile}
              chapters={chapters}
              decks={decks}
              communityDecks={COMMUNITY_STARTER_DECKS}
              savedDocIds={savedDocIds}
              subjectColors={settings.subjectColors}
              stepColors={settings.stepColors}
              onUpdateSubjectColor={handleUpdateSubjectColor}
              onToggleSaveDoc={handleToggleSaveDoc}
              onAddDocToChapter={handleAddStudyDocToChapter}
              onLaunchFocusForDoc={handleLaunchFocusForStudyDoc}
              onGenerateSimilarInNova={handleLaunchFromModule}
              onCreateDeck={handleCreateDeck}
              onUpdateDeck={handleUpdateDeck}
              onDeleteDeck={handleDeleteDeck}
              onCloneCommunityDeck={handleCloneCommunityDeck}
              onCardReviewed={handleCardReviewed}
            />
          </>
        )}
      </main>

      {/* Split Artifact Panel */}
      {activeSection === 'nova' && (
        <ArtifactPanel
          artifact={activeArtifact}
          chapters={chapters}
          stepColors={settings.stepColors}
          onClose={() => setActiveArtifactId(null)}
          onUpdateContent={handleUpdateArtifactContent}
          onSaveToChapter={handleSaveArtifactToChapter}
          onSaveToDecks={handleSaveArtifactToDecks}
        />
      )}

      {/* Desktop-only AI Coach Bubble */}
      <DesktopCoachBubble
        profile={profile}
        tasks={tasks}
        decks={decks}
        focusSessions={focusSessions}
        streakDays={streakInfo.currentStreak}
        totalXp={totalXp}
        accentColor={settings.accentColor}
        isNovaActive={activeSection === 'nova'}
        onQuickCreateTask={handleCreateTask}
        onAskCoachInNova={handleLaunchFromModule}
      />

      {/* Camera Exercise Scanner Modal */}
      <CameraScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        subjects={subjectOptions}
        defaultSubject={activeChat?.subject}
        onSubmitScan={handleSubmitCameraScan}
      />

      {/* Revision Sheet Generator Modal */}
      <RevisionSheetModal
        isOpen={revisionSheetOpen}
        onClose={() => {
          setRevisionSheetOpen(false);
          setSheetPrefill(null);
        }}
        profile={profile}
        chapters={chapters}
        stepColors={settings.stepColors}
        initialSubject={sheetPrefill?.subject}
        initialTitle={sheetPrefill?.title}
        initialSourceText={sheetPrefill?.sourceText}
        initialDetailLevel={sheetPrefill?.detailLevel}
        onSaveSheetToChapter={handleSaveRevisionSheetToChapter}
        onOpenInNova={(subject, title, content) =>
          handleLaunchFromModule(
            subject,
            `Voici ma fiche de révision « ${title} » :\n\n${content}\n\nInterroge-moi dessus en Mode Examen pour vérifier ma compréhension et ma mémorisation.`,
            'exam'
          )
        }
        onGenerateFlashcardsFromSheet={handleGenerateFlashcardsFromSheet}
        onSheetGenerated={(subject, title) =>
          addXpEvent('fiche', 18, `Fiche générée : ${title}`, subject)
        }
      />

      {/* Decoupled Conversation History Drawer */}
      <HistoryDrawer
        isOpen={historyOpen}
        chats={chats}
        activeChatId={activeChat?.id ?? ''}
        onClose={() => setHistoryOpen(false)}
        onNewChat={() => handleNewChat()}
        onSelectChat={handleSelectChat}
        onRenameChat={handleRenameChat}
        onArchiveChat={handleArchiveChat}
        onUnarchiveChat={handleUnarchiveChat}
        onDeleteChat={handleDeleteChat}
        onDeleteAllChats={handleDeleteAllChats}
      />

      {/* Dedicated Highlighted Archive Zone Drawer */}
      <ArchivedZoneDrawer
        isOpen={archiveZoneOpen}
        onClose={() => setArchiveZoneOpen(false)}
        activeChat={activeChat}
        allChats={chats}
        onToggleArchiveMessage={handleToggleArchiveMessage}
        onUnarchiveChat={handleUnarchiveChat}
        onSelectChat={handleSelectChat}
        onScrollToMessage={(messageId) => {
          const el = document.getElementById(`msg-${messageId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-2', 'ring-amber-500');
            setTimeout(() => el.classList.remove('ring-2', 'ring-amber-500'), 2500);
          }
        }}
      />

      {/* Squircle Toast Notifications */}
      <Toaster />

      {/* Rename Modal via /rename */}
      {renameModalOpen && activeChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--shadow-float)]">
            <h3 className="text-[15px] font-semibold text-[var(--foreground)]">
              Renommer la discussion
            </h3>
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && renameDraft.trim()) {
                  handleRenameChat(activeChat.id, renameDraft.trim());
                  setRenameModalOpen(false);
                }
                if (e.key === 'Escape') setRenameModalOpen(false);
              }}
              autoFocus
              className="mt-3 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[14px] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameModalOpen(false)}
                className="rounded-lg border border-[var(--border)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  if (renameDraft.trim()) {
                    handleRenameChat(activeChat.id, renameDraft.trim());
                  }
                  setRenameModalOpen(false);
                }}
                className="rounded-lg bg-[var(--primary)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
