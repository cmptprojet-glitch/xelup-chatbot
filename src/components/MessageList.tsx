import {
  AlertTriangleIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  BookOpenIcon,
  BrainIcon,
  CalendarCheckIcon,
  CameraIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  Code2Icon,
  CompassIcon,
  CopyIcon,
  ExternalLinkIcon,
  FilePlus2Icon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileWarningIcon,
  GraduationCapIcon,
  LightbulbIcon,
  ListChecksIcon,
  LockIcon,
  PenLineIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  SparklesIcon,
  SquareIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  UserCheckIcon,
  WifiOffIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn, formatFileSize } from '../lib/utils';
import { parseAiInterruption, type AiInterruptionType } from '../lib/aiErrors';
import type {
  ArtifactKind,
  ChatMessage,
  MessageVote,
  StudentProfile,
  StudyToolId,
} from '../types/chat';
import { PipMascot, type PipMood } from './PipMascot';
import { PipFlightOverlay, usePipFlight } from './PipFlightOverlay';
import { StreamingResponse } from './StreamingResponse';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

function ArtifactKindIcon({ kind }: { kind?: ArtifactKind }) {
  if (kind === 'code') return <Code2Icon className="size-4" />;
  if (kind === 'sheet') return <FileSpreadsheetIcon className="size-4" />;
  return <FileTextIcon className="size-4" />;
}

function ArtifactKindLabel({ kind }: { kind?: ArtifactKind }) {
  if (kind === 'code') return 'Code';
  if (kind === 'sheet') return 'Tableau';
  return 'Document';
}

function InterruptionIcon({ type }: { type: AiInterruptionType }) {
  switch (type) {
    case 'network':
      return <WifiOffIcon className="size-3.5" />;
    case 'timeout':
      return <ClockIcon className="size-3.5" />;
    case 'safety':
      return <ShieldAlertIcon className="size-3.5" />;
    case 'payload':
      return <FileWarningIcon className="size-3.5" />;
    case 'auth':
      return <LockIcon className="size-3.5" />;
    default:
      return <AlertTriangleIcon className="size-3.5" />;
  }
}

function InterruptedResponseBanner({
  reason,
  onRetry,
  canRetry = true,
}: {
  reason?: string;
  onRetry?: () => void;
  canRetry?: boolean;
}) {
  const details = parseAiInterruption(reason);
  const isSecurity = details.type === 'safety' || details.type === 'auth';

  return (
    <div
      className={cn(
        'mt-2 flex w-full flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-[13px] transition-all',
        isSecurity
          ? 'border-rose-500/25 bg-rose-500/[0.07] text-[var(--foreground)] dark:border-rose-400/25 dark:bg-rose-400/[0.08]'
          : 'border-amber-500/30 bg-amber-500/[0.07] text-[var(--foreground)] dark:border-amber-400/25 dark:bg-amber-400/[0.08]'
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-lg',
            isSecurity
              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
          )}
        >
          <InterruptionIcon type={details.type} />
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <span
            className={cn(
              'rounded-md px-1.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase',
              isSecurity
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
            )}
          >
            {details.badge}
          </span>
          <span className="text-[12.5px] text-[var(--muted-foreground)] truncate max-w-full">
            {details.reason}
          </span>
        </div>
      </div>

      {canRetry && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)] shadow-xs transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
        >
          <RotateCcwIcon className="size-3 text-amber-700 dark:text-amber-300" />
          <span>Réessayer</span>
        </button>
      )}
    </div>
  );
}

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  activeArtifactId: string | null;
  subject: string;
  subjectColors?: Record<string, string>;
  profile: StudentProfile;
  accentColor?: string;
  stepColors?: string[];
  isDictating?: boolean;
  modelAnnouncement?: string | null;
  pendingFlightFromRect?: DOMRect | null;
  onClearPendingFlight?: () => void;
  onSelectSuggestion: (prompt: string, tool?: StudyToolId, originEl?: HTMLElement | null) => void;
  onSelectStudyToolOnly?: (tool: StudyToolId) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onRegenerate: (assistantMessageId: string) => void;
  onVote: (messageId: string, vote: MessageVote) => void;
  onOpenArtifact: (artifactId: string) => void;
  onOpenProfileSetup: () => void;
  onOpenTasksSection?: () => void;
  onToggleArchiveMessage?: (messageId: string) => void;
  onOpenArchiveZone?: () => void;
  onOpenCameraScanner?: () => void;
  onOpenRevisionSheetModal?: () => void;
  onCreateExpressSheet?: (sourceText: string) => void;
}

