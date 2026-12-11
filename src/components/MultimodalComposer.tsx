import {
  ArchiveIcon,
  ArrowUpIcon,
  BookOpenIcon,
  BrainIcon,
  CameraIcon,
  CheckIcon,
  DatabaseIcon,
  FilePlus2Icon,
  FileTextIcon,
  GraduationCapIcon,
  HelpCircleIcon,
  LayersIcon,
  LightbulbIcon,
  LinkIcon,
  ListChecksIcon,
  LockIcon,
  MicIcon,
  MicOffIcon,
  PaletteIcon,
  PaperclipIcon,
  PenLineIcon,
  PenSquareIcon,
  PinIcon,
  SlidersHorizontalIcon,
  SquareIcon,
  Trash2Icon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn, formatFileSize } from '../lib/utils';
import type {
  PinnedResourceRef,
  WorkspaceContextScope,
  WorkspaceScopeOverview,
} from '../lib/workspaceContext';
import type {
  Attachment,
  ChatSendShortcut,
  DictateShortcut,
  ModelMode,
  StudyToolId,
} from '../types/chat';
import { ModelPicker, type PickerModel } from './ModelPicker';
import { PipFlightOverlay, usePipFlight } from './PipFlightOverlay';
import { toast } from './Toast';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const MODEL_LED_LABELS: Record<string, string> = {
  hydrogen: 'NOVA',
  thinking: 'RAISON',
  lite: 'FLASH',
  'claude-opus-5-5': 'CLODOPUS',
  'claude-sonnet-5-5': 'CLAUDE',
  'gpt-6-2-astra': 'CHATGPT',
  'gpt-6-2-sol': 'GPT SOL',
  'gemini-4-carbon': 'GEMINI 4',
  'gemini-4-hydrogen': 'GEMINI',
  'grok-4-7': 'GROK 4.7',
};

function AnthropicIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="size-4" aria-hidden="true">
      <path
        d="M9.6 2.5h1.9L14.5 13.5h-1.8l-.7-2.6H9l-.7 2.6H6.5L9.6 2.5Zm-.1 6.7h2l-1-3.9-1 3.9ZM4.7 2.5h1.8L3.4 13.5H1.6L4.7 2.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function OpenAIIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden="true">
      <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07ZM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5Zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.85-5.84-3.38 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.67a.79.79 0 0 0-.4-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08L8.7 5.46a.8.8 0 0 0-.39.68v6.72Zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" />
    </svg>
  );
}

function GeminiIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="size-4" aria-hidden="true">
      <path
        d="M8 1.5C8.35 5.1 10.9 7.65 14.5 8C10.9 8.35 8.35 10.9 8 14.5C7.65 10.9 5.1 8.35 1.5 8C5.1 7.65 7.65 5.1 8 1.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function GrokIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden="true">
      <path d="M9.27 15.29 19.86 4.7l1.43 1.42-10.59 10.6a3.5 3.5 0 0 1-4.95 0l-.14-.14A3.5 3.5 0 0 1 5.6 11.6l7.52-7.52a5.5 5.5 0 0 1 7.78 0l-.03.03a7.5 7.5 0 1 1-11.58 9.65l1.62-1.62a5.2 5.2 0 1 0 7.45-6.66l-5.73 5.73-1.42-1.42 4.86-4.86a3.48 3.48 0 0 0-4.92 0L6.98 9.1a1.5 1.5 0 0 0 2.29 1.93l-.01 4.26Zm9.23-2.9a5.5 5.5 0 0 1-7.43 7.42l1.64-1.64a3.2 3.2 0 0 0 4.15-4.15l1.64-1.63Z" />
    </svg>
  );
}

