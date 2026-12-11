export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'completed';

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface StudyTask {
  id: string;
  title: string;
  subject: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DDTHH:mm or YYYY-MM-DD
  notes: string;
  subtasks: SubTask[];
  focusMinutesLogged: number;
  targetFocusMinutes?: number | null;
  focusTargetAwarded?: boolean;
  chapterId?: string | null;
  createdAt: number;
  updatedAt: number;
  archivedAt?: number | null;
}

export interface CourseFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  textContent?: string;
  source: 'upload' | 'nova';
  createdAt: number;
}

export interface CourseChapter {
  id: string;
  subject: string;
  title: string;
  sequence: string;
  files: CourseFile[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitle: string;
  subject: string;
  durationMinutes: number;
  completedAt: number;
}

export type FocusSoundId =
  | 'zen_bell'
  | 'soft_chime'
  | 'tibetan_gong'
  | 'crystal_ping'
  | 'major_chord'
  | 'marimba_drop'
  | 'starlight'
  | 'clean_alert'
  | 'singing_bowl'
  | 'double_tone';

export interface FocusSoundOption {
  id: FocusSoundId;
  label: string;
}

export const FOCUS_SOUNDS: FocusSoundOption[] = [
  { id: 'zen_bell', label: '1. Cloche zen' },
  { id: 'soft_chime', label: '2. Carillon doux' },
  { id: 'tibetan_gong', label: '3. Gong tibétain' },
  { id: 'crystal_ping', label: '4. Éclat cristallin' },
  { id: 'major_chord', label: '5. Accord majeur' },
  { id: 'marimba_drop', label: '6. Marimba' },
  { id: 'starlight', label: '7. Arpège étoilé' },
  { id: 'clean_alert', label: '8. Signal clair' },
  { id: 'singing_bowl', label: '9. Bol chantant' },
  { id: 'double_tone', label: '10. Double tonalité' },
];

export type FlashcardType =
  | 'qa'
  | 'qcm'
  | 'true_false'
  | 'ordering'
  | 'matching'
  | 'cloze'
  | 'code_formula';

export const FLASHCARD_TYPE_LABELS: Record<FlashcardType, string> = {
  qa: 'Q&R classique',
  qcm: 'QCM',
  true_false: 'Vrai / Faux',
  ordering: 'Remise en ordre',
  matching: 'Association',
  cloze: 'Texte à trous',
  code_formula: 'Code / Formule',
};

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface MatchingPair {
  left: string;
  right: string;
}

export interface FlashcardItem {
  id: string;
  type: FlashcardType;
  prompt: string;
  answer: string;
  choices?: string[];
  correctChoiceIndex?: number;
  isTrue?: boolean;
  orderItems?: string[];
  matchingPairs?: MatchingPair[];
  codeLanguage?: string;
  trapHint?: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: number;
  lastRating?: ReviewRating;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  subject: string;
  chapterId?: string | null;
  chapterTitle?: string;
  description: string;
  source: 'manual' | 'ai' | 'community' | 'nova_artifact';
  authorLabel?: string;
  cards: FlashcardItem[];
  createdAt: number;
  updatedAt: number;
  archivedAt?: number | null;
}

export type ExamLevel =
  | 'Lycée · Baccalauréat'
  | 'Université · Licence'
  | 'Prépa / Concours';

export type ExamDifficulty =
  | 'Fondamental'
  | 'Intermédiaire'
  | 'Avancé'
  | 'Élite';

export interface StudyDocItem {
  id: string;
  title: string;
  subject: string;
  level: ExamLevel;
  year: number;
  institution: string;
  difficulty: ExamDifficulty;
  durationMinutes: number;
  summary: string;
  examSubjectContent: string;
  videoDemoContent: string;
  videoDurationLabel: string;
  solvedExercisesContent: string;
  examinerTraps: string[];
}

export type StreakGoalDays = 7 | 15 | 30;

export interface ReviewLogEntry {
  id: string;
  deckId: string;
  cardId: string;
  subject: string;
  rating: ReviewRating;
  reviewedAt: number;
}

export type ActivityKind =
  | 'focus'
  | 'task'
  | 'flashcard'
  | 'nova'
  | 'course'
  | 'scan'
  | 'exam'
  | 'fiche';

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  xp: number;
  label: string;
  subject?: string;
  createdAt: number;
}

export interface TrophyItem {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  unlocked: boolean;
  progressLabel: string;
}

export type ScheduleEventKind = 'cours' | 'revision' | 'examen' | 'devoir' | 'focus';

export interface ScheduleEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  kind: ScheduleEventKind;
  subject: string;
  chapterId?: string | null;
  taskId?: string | null;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}