export function MessageList({
  messages,
  isStreaming,
  activeArtifactId,
  subject,
  subjectColors,
  profile,
  accentColor,
  stepColors,
  isDictating = false,
  modelAnnouncement = null,
  pendingFlightFromRect = null,
  onClearPendingFlight,
  onSelectSuggestion,
  onSelectStudyToolOnly,
  onEditMessage,
  onRegenerate,
  onVote,
  onOpenArtifact,
  onOpenProfileSetup,
  onOpenTasksSection,
  onToggleArchiveMessage,
  onOpenArchiveZone,
  onOpenCameraScanner,
  onOpenRevisionSheetModal,
  onCreateExpressSheet,
}: MessageListProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const heroPipRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { flights, launchFlight } = usePipFlight();

  const [showScrollButton, setShowScrollButton] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [focusedActionIdx, setFocusedActionIdx] = useState<number | null>(null);

  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsPlayingId, setTtsPlayingId] = useState<string | null>(null);
  const [ttsErrorId, setTtsErrorId] = useState<string | null>(null);

  const archivedMessages = useMemo(
    () => messages.filter((m) => m.archived),
    [messages]
  );

  const isNearBottomRef = useRef(true);

  const quickStudyModes = useMemo(
    () => [
      {
        id: 'explain' as StudyToolId,
        label: 'Expliquer',
        icon: LightbulbIcon,
        mood: 'happy' as PipMood,
      },
      {
        id: 'solve_steps' as StudyToolId,
        label: 'Pas à pas',
        icon: ListChecksIcon,
        mood: 'read' as PipMood,
      },
      {
        id: 'exam' as StudyToolId,
        label: 'Mode examen',
        icon: GraduationCapIcon,
        mood: 'thinking' as PipMood,
      },
      {
        id: 'fiche' as StudyToolId,
        label: 'Fiche',
        icon: BookOpenIcon,
        mood: 'happy' as PipMood,
      },
    ],
    []
  );

  const suggestedActions = useMemo(() => {
    const scopeLabel = subject === 'Général' ? 'mon programme' : subject;
    return [
      {
        title: 'Expliquer une notion clé',
        description: `Explication claire, schémas mentaux et exemples concrets en ${scopeLabel}.`,
        icon: LightbulbIcon,
        prompt: `Explique-moi clairement les notions fondamentales de ${scopeLabel} (${profile.level}) avec un exemple concret et les points clés à retenir.`,
        tool: 'explain' as StudyToolId,
      },
      {
        title: 'Résoudre un exercice pas à pas',
        description:
          'Décomposition étape par étape : données, théorèmes, calculs et vérification.',
        icon: ListChecksIcon,
        prompt: `Guide-moi pas à pas pour résoudre un exercice type en ${scopeLabel} (${profile.level}), en détaillant chaque étape et les erreurs à éviter.`,
        tool: 'solve_steps' as StudyToolId,
      },
      {
        title: 'Mode examen · Mémorisation',
        description: `Rappel actif sur ${scopeLabel} : Pip te questionne pour ancrer le cours.`,
        icon: GraduationCapIcon,
        prompt: `Passe en Mode Examen sur ${scopeLabel} (${profile.level}) : pose-moi une première question de compréhension et de mémorisation sans donner la réponse tout de suite.`,
        tool: 'exam' as StudyToolId,
      },
      {
        title: 'Audit complet & Plan d’action',
        description:
          'Analyse tes cours, devoirs urgents, cartes dues, score Focus et priorités.',
        icon: CompassIcon,
        prompt: `Analyse l'ensemble de mes ressources XELUP (Matières & Cours, Devoirs & Focus, Annales & Cartes, Analytique) et compare-les avec mon profil (${profile.level}, ${profile.track}, objectif ${profile.weeklyGoalHours}h/semaine). Identifie mes priorités immédiates, mes matières négligées et propose un plan d'action concret.`,
        tool: 'explain' as StudyToolId,
      },
    ];
  }, [
    profile.level,
    profile.track,
    profile.weeklyGoalHours,
    subject,
  ]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    isNearBottomRef.current = nearBottom;
    setShowScrollButton(!nearBottom && messages.length > 0);
  };

  useEffect(() => {
    if (isNearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages, isStreaming]);

  // Launch Pip flight into the active chat thinking slot when a query is submitted
  useEffect(() => {
    if (!pendingFlightFromRect || messages.length === 0) return;
    const raf = requestAnimationFrame(() => {
      const slot = scrollContainerRef.current?.querySelector<HTMLElement>(
        '[data-pip-chat-slot="active"]'
      );
      if (slot) {
        launchFlight(pendingFlightFromRect, slot, {
          mood: 'thinking',
          label: 'Réflexion...',
        });
      }
      onClearPendingFlight?.();
    });
    return () => cancelAnimationFrame(raf);
  }, [launchFlight, messages.length, onClearPendingFlight, pendingFlightFromRect]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const scrollToBottom = () => {
    isNearBottomRef.current = true;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollButton(false);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success('Copié dans le presse-papiers');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.error('Impossible de copier le texte');
    }
  };

  const handleToggleSpeech = async (msgId: string, text: string) => {
    setTtsErrorId(null);

    if (ttsPlayingId === msgId && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setTtsPlayingId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setTtsPlayingId(null);
    }

    setTtsLoadingId(msgId);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Lecture audio impossible');
      }

      const audio = new Audio(
        `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
      );
      audioRef.current = audio;
      audio.onended = () => {
        setTtsPlayingId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setTtsPlayingId(null);
        setTtsErrorId(msgId);
        audioRef.current = null;
        toast.error('Lecture audio impossible', {
          description: 'Le flux audio n’a pas pu être lu.',
          action: {
            label: 'Réessayer',
            onClick: () => void handleToggleSpeech(msgId, text),
          },
        });
      };
      await audio.play();
      setTtsPlayingId(msgId);
    } catch (err) {
      setTtsErrorId(msgId);
      toast.error('Lecture audio impossible', {
        description:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la synthèse vocale.',
        action: {
          label: 'Réessayer',
          onClick: () => void handleToggleSpeech(msgId, text),
        },
      });
    } finally {
      setTtsLoadingId(null);
    }
  };

  const handleArchiveMessage = (msgId: string) => {
    if (!onToggleArchiveMessage) return;
    onToggleArchiveMessage(msgId);
    toast.info('Message archivé', {
      action: {
        label: 'Annuler',
        onClick: () => onToggleArchiveMessage(msgId),
      },
    });
  };

  if (messages.length === 0) {
    const greetingTitle = profile.firstName.trim()
      ? `Bonjour ${profile.firstName.trim()}, prêt à réviser ?`
      : 'Ton espace de révision Nova AI';

    return (
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-6 md:px-8">
        <PipFlightOverlay flights={flights} accentColor={accentColor} />

        <div className="mx-auto w-full max-w-3xl">
          {/* Centered Pip Hero Stage */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center"
          >
            <div
              ref={heroPipRef}
              className="relative mb-3 flex items-center justify-center rounded-full p-2"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full opacity-20 blur-xl"
                style={{ backgroundColor: accentColor || 'var(--primary)' }}
              />
              <PipMascot
                mood={
                  isDictating
                    ? 'talking'
                    : modelAnnouncement
                      ? 'model'
                      : 'wave'
                }
                ledText={modelAnnouncement ?? undefined}
                accentColor={accentColor}
                size="md"
              />
            </div>

            <span className="font-mono text-[11px] font-medium text-[var(--muted-foreground)]">
              {isDictating
                ? 'Pip t’écoute parler...'
                : modelAnnouncement
                  ? `Modèle actif : ${modelAnnouncement}`
                  : 'Coucou ! Clique sur un outil pour y envoyer Pip'}
            </span>

            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-[12px] font-medium text-[var(--foreground)]">
              <SubjectIcon subject={subject} subjectColors={subjectColors} />
              <span>{subject}</span>
              <span className="text-[var(--muted-foreground)]">·</span>
              <span className="text-[var(--muted-foreground)]">{profile.level}</span>
              {profile.track && profile.track !== 'Général' && (
                <>
                  <span className="text-[var(--muted-foreground)]">·</span>
                  <span className="text-[var(--muted-foreground)]">{profile.track}</span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-balance text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-[30px]">
              {greetingTitle}
            </h1>
            <p className="mx-auto mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-[var(--muted-foreground)]">
              Clique sur un mode ci-dessous : Pip s&apos;y déplace aussitôt avec sa traînée lumineuse avant de réfléchir dans le chat.
            </p>
          </motion.div>

          {/* Interactive Pip Quick Modes Row (Expliquer / Pas à pas / Mode examen / Fiche / Scanner) */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {quickStudyModes.map((mode) => {
              const Icon = mode.icon;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={(e) => {
                    const targetEl = e.currentTarget;
                    launchFlight(heroPipRef.current, targetEl, {
                      mood: mode.mood,
                      label: mode.label,
                    });
                    onSelectStudyToolOnly?.(mode.id);
                    toast.info(`Pip · Mode « ${mode.label} » activé`, {
                      description: 'Écris ta question ci-dessous ou clique une carte.',
                    });
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 text-[12.5px] font-medium text-[var(--foreground)] shadow-xs transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.04] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] active:scale-[0.97]"
                >
                  <Icon className="size-3.5 text-[var(--primary)]" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
            {onOpenCameraScanner && (
              <button
                type="button"
                onClick={(e) => {
                  const targetEl = e.currentTarget;
                  launchFlight(heroPipRef.current, targetEl, {
                    mood: 'read',
                    label: 'Scanner',
                  });
                  window.setTimeout(() => onOpenCameraScanner(), 240);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-3.5 text-[12.5px] font-medium text-[var(--primary)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.04] hover:bg-[var(--primary)]/15 active:scale-[0.97]"
              >
                <CameraIcon className="size-3.5" />
                <span>Scanner un exercice</span>
              </button>
            )}
            {onOpenRevisionSheetModal && (
              <button
                type="button"
                onClick={(e) => {
                  const targetEl = e.currentTarget;
                  launchFlight(heroPipRef.current, targetEl, {
                    mood: 'happy',
                    label: 'Fiche',
                  });
                  window.setTimeout(() => onOpenRevisionSheetModal(), 240);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 text-[12.5px] font-medium text-[var(--foreground)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.04] hover:border-[var(--primary)]/45 active:scale-[0.97]"
              >
                <FilePlus2Icon className="size-3.5 text-[var(--primary)]" />
                <span>Créer une fiche</span>
              </button>
            )}
          </div>

          {!profile.onboardingCompleted && (
            <div className="mx-auto mt-5 flex max-w-2xl flex-col items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 sm:flex-row sm:items-center transition-transform duration-200 hover:scale-[1.01]">
              <div className="flex items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--muted)] text-[var(--primary)]">
                  <UserCheckIcon className="size-4" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-[var(--foreground)]">
                    Personnalise ton profil étudiant
                  </div>
                  <div className="text-[12px] text-[var(--muted-foreground)]">
                    Choisis ton niveau (Lycée, BTS, BUT, Université...) et tes spécialités.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenProfileSetup}
                className="rounded-xl bg-[var(--primary)] px-3.5 py-2 text-[12px] font-medium text-[var(--primary-foreground)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97] whitespace-nowrap shrink-0"
              >
                Configurer mon profil
              </button>
            </div>
          )}

          {/* Balanced 2x2 Action Cards with fluid hover scale + Pip flight */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {suggestedActions.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = focusedActionIdx === idx;
              return (
                <motion.button
                  key={item.title}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: 0.04 * idx,
                    duration: 0.25,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  onClick={(e) => {
                    const cardEl = e.currentTarget;
                    setFocusedActionIdx(idx);
                    launchFlight(heroPipRef.current, cardEl, {
                      mood: 'thinking',
                      label: 'Envoi...',
                    });
                    window.setTimeout(() => {
                      onSelectSuggestion(item.prompt, item.tool, cardEl);
                    }, 180);
                  }}
                  className={cn(
                    'group flex items-start gap-3 rounded-2xl border bg-[var(--card)] p-4 text-left transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.018] hover:border-[var(--primary)]/45 hover:shadow-[var(--shadow-card)] active:scale-[0.99]',
                    isSelected
                      ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/20'
                      : 'border-[var(--border)]'
                  )}
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] transition-transform duration-200 group-hover:scale-110">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[13.5px] font-semibold text-[var(--foreground)]">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-relaxed text-[var(--muted-foreground)]">
                      {item.description}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden">
      <PipFlightOverlay flights={flights} accentColor={accentColor} />
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto px-3 pt-6 pb-8 md:px-6"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          {/* Highlighted Archive Zone Top Banner */}
          {archivedMessages.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2.5 text-[12.5px] text-amber-950 dark:text-amber-200">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  <ArchiveIcon className="size-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="font-semibold">Zone d&apos;Archives : </span>
                  <span>
                    {archivedMessages.length} message{archivedMessages.length > 1 ? 's' : ''} archivé{archivedMessages.length > 1 ? 's' : ''}
                  </span>
                  <span className="hidden sm:inline text-amber-800/80 dark:text-amber-300/80">
                    {' '}· Toujours présents et lisibles dans ce fil de discussion
                  </span>
                </div>
              </div>
              {onOpenArchiveZone && (
                <button
                  type="button"
                  onClick={onOpenArchiveZone}
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-[var(--card)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                >
                  <span>Explorer</span>
                  <ChevronRightIcon className="size-3.5" />
                </button>
              )}
            </div>
          )}

          {/* All messages remain in the conversation flow in chronological order */}
          {messages.map((msg, idx) => {
            const isLast = idx === messages.length - 1;
            const isUser = msg.role === 'user';
            const showPendingDots =
              !isUser && isLast && isStreaming && !msg.content && !msg.thought && !msg.artifactId;

            if (isUser) {
              const isEditing = editingId === msg.id;
              return (
                <div
                  key={msg.id}
                  id={`msg-${msg.id}`}
                  className={cn(
                    'group flex flex-col items-end transition-all',
                    msg.archived &&
                      'w-full max-w-[88%] self-end rounded-2xl border border-dashed border-amber-500/35 bg-amber-500/[0.04] p-3 dark:border-amber-400/30 dark:bg-amber-400/[0.04]'
                  )}
                >
                  {msg.archived && (
                    <div className="mb-2 flex w-full items-center justify-between gap-2 border-b border-amber-500/20 pb-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <ArchiveIcon className="size-3 text-amber-600 dark:text-amber-400" />
                        <span>Message archivé · Reste dans le fil</span>
                      </span>
                      {onToggleArchiveMessage && (
                        <button
                          type="button"
                          onClick={() => handleArchiveMessage(msg.id)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-amber-900 hover:bg-amber-500/15 dark:text-amber-200"
                        >
                          <ArchiveRestoreIcon className="size-3" />
                          <span>Désarchiver</span>
                        </button>
                      )}
                    </div>
                  )}

                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2 flex max-w-[85%] flex-wrap justify-end gap-2">
                      {msg.attachments.map((att) =>
                        att.mimeType.startsWith('image/') ? (
                          <img
                            key={att.id}
                            src={att.dataUrl}
                            alt={att.name}
                            referrerPolicy="no-referrer"
                            className="h-28 max-w-[200px] rounded-xl border border-[var(--border)] object-cover"
                          />
                        ) : (
                          <div
                            key={att.id}
                            className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[12px] text-[var(--foreground)]"
                          >
                            <FileTextIcon className="size-4 shrink-0 text-[var(--muted-foreground)]" />
                            <div className="min-w-0">
                              <div className="max-w-[160px] truncate font-medium">{att.name}</div>
                              <div className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                                {formatFileSize(att.size)}
                              </div>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="w-full max-w-[85%] rounded-2xl border border-[var(--ring)] bg-[var(--card)] p-3 shadow-[var(--shadow-card)]">
                      <textarea
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        rows={3}
                        autoFocus
                        className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[var(--foreground)] focus:outline-none"
                      />
                      <div className="mt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-[var(--border)] px-3 py-1 text-[12px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = editDraft.trim();
                            if (trimmed) {
                              onEditMessage(msg.id, trimmed);
                            }
                            setEditingId(null);
                          }}
                          className="rounded-lg bg-[var(--primary)] px-3 py-1 text-[12px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
                        >
                          Envoyer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex max-w-[85%] items-start gap-1.5">
                      {!isStreaming && (
                        <div className="mt-2 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(msg.id);
                              setEditDraft(msg.content);
                            }}
                            className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                            title="Modifier le message"
                            aria-label="Modifier le message"
                          >
                            <PenLineIcon className="size-3.5" />
                          </button>
                          {onToggleArchiveMessage && (
                            <button
                              type="button"
                              onClick={() => handleArchiveMessage(msg.id)}
                              className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                              title={msg.archived ? 'Désarchiver' : 'Archiver ce message'}
                              aria-label="Archiver ce message"
                            >
                              <ArchiveIcon className="size-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      <div className="rounded-2xl bg-[var(--secondary)] px-4 py-2.5 text-[15px] leading-relaxed text-[var(--foreground)] whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const thoughtOpen =
              openThoughts[msg.id] ??
              (isLast && isStreaming && Boolean(msg.thought) && !msg.content);

            const isErrorMsg = Boolean(msg.isError || msg.isInterrupted);
            const showPipHeader = isLast || isErrorMsg;
            let pipMood: PipMood = 'idle';
            if (isErrorMsg) pipMood = 'error';
            else if (isLast && modelAnnouncement) pipMood = 'model';
            else if (isLast && isDictating) pipMood = 'talking';
            else if (isLast && isStreaming && !msg.content) pipMood = 'thinking';
            else if ((isLast && isStreaming) || ttsPlayingId === msg.id) pipMood = 'talking';

            return (
              <div
                key={msg.id}
                id={`msg-${msg.id}`}
                className={cn(
                  'group flex flex-col items-start gap-2 w-full transition-all',
                  msg.archived &&
                    'rounded-2xl border border-dashed border-amber-500/35 bg-amber-500/[0.04] p-3.5 dark:border-amber-400/30 dark:bg-amber-400/[0.04]'
                )}
              >
                {showPipHeader && (
                  <div
                    data-pip-chat-slot={isLast ? 'active' : undefined}
                    className="flex items-center gap-3"
                  >
                    <div className="flex items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1 shadow-xs">
                      <PipMascot
                        mood={pipMood}
                        ledText={isLast && modelAnnouncement ? modelAnnouncement : undefined}
                        accentColor={accentColor}
                        size="xs"
                        hideHands
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="font-semibold text-[var(--foreground)]">
                        Nova AI · Pip
                      </span>
                      {pipMood === 'thinking' && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-medium text-[var(--primary)]">
                          <SparklesIcon className="size-3 animate-pulse" />
                          <span>Réflexion en cours...</span>
                        </span>
                      )}
                      {pipMood === 'talking' && (
                        <span className="font-mono text-[11.5px] text-[var(--primary)]">
                          {isDictating ? 'Écoute vocale...' : 'Rédaction en cours...'}
                        </span>
                      )}
                      {pipMood === 'model' && modelAnnouncement && (
                        <span className="font-mono text-[11.5px] text-[var(--primary)]">
                          Modèle : {modelAnnouncement}
                        </span>
                      )}
                      {pipMood === 'error' && (
                        <span className="font-mono text-[11.5px] text-rose-600 dark:text-rose-400">
                          Incident détecté
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Archived Banner on individual assistant message */}
                {msg.archived && (
                  <div className="mb-1 flex w-full items-center justify-between gap-2 border-b border-amber-500/20 pb-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <ArchiveIcon className="size-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Réponse archivée · Conservée dans le fil</span>
                    </span>
                    {onToggleArchiveMessage && (
                      <button
                        type="button"
                        onClick={() => handleArchiveMessage(msg.id)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-amber-900 hover:bg-amber-500/15 dark:text-amber-200"
                      >
                        <ArchiveRestoreIcon className="size-3" />
                        <span>Désarchiver</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Thought / Reasoning collapsible */}
                {msg.thought && (
                  <div className="w-full">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenThoughts((prev) => ({
                          ...prev,
                          [msg.id]: !thoughtOpen,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                    >
                      <BrainIcon className="size-3.5" />
                      <span>Raisonnement</span>
                      {thoughtOpen ? (
                        <ChevronDownIcon className="size-3.5" />
                      ) : (
                        <ChevronRightIcon className="size-3.5" />
                      )}
                    </button>
                    {thoughtOpen && (
                      <div className="mt-1.5 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--muted-foreground)] whitespace-pre-wrap">
                        {msg.thought}
                      </div>
                    )}
                  </div>
                )}

                {/* Pending Thinking Writing Animation */}
                {showPendingDots && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--card)]/80 px-3.5 py-2 text-[12.5px] text-[var(--muted-foreground)]"
                  >
                    <div className="flex items-center gap-1">
                      <span className="thinking-dot size-1.5 rounded-full bg-[var(--primary)]" />
                      <span
                        className="thinking-dot size-1.5 rounded-full bg-[var(--primary)]"
                        style={{ animationDelay: '0.2s' }}
                      />
                      <span
                        className="thinking-dot size-1.5 rounded-full bg-[var(--primary)]"
                        style={{ animationDelay: '0.4s' }}
                      />
                    </div>
                    <span className="font-medium text-[var(--foreground)]/80">
                      Pip analyse ta demande et structure la réponse...
                    </span>
                  </motion.div>
                )}

                {/* Animated Assistant Response & Interruption Banner */}
                {(() => {
                  const isInterruptedOrError = Boolean(
                    msg.isError || msg.isInterrupted
                  );
                  const errorReason =
                    msg.interruptionReason ||
                    (msg.isError ? msg.content : undefined);
                  const isContentPureError =
                    msg.isError &&
                    (!msg.content ||
                      msg.content === msg.interruptionReason ||
                      msg.content.toLowerCase().startsWith('erreur') ||
                      msg.content.toLowerCase().includes('unavailable') ||
                      msg.content.toLowerCase().includes('surchargé'));

                  return (
                    (msg.content || isInterruptedOrError) && (
                      <div className="w-full space-y-2">
                        {msg.content && !isContentPureError && (
                          <StreamingResponse
                            text={msg.content}
                            status={isStreaming && isLast ? 'streaming' : 'done'}
                            speed={12}
                            stepColors={stepColors}
                            actions={!isStreaming || !isLast}
                            defaultFeedback={msg.vote}
                            onFeedback={(vote) => onVote(msg.id, vote)}
                            onRetry={() => onRegenerate(msg.id)}
                            onCopy={(text) => handleCopy(msg.id, text)}
                            onArchive={() => handleArchiveMessage(msg.id)}
                            isArchived={Boolean(msg.archived)}
                            onSpeak={() => handleToggleSpeech(msg.id, msg.content)}
                            isSpeaking={ttsPlayingId === msg.id}
                            isLoadingAudio={ttsLoadingId === msg.id}
                          />
                        )}
                        {(!isStreaming || !isLast) &&
                          msg.content &&
                          !isContentPureError &&
                          !msg.artifactId &&
                          msg.content.length > 120 &&
                          onCreateExpressSheet && (
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => onCreateExpressSheet(msg.content)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary)]/8 px-3 text-[12px] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/15"
                              >
                                <FilePlus2Icon className="size-3.5" />
                                <span>Générer une fiche express de cette explication</span>
                              </button>
                            </div>
                          )}
                        {isInterruptedOrError && (
                          <InterruptedResponseBanner
                            reason={errorReason}
                            onRetry={
                              !isStreaming ? () => onRegenerate(msg.id) : undefined
                            }
                          />
                        )}
                      </div>
                    )
                  );
                })()}

                {/* Web grounding sources */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--muted-foreground)]">
                    <span className="font-medium">Sources :</span>
                    {msg.sources.slice(0, 4).map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-[var(--foreground)]"
                      >
                        <span className="max-w-[180px] truncate">{src.title}</span>
                        <ExternalLinkIcon className="size-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}

                {/* Linked Artifact Card */}
                {msg.artifactId && (
                  <button
                    type="button"
                    onClick={() => onOpenArtifact(msg.artifactId!)}
                    className={cn(
                      'mt-1 flex w-full max-w-md items-center justify-between gap-3 rounded-xl border bg-[var(--card)] px-4 py-3 text-left transition-all hover:shadow-[var(--shadow-card)]',
                      activeArtifactId === msg.artifactId
                        ? 'border-[var(--primary)]'
                        : 'border-[var(--border)] hover:border-[var(--foreground)]/25'
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--muted)] text-[var(--foreground)]">
                        <ArtifactKindIcon kind={msg.artifactKind} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                          {msg.artifactTitle || 'Document généré'}
                        </div>
                        <div className="text-[12px] text-[var(--muted-foreground)]">
                          <ArtifactKindLabel kind={msg.artifactKind} /> · Cliquer pour ouvrir
                        </div>
                      </div>
                    </div>
                    <ChevronRightIcon className="size-4 shrink-0 text-[var(--muted-foreground)]" />
                  </button>
                )}

                {/* Programmed Study Tasks from Nova AI */}
                {msg.createdTasks && msg.createdTasks.length > 0 && (
                  <div className="mt-1 flex w-full max-w-md flex-col gap-1.5">
                    {msg.createdTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onOpenTasksSection?.()}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-left transition-colors hover:border-[var(--primary)]/50"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)]/12 text-[var(--primary)]">
                            <CalendarCheckIcon className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                              {t.title}
                            </div>
                            <div className="text-[11.5px] text-[var(--muted-foreground)]">
                              Devoir ajouté · {t.subject} · Ouvrir Devoirs &amp; Focus
                            </div>
                          </div>
                        </div>
                        <ChevronRightIcon className="size-4 shrink-0 text-[var(--muted-foreground)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {showScrollButton && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-4 left-1/2 z-10 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-[var(--shadow-float)] transition-transform hover:scale-105"
          aria-label="Aller en bas"
        >
          <ArrowDownIcon className="size-4" />
        </button>
      )}
    </div>
  );
}