const NOVA_PICKER_MODELS: PickerModel[] = [
  {
    id: 'hydrogen',
    name: 'Nova Équilibré',
    provider: 'Nova AI · XELUP',
    icon: <SlidersHorizontalIcon className="size-4" />,
    description: 'Idéal pour cours, exercices et fiches',
    speed: 4,
    intelligence: 4,
  },
  {
    id: 'thinking',
    name: 'Nova Raisonnement',
    provider: 'Nova AI · XELUP',
    icon: <BrainIcon className="size-4" />,
    description: 'Réflexion poussée : maths et physique',
    speed: 3,
    intelligence: 5,
  },
  {
    id: 'lite',
    name: 'Nova Flash',
    provider: 'Nova AI · XELUP',
    icon: <ZapIcon className="size-4" />,
    description: 'Ultra-rapide : quiz et définitions',
    speed: 5,
    intelligence: 3,
  },
  {
    id: 'claude-opus-5-5',
    name: 'Claude Opus 5.5',
    provider: 'Anthropic',
    icon: <AnthropicIcon />,
    description: 'Raisonnement profond et analyses longues',
    speed: 3,
    intelligence: 5,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
  {
    id: 'claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    icon: <AnthropicIcon />,
    description: 'Équilibre code, synthèse et rédaction',
    speed: 4,
    intelligence: 4,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
  {
    id: 'gpt-6-2-astra',
    name: 'GPT-6.2 Astra',
    provider: 'OpenAI · ChatGPT',
    icon: <OpenAIIcon />,
    description: 'Raisonnement ChatGPT haute précision',
    speed: 3,
    intelligence: 5,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
  {
    id: 'gpt-6-2-sol',
    name: 'GPT-6.2 Sol',
    provider: 'OpenAI · ChatGPT',
    icon: <OpenAIIcon />,
    description: 'Polyvalent et rapide au quotidien',
    speed: 5,
    intelligence: 4,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    provider: 'Google',
    icon: <GeminiIcon />,
    description: 'Raisonnement phare pour sciences exactes',
    speed: 3,
    intelligence: 5,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'Google',
    icon: <GeminiIcon />,
    description: 'Exécution rapide et multimodale',
    speed: 5,
    intelligence: 4,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
  {
    id: 'grok-4-7',
    name: 'Grok 4.7',
    provider: 'xAI',
    icon: <GrokIcon />,
    description: 'Analyse critique et recherche en direct',
    speed: 4,
    intelligence: 5,
    locked: true,
    tierLabel: 'Payant · Abonnement XELUP Pro',
  },
];

export interface SlashCommand {
  name: string;
  description: string;
  icon: ReactNode;
  action:
    | 'new'
    | 'clear'
    | 'rename'
    | 'archive'
    | 'model'
    | 'theme'
    | 'fiche'
    | 'quiz'
    | 'flashcards'
    | 'solve_steps'
    | 'exam'
    | 'scanner'
    | 'sheet_modal'
    | 'delete';
}

const SLASH_COMMANDS: SlashCommand[] = [
  {
    name: 'scanner',
    description: 'Scanner un exercice avec la caméra',
    icon: <CameraIcon className="size-3.5" />,
    action: 'scanner',
  },
  {
    name: 'pasapas',
    description: 'Résoudre un exercice étape par étape',
    icon: <ListChecksIcon className="size-3.5" />,
    action: 'solve_steps',
  },
  {
    name: 'examen',
    description: 'Activer le Mode Examen (rappel actif & mémorisation)',
    icon: <GraduationCapIcon className="size-3.5" />,
    action: 'exam',
  },
  {
    name: 'creer-fiche',
    description: 'Ouvrir le créateur de fiches de révision',
    icon: <FilePlus2Icon className="size-3.5" />,
    action: 'sheet_modal',
  },
  {
    name: 'fiche',
    description: 'Préparer une fiche de révision structurée',
    icon: <BookOpenIcon className="size-3.5" />,
    action: 'fiche',
  },
  {
    name: 'quiz',
    description: 'Lancer un quiz d’entraînement avec pièges',
    icon: <HelpCircleIcon className="size-3.5" />,
    action: 'quiz',
  },
  {
    name: 'flashcards',
    description: 'Générer un jeu de cartes mémoires (CSV)',
    icon: <LayersIcon className="size-3.5" />,
    action: 'flashcards',
  },
  {
    name: 'new',
    description: 'Démarrer une nouvelle discussion',
    icon: <PenSquareIcon className="size-3.5" />,
    action: 'new',
  },
  {
    name: 'clear',
    description: 'Effacer les messages de cette discussion',
    icon: <Trash2Icon className="size-3.5" />,
    action: 'clear',
  },
  {
    name: 'rename',
    description: 'Renommer la discussion actuelle',
    icon: <PenLineIcon className="size-3.5" />,
    action: 'rename',
  },
  {
    name: 'archive',
    description: 'Archiver la discussion actuelle',
    icon: <ArchiveIcon className="size-3.5" />,
    action: 'archive',
  },
  {
    name: 'model',
    description: 'Changer le mode de Nova AI',
    icon: <SlidersHorizontalIcon className="size-3.5" />,
    action: 'model',
  },
  {
    name: 'theme',
    description: 'Basculer entre mode clair et sombre',
    icon: <PaletteIcon className="size-3.5" />,
    action: 'theme',
  },
  {
    name: 'delete',
    description: 'Supprimer la discussion actuelle',
    icon: <XIcon className="size-3.5" />,
    action: 'delete',
  },
];

const STUDY_TOOLS: Array<{
  id: StudyToolId;
  label: string;
  placeholder: string;
  icon: typeof LightbulbIcon;
}> = [
  {
    id: 'explain',
    label: 'Expliquer',
    placeholder: 'Quel concept ou théorème veux-tu comprendre simplement ?',
    icon: LightbulbIcon,
  },
  {
    id: 'solve_steps',
    label: 'Pas à pas',
    placeholder: 'Colle ou décris ton exercice pour obtenir la résolution guidée étape par étape...',
    icon: ListChecksIcon,
  },
  {
    id: 'exam',
    label: 'Mode examen',
    placeholder: 'Indique le chapitre à réviser : Nova AI va tester ta compréhension et ta mémorisation...',
    icon: GraduationCapIcon,
  },
  {
    id: 'fiche',
    label: 'Fiche',
    placeholder: 'Indique le chapitre ou sujet pour ta fiche de révision...',
    icon: BookOpenIcon,
  },
  {
    id: 'quiz',
    label: 'Quiz',
    placeholder: 'Sur quel thème générer un quiz de 5 questions avec pièges ?',
    icon: HelpCircleIcon,
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    placeholder: 'Sujet ou cours à transformer en cartes mémoires...',
    icon: LayersIcon,
  },
  {
    id: 'essay',
    label: 'Dissertation',
    placeholder: 'Colle ton sujet de dissertation ou commentaire pour bâtir un plan...',
    icon: PenLineIcon,
  },
  {
    id: 'summary',
    label: 'Résumer lien',
    placeholder: 'Colle une URL (article, cours en ligne, vidéo YouTube) à résumer...',
    icon: LinkIcon,
  },
];

const ATTACHMENT_QUICK_ACTIONS = [
  {
    label: 'Résoudre pas à pas',
    prompt: 'Résous cet exercice étape par étape avec la méthode détaillée, le raisonnement et les pièges à éviter.',
    tool: 'solve_steps' as StudyToolId,
  },
  {
    label: 'Mode examen',
    prompt: 'Analyse ce document et interroge-moi en Mode Examen (rappel actif, compréhension, vérification de mémorisation).',
    tool: 'exam' as StudyToolId,
  },
  {
    label: 'Vérifier ma réponse',
    prompt: 'Vérifie ma démarche sur ce document, indique ce qui est juste et corrige les erreurs.',
    tool: 'solve_steps' as StudyToolId,
  },
  {
    label: 'Expliquer la méthode',
    prompt: 'Explique-moi la méthode générale pour réussir ce type d’exercice.',
    tool: 'explain' as StudyToolId,
  },
  {
    label: 'Extraire en flashcards',
    prompt: 'Extrais les notions clés de ce document sous forme de tableau CSV de flashcards (Question,Réponse,Piège à éviter).',
    tool: 'flashcards' as StudyToolId,
  },
];

interface MultimodalComposerProps {
  input: string;
  setInput: (value: string) => void;
  attachments: Attachment[];
  setAttachments: React.Dispatch<React.SetStateAction<Attachment[]>>;
  modelMode: ModelMode;
  onModelChange: (mode: ModelMode) => void;
  studyTool: StudyToolId | null;
  onStudyToolChange: (tool: StudyToolId | null) => void;
  contextScope: WorkspaceContextScope;
  onToggleContextScope: (key: keyof WorkspaceContextScope) => void;
  scopeOverview: WorkspaceScopeOverview;
  pinnedResources: PinnedResourceRef[];
  onTogglePinnedResource: (ref: PinnedResourceRef) => void;
  onClearPinnedResources: () => void;
  isStreaming: boolean;
  accentColor?: string;
  sendShortcut?: ChatSendShortcut;
  dictateShortcut?: DictateShortcut;
  onDictatingChange?: (dictating: boolean) => void;
  onModelAnnounce?: (ledLabel: string) => void;
  onOpenCameraScanner?: () => void;
  onOpenRevisionSheetModal?: () => void;
  onSubmit: (
    overrideText?: string,
    overrideTool?: StudyToolId | null,
    originEl?: HTMLElement | null
  ) => void;
  onStop: () => void;
  onSlashAction: (action: SlashCommand['action']) => void;
}

function readFileAsAttachment(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl: String(reader.result ?? ''),
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: {
    resultIndex?: number;
    results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>>;
  }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function MultimodalComposer({
  input,
  setInput,
  attachments,
  setAttachments,
  modelMode,
  onModelChange,
  studyTool,
  onStudyToolChange,
  contextScope,
  onToggleContextScope,
  scopeOverview,
  pinnedResources,
  onTogglePinnedResource,
  onClearPinnedResources,
  isStreaming,
  accentColor = '#1e5b43',
  sendShortcut = 'ctrl_enter',
  dictateShortcut = 'ctrl_m',
  onDictatingChange,
  onModelAnnounce,
  onOpenCameraScanner,
  onOpenRevisionSheetModal,
  onSubmit,
  onStop,
  onSlashAction,
}: MultimodalComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerBoxRef = useRef<HTMLDivElement>(null);
  const sendButtonRef = useRef<HTMLButtonElement>(null);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const baseInputRef = useRef('');
  const voiceModeRef = useRef<'speech' | 'recorder' | null>(null);
  const toggleVoiceRef = useRef<() => void>(() => {});
  const { flights: composerFlights, launchFlight: launchComposerFlight } = usePipFlight();

  const flyFromHeroToButton = (target: HTMLElement | null, label: string, mood: 'wave' | 'thinking' | 'read' | 'happy' = 'thinking') => {
    const heroAnchor =
      (document.querySelector('[data-pip-hero="true"]') as HTMLElement | null) ??
      composerBoxRef.current;
    launchComposerFlight(heroAnchor, target, { mood, label });
  };

  const [modelOpenSignal, setModelOpenSignal] = useState(0);
  const [lockedModelPrompt, setLockedModelPrompt] = useState<PickerModel | null>(null);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [dictateSec, setDictateSec] = useState(0);

  useEffect(() => {
    onDictatingChange?.(isListening || isTranscribing);
  }, [isListening, isTranscribing, onDictatingChange]);

  useEffect(() => {
    if (!isListening) {
      setDictateSec(0);
      return;
    }
    const id = window.setInterval(() => setDictateSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isListening]);

  const isSlashMenuOpen =
    input.startsWith('/') && !input.includes('\n') && !input.includes(' ');
  const slashQuery = isSlashMenuOpen ? input.slice(1).toLowerCase() : '';
  const filteredCommands = isSlashMenuOpen
    ? SLASH_COMMANDS.filter((c) => c.name.startsWith(slashQuery))
    : [];

  useEffect(() => {
    setSlashIndex(0);
  }, [slashQuery]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!lockedModelPrompt) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLockedModelPrompt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lockedModelPrompt]);

  const startAudioRecorderFallback = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      toast.error('Microphone indisponible', {
        description:
          'Autorise l’accès au micro dans ton navigateur pour dicter à Nova AI.',
      });
      setIsListening(false);
      voiceModeRef.current = null;
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsListening(false);
        voiceModeRef.current = null;

        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        audioChunksRef.current = [];
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const resp = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: blob.type || 'audio/webm',
            }),
          });
          const data = (await resp.json()) as {
            transcript?: string;
            error?: string;
          };
          if (!resp.ok) {
            throw new Error(data.error || 'Transcription échouée.');
          }
          const clean = (data.transcript ?? '').trim();
          if (clean) {
            setInput(
              baseInputRef.current
                ? `${baseInputRef.current.trimEnd()} ${clean}`
                : clean
            );
            textareaRef.current?.focus();
          } else {
            toast.info('Aucune parole détectée', {
              description: 'Parle un peu plus fort près du micro et réessaie.',
            });
          }
        } catch (err) {
          toast.error('Dictée interrompue', {
            description:
              err instanceof Error
                ? err.message
                : 'Impossible de transcrire l’audio.',
          });
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      voiceModeRef.current = 'recorder';
      setIsListening(true);
      recorder.start();
    } catch {
      setIsListening(false);
      voiceModeRef.current = null;
      toast.error('Accès au microphone refusé', {
        description:
          'Vérifie les permissions micro du navigateur pour utiliser la dictée vocale.',
      });
    }
  };

  const handleToggleVoice = () => {
    if (isTranscribing) return;

    if (isListening) {
      if (voiceModeRef.current === 'speech') {
        recognitionRef.current?.stop();
      } else if (
        voiceModeRef.current === 'recorder' &&
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    baseInputRef.current = input;

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!Ctor) {
      void startAudioRecorderFallback();
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'fr-FR';
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const text = event.results[i]?.[0]?.transcript ?? '';
          if (text) parts.push(text.trim());
        }
        const combined = parts.join(' ').trim();
        if (combined) {
          setInput(
            baseInputRef.current
              ? `${baseInputRef.current.trimEnd()} ${combined}`
              : combined
          );
        }
      };
      rec.onerror = (ev) => {
        recognitionRef.current = null;
        voiceModeRef.current = null;
        setIsListening(false);
        const code = ev?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          toast.error('Micro bloqué', {
            description: 'Autorise le microphone pour dicter à Nova AI.',
          });
          return;
        }
        if (code === 'network' || code === 'language-not-supported' || code === 'aborted') {
          void startAudioRecorderFallback();
        }
      };
      rec.onend = () => {
        if (voiceModeRef.current === 'speech') {
          voiceModeRef.current = null;
          setIsListening(false);
        }
      };
      recognitionRef.current = rec;
      voiceModeRef.current = 'speech';
      setIsListening(true);
      rec.start();
    } catch {
      void startAudioRecorderFallback();
    }
  };

  toggleVoiceRef.current = handleToggleVoice;

  useEffect(() => {
    if (dictateShortcut === 'off') return;
    const onGlobalKey = (e: globalThis.KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const matched =
        (dictateShortcut === 'ctrl_m' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && key === 'm') ||
        (dictateShortcut === 'ctrl_shift_v' && (e.ctrlKey || e.metaKey) && e.shiftKey && key === 'v') ||
        (dictateShortcut === 'alt_d' && e.altKey && !e.ctrlKey && !e.metaKey && key === 'd');
      if (matched) {
        e.preventDefault();
        toggleVoiceRef.current();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [dictateShortcut]);

  const handleSelectSlash = (cmd: SlashCommand) => {
    if (cmd.action === 'scanner') {
      setInput('');
      onOpenCameraScanner?.();
      return;
    }
    if (cmd.action === 'sheet_modal') {
      setInput('');
      onOpenRevisionSheetModal?.();
      return;
    }
    if (
      cmd.action === 'fiche' ||
      cmd.action === 'quiz' ||
      cmd.action === 'flashcards' ||
      cmd.action === 'solve_steps' ||
      cmd.action === 'exam'
    ) {
      setInput('');
      onStudyToolChange(cmd.action);
      textareaRef.current?.focus();
      return;
    }
    if (cmd.action === 'model') {
      setInput('');
      setShowContextMenu(false);
      setModelOpenSignal((prev) => prev + 1);
      return;
    }
    setInput('');
    onSlashAction(cmd.action);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSlashMenuOpen && filteredCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % filteredCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex(
          (prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        handleSelectSlash(filteredCommands[slashIndex] ?? filteredCommands[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setInput('');
        return;
      }
    }

    const shouldSend =
      sendShortcut === 'ctrl_enter'
        ? (e.ctrlKey || e.metaKey) && e.key === 'Enter'
        : sendShortcut === 'alt_enter'
          ? e.altKey && e.key === 'Enter'
          : e.key === 'Enter' && !e.shiftKey;

    if (shouldSend) {
      e.preventDefault();
      if (!isStreaming && (input.trim() || attachments.length > 0)) {
        onSubmit(undefined, undefined, sendButtonRef.current ?? composerBoxRef.current);
      }
    }
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    const remainingSlots = Math.max(0, 6 - attachments.length);
    if (remainingSlots === 0 || incoming.length > remainingSlots) {
      toast.warning('Limite de pièces jointes atteinte', {
        description: 'Tu peux joindre au maximum 6 fichiers par message.',
      });
    }

    const slice = incoming.slice(0, remainingSlots);
    const validFiles: File[] = [];
    for (const f of slice) {
      if (f.size === 0 || f.size > MAX_ATTACHMENT_BYTES) {
        toast.error('Échec du téléversement', {
          description:
            f.size === 0
              ? `${f.name} est vide.`
              : `${f.name} dépasse la limite de 10 Mo.`,
          action: {
            label: 'Réessayer',
            onClick: () => fileInputRef.current?.click(),
          },
        });
      } else {
        validFiles.push(f);
      }
    }

    if (validFiles.length === 0) return;

    const results = await Promise.allSettled(validFiles.map(readFileAsAttachment));
    const loaded: Attachment[] = [];
    const failed: File[] = [];

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        loaded.push(res.value);
      } else {
        failed.push(validFiles[idx]);
      }
    });

    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded].slice(0, 6));
    }

    if (failed.length > 0) {
      toast.error('Échec du téléversement', {
        description: `Impossible de charger ${failed[0].name}.`,
        action: {
          label: 'Réessayer',
          onClick: () => void handleFilesSelected(failed),
        },
      });
    }
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await handleFilesSelected(e.target.files);
      e.target.value = '';
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items);
    const files = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (files.length > 0) {
      await handleFilesSelected(files);
    }
  };

  const activeToolObj = STUDY_TOOLS.find((t) => t.id === studyTool) ?? null;
  const canSend =
    (input.trim().length > 0 || attachments.length > 0) && !isStreaming;

  return (
    <div ref={composerBoxRef} data-nova-composer="true" className="relative mx-auto w-full max-w-3xl space-y-2">
      <PipFlightOverlay flights={composerFlights} accentColor={accentColor} />
      {/* Plus Bar: Student Study Tools + Camera Scanner + Sheet Builder */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {onOpenCameraScanner && (
          <button
            type="button"
            onClick={(e) => {
              flyFromHeroToButton(e.currentTarget, 'Scanner', 'read');
              onOpenCameraScanner();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-2.5 text-[12px] font-medium text-[var(--primary)] transition-all duration-150 hover:scale-[1.03] hover:bg-[var(--primary)]/15 active:scale-[0.97] whitespace-nowrap shrink-0"
          >
            <CameraIcon className="size-3.5" />
            <span>Scanner</span>
          </button>
        )}
        {onOpenRevisionSheetModal && (
          <button
            type="button"
            onClick={(e) => {
              flyFromHeroToButton(e.currentTarget, 'Fiche', 'read');
              onOpenRevisionSheetModal();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-[var(--primary)]/40 hover:text-[var(--primary)] active:scale-[0.97] whitespace-nowrap shrink-0"
          >
            <FilePlus2Icon className="size-3.5" />
            <span>Créer fiche</span>
          </button>
        )}
        {STUDY_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = studyTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={(e) => {
                if (!active) {
                  flyFromHeroToButton(
                    e.currentTarget,
                    tool.label,
                    tool.id === 'exam' ? 'happy' : tool.id === 'fiche' ? 'read' : 'thinking'
                  );
                }
                onStudyToolChange(active ? null : tool.id);
                textareaRef.current?.focus();
              }}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-all duration-150 hover:scale-[1.03] active:scale-[0.97] whitespace-nowrap shrink-0',
                active
                  ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--foreground)]/20 hover:text-[var(--foreground)]'
              )}
            >
              <Icon className="size-3.5" />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </div>

      {/* Slash Command Menu */}
      {isSlashMenuOpen && filteredCommands.length > 0 && (
        <div className="absolute right-0 bottom-full left-0 z-30 mb-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]">
          <div className="border-b border-[var(--border)] px-3.5 py-2 text-[11px] font-medium text-[var(--muted-foreground)]">
            Commandes rapides
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {filteredCommands.map((cmd, idx) => (
              <button
                key={cmd.name}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSlash(cmd);
                }}
                className={cn(
                  'flex w-full items-center gap-3 px-3.5 py-2 text-left transition-colors',
                  idx === slashIndex
                    ? 'bg-[var(--accent)] text-[var(--foreground)]'
                    : 'text-[var(--foreground)] hover:bg-[var(--muted)]'
                )}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[var(--muted)] text-[var(--muted-foreground)]">
                  {cmd.icon}
                </span>
                <span className="font-mono text-[13px] font-medium">
                  /{cmd.name}
                </span>
                <span className="truncate text-[12px] text-[var(--muted-foreground)]">
                  {cmd.description}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer Box */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-composer)] transition-shadow focus-within:shadow-[var(--shadow-composer-focus)]">
        {/* Attachments preview + Quick Exercise/Photo Actions */}
        {attachments.length > 0 && (
          <div className="border-b border-[var(--border)] px-3.5 pt-3 pb-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)] pr-7 pl-2 py-1.5 text-[12px]"
                >
                  {att.mimeType.startsWith('image/') ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="size-8 rounded-md object-cover"
                    />
                  ) : (
                    <FileTextIcon className="size-4 shrink-0 text-[var(--muted-foreground)]" />
                  )}
                  <div className="min-w-0 max-w-[140px]">
                    <div className="truncate font-medium text-[var(--foreground)]">
                      {att.name}
                    </div>
                    <div className="text-[10px] text-[var(--muted-foreground)] tabular-nums">
                      {formatFileSize(att.size)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) =>
                        prev.filter((item) => item.id !== att.id)
                      )
                    }
                    className="absolute top-1.5 right-1.5 rounded-full p-0.5 text-[var(--muted-foreground)] hover:bg-[var(--background)] hover:text-[var(--foreground)]"
                    aria-label="Retirer le fichier"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--muted-foreground)] mr-1">
                Action rapide :
              </span>
              {ATTACHMENT_QUICK_ACTIONS.map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  disabled={isStreaming}
                  onClick={(e) => onSubmit(qa.prompt, qa.tool ?? null, e.currentTarget)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] active:scale-[0.97] whitespace-nowrap"
                >
                  {qa.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pinned XELUP resources bar */}
        {pinnedResources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] px-3.5 py-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary)]">
              <PinIcon className="size-3" />
              <span>Ciblé :</span>
            </span>
            {pinnedResources.map((ref) => (
              <button
                key={`${ref.kind}_${ref.id}`}
                type="button"
                onClick={() => onTogglePinnedResource(ref)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-2 py-0.5 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--primary)]/15"
                title="Retirer du ciblage"
              >
                <span className="max-w-[180px] truncate">{ref.label}</span>
                <XIcon className="size-3 opacity-70" />
              </button>
            ))}
            <button
              type="button"
              onClick={onClearPinnedResources}
              className="ml-auto text-[11px] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            >
              Tout retirer
            </button>
          </div>
        )}

        {/* Active Exam Mode Banner */}
        {studyTool === 'exam' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/[0.07] px-3.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <GraduationCapIcon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0 text-[12px]">
                <span className="font-semibold text-[var(--foreground)]">
                  Mode Examen · Rappel actif
                </span>
                <span className="hidden sm:inline text-[var(--muted-foreground)]">
                  {' '}— Nova AI te questionne pour ancrer la compréhension &amp; la mémoire.
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  label: 'Interroge-moi',
                  prompt:
                    'Interroge-moi en Mode Examen question par question sur mon thème, sans donner tout de suite la réponse, puis corrige ma compréhension.',
                },
                {
                  label: "Simulation d'épreuve",
                  prompt:
                    "Lance une simulation d'épreuve chronométrée en Mode Examen avec barème et questions pièges progressives.",
                },
                {
                  label: 'Vérifier mémorisation',
                  prompt:
                    'Teste ce que j’ai vraiment mémorisé sur ce chapitre avec 3 questions de rappel actif et des repères mnémotechniques.',
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={isStreaming}
                  onClick={(e) => onSubmit(chip.prompt, 'exam', e.currentTarget)}
                  className="rounded-lg border border-emerald-500/30 bg-[var(--card)] px-2 py-0.5 text-[11px] font-medium text-[var(--foreground)] transition-all duration-150 hover:scale-[1.03] hover:border-emerald-500/60 active:scale-[0.97]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          rows={1}
          placeholder={
            activeToolObj
              ? activeToolObj.placeholder
              : 'Pose ta question à Nova AI, analyse tes cours/devoirs ou tape / ...'
          }
          className="max-h-[200px] min-h-[48px] w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[14px] leading-relaxed text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
        />

        {/* Bottom toolbar */}
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.csv,.json,.py,.js,.ts"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] whitespace-nowrap shrink-0"
              title="Joindre une photo d'exercice, un PDF ou un cours"
            >
              <PaperclipIcon className="size-4" />
              <span className="hidden sm:inline">Photo / Cours</span>
            </button>

            {/* Voice Dictation Banner */}
            {(isListening || isTranscribing) && (
              <div className="hidden" aria-hidden="true" />
            )}

            <button
              type="button"
              disabled={isTranscribing}
              onClick={handleToggleVoice}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0',
                isListening
                  ? 'bg-[var(--destructive)]/15 text-[var(--destructive)] ring-1 ring-[var(--destructive)]/30'
                  : isTranscribing
                    ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                    : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]'
              )}
              title={
                isListening
                  ? 'Arrêter la dictée vocale'
                  : isTranscribing
                    ? 'Transcription audio en cours...'
                    : `Dicter au micro (${
                        dictateShortcut === 'ctrl_m'
                          ? 'Ctrl+M'
                          : dictateShortcut === 'ctrl_shift_v'
                            ? 'Ctrl+Maj+V'
                            : dictateShortcut === 'alt_d'
                              ? 'Alt+D'
                              : 'bouton'
                      })`
              }
              aria-label={isListening ? 'Arrêter la dictée' : 'Dicter au micro'}
            >
              {isListening ? (
                <span className="relative flex size-4 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-30" />
                  <MicOffIcon className="relative size-3.5" />
                </span>
              ) : (
                <MicIcon className={cn('size-4', isTranscribing && 'animate-pulse')} />
              )}
              <span className="hidden sm:inline tabular-nums">
                {isListening
                  ? `Écoute ${dictateSec > 0 ? `${dictateSec}s` : '...'}`
                  : isTranscribing
                    ? 'Transcription...'
                    : 'Dicter'}
              </span>
            </button>

            {/* Model selector */}
            <ModelPicker
              models={NOVA_PICKER_MODELS}
              value={modelMode}
              onChange={(id) => {
                onModelChange(id as ModelMode);
                onModelAnnounce?.(MODEL_LED_LABELS[id] ?? id.toUpperCase());
              }}
              onLockedSelect={(model) => {
                onModelAnnounce?.(MODEL_LED_LABELS[model.id] ?? model.name.toUpperCase());
                setLockedModelPrompt(model);
              }}
              openSignal={modelOpenSignal}
              onOpenChange={(isOpen) => {
                if (isOpen) setShowContextMenu(false);
              }}
            />

            {/* XELUP Cross-Resource Context Selector */}
            <div className="relative">
              {(() => {
                const enabledCount = Object.values(contextScope).filter(Boolean).length;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setShowContextMenu((prev) => !prev);
                    }}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0',
                      enabledCount > 0 || pinnedResources.length > 0
                        ? 'text-[var(--primary)] bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15'
                        : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]'
                    )}
                    title="Ressources XELUP partagées avec Nova AI"
                  >
                    <DatabaseIcon className="size-3.5" />
                    <span className="hidden sm:inline tabular-nums">
                      Contexte ({enabledCount}/5)
                    </span>
                    <span className="sm:hidden tabular-nums">{enabledCount}/5</span>
                  </button>
                );
              })()}

              {showContextMenu && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowContextMenu(false)}
                  />
                  <div className="absolute bottom-full left-0 z-30 mb-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] p-2 shadow-[var(--shadow-float)]">
                    <div className="px-2 py-1.5 text-[11.5px] font-semibold text-[var(--foreground)]">
                      Ressources reliées à Nova AI
                    </div>
                    <p className="px-2 pb-2 text-[11px] leading-snug text-[var(--muted-foreground)]">
                      Nova AI compare automatiquement ton profil académique aux modules cochés ci-dessous.
                    </p>

                    <div className="space-y-1">
                      {(
                        [
                          {
                            key: 'courses' as const,
                            label: 'Matières & Cours',
                            meta: `${scopeOverview.activeChaptersCount} chap. · ${scopeOverview.filesCount} fichier(s)`,
                          },
                          {
                            key: 'tasks' as const,
                            label: 'Tâches & Devoirs',
                            meta: `${scopeOverview.pendingTasksCount} actif(s) · ${scopeOverview.urgentTasksCount} urgent(s)`,
                          },
                          {
                            key: 'calendar' as const,
                            label: 'Emploi du temps',
                            meta: `${scopeOverview.upcomingEventsCount} créneau(x) à venir`,
                          },
                          {
                            key: 'flashcards' as const,
                            label: 'Annales & Cartes',
                            meta: `${scopeOverview.decksCount} deck(s) · ${scopeOverview.dueCardsCount} due(s)`,
                          },
                          {
                            key: 'analytics' as const,
                            label: 'Analytique & XP',
                            meta: `Score ${scopeOverview.globalScore}/100 · ${scopeOverview.streakDays} j`,
                          },
                        ] as const
                      ).map((mod) => {
                        const checked = contextScope[mod.key];
                        return (
                          <button
                            key={mod.key}
                            type="button"
                            onClick={() => onToggleContextScope(mod.key)}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                              checked
                                ? 'bg-[var(--primary)]/8 text-[var(--foreground)]'
                                : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)]'
                            )}
                          >
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium">
                                {mod.label}
                              </div>
                              <div className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                                {mod.meta}
                              </div>
                            </div>
                            <span
                              className={cn(
                                'flex size-5 shrink-0 items-center justify-center rounded-md border',
                                checked
                                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                                  : 'border-[var(--border)] bg-[var(--background)]'
                              )}
                            >
                              {checked && <CheckIcon className="size-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {scopeOverview.availableResources.length > 0 && (
                      <div className="mt-2 border-t border-[var(--border)] pt-2">
                        <div className="px-2 pb-1 text-[11px] font-semibold text-[var(--muted-foreground)]">
                          Épingler un élément précis
                        </div>
                        <div className="max-h-36 space-y-0.5 overflow-y-auto">
                          {scopeOverview.availableResources.slice(0, 14).map((resItem) => {
                            const isPinned = pinnedResources.some(
                              (p) => p.kind === resItem.kind && p.id === resItem.id
                            );
                            const kindLabel =
                              resItem.kind === 'chapter'
                                ? 'Cours'
                                : resItem.kind === 'task'
                                  ? 'Devoir'
                                  : resItem.kind === 'deck'
                                    ? 'Deck'
                                    : 'Annale';
                            return (
                              <button
                                key={`${resItem.kind}_${resItem.id}`}
                                type="button"
                                onClick={() => onTogglePinnedResource(resItem)}
                                className={cn(
                                  'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors',
                                  isPinned
                                    ? 'bg-[var(--primary)]/12 text-[var(--foreground)]'
                                    : 'hover:bg-[var(--muted)] text-[var(--foreground)]'
                                )}
                              >
                                <span className="min-w-0 flex-1 truncate">
                                  <span className="text-[11px] text-[var(--muted-foreground)]">
                                    {kindLabel} ·{' '}
                                  </span>
                                  {resItem.label}
                                </span>
                                {isPinned && (
                                  <PinIcon className="size-3 shrink-0 text-[var(--primary)]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Send / Stop button + shortcut hint */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline font-mono text-[10.5px] text-[var(--muted-foreground)] tabular-nums">
              {sendShortcut === 'ctrl_enter'
                ? 'Ctrl+↵'
                : sendShortcut === 'alt_enter'
                  ? 'Alt+↵'
                  : '↵'}
            </span>
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="flex size-8 items-center justify-center rounded-lg bg-[var(--foreground)] text-[var(--background)] transition-opacity hover:opacity-85"
                title="Arrêter la réponse"
                aria-label="Arrêter la réponse"
              >
                <SquareIcon className="size-3.5 fill-current" />
              </button>
            ) : (
              <button
                ref={sendButtonRef}
                data-nova-composer-send="true"
                type="button"
                disabled={!canSend}
                onClick={() => onSubmit(undefined, undefined, sendButtonRef.current ?? composerBoxRef.current)}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-all duration-150',
                  canSend
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] hover:scale-[1.05] hover:opacity-90 active:scale-[0.95]'
                    : 'bg-[var(--muted)] text-[var(--muted-foreground)] opacity-60 cursor-not-allowed'
                )}
                title={
                  sendShortcut === 'ctrl_enter'
                    ? 'Envoyer (Ctrl + Entrée)'
                    : sendShortcut === 'alt_enter'
                      ? 'Envoyer (Alt + Entrée)'
                      : 'Envoyer (Entrée)'
                }
                aria-label="Envoyer"
              >
                <ArrowUpIcon className="size-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Paid Model / XELUP Pro Upgrade Modal */}
      {lockedModelPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="xelup-pro-modal-title"
          onClick={() => setLockedModelPrompt(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <LockIcon className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Modèle payant · XELUP Pro
                  </div>
                  <h3
                    id="xelup-pro-modal-title"
                    className="truncate text-[16px] font-semibold text-[var(--foreground)]"
                  >
                    {lockedModelPrompt.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLockedModelPrompt(null)}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                aria-label="Fermer"
              >
                <XIcon className="size-4" />
              </button>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-[var(--muted-foreground)]">
              <strong className="font-medium text-[var(--foreground)]">
                {lockedModelPrompt.name}
              </strong>{' '}
              ({lockedModelPrompt.provider}) est réservé à l’offre{' '}
              <strong className="font-medium text-[var(--foreground)]">XELUP Pro</strong>.
              {lockedModelPrompt.description
                ? ` ${lockedModelPrompt.description}.`
                : ''}
            </p>

            <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 p-3.5 space-y-2">
              <div className="text-[12px] font-semibold text-[var(--foreground)]">
                Modèles inclus dans XELUP Pro
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px] text-[var(--muted-foreground)]">
                <span className="flex items-center gap-1.5">
                  <LockIcon className="size-3 shrink-0 opacity-60" />
                  <span>Claude Opus 5.5</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <LockIcon className="size-3 shrink-0 opacity-60" />
                  <span>Claude Sonnet 5.5</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <LockIcon className="size-3 shrink-0 opacity-60" />
                  <span>GPT-6.2 Astra &amp; Sol</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <LockIcon className="size-3 shrink-0 opacity-60" />
                  <span>Gemini 4 Carbon &amp; Hydrogen</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <LockIcon className="size-3 shrink-0 opacity-60" />
                  <span>Grok 4.7</span>
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {(lockedModelPrompt.intelligence ?? 0) >= 5 && modelMode !== 'thinking' && (
                <button
                  type="button"
                  onClick={() => {
                    onModelChange('thinking');
                    setLockedModelPrompt(null);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-[12.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                >
                  <BrainIcon className="size-3.5 text-[var(--primary)]" />
                  <span>Utiliser Nova Raisonnement (Gratuit)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLockedModelPrompt(null)}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-[12.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
              >
                Continuer avec Nova AI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
