import {
  DEFAULT_STEP_COLORS,
  DEFAULT_SUBJECT_COLORS,
} from '../lib/subjectColors';

export type ModelMode = 'hydrogen' | 'thinking' | 'lite';

export type XelupSection =
  | 'dashboard'
  | 'nova'
  | 'calendar'
  | 'courses'
  | 'tasks'
  | 'flashcards'
  | 'analytics'
  | 'profile';

export type StudentLevel =
  | 'Collège'
  | 'Lycée'
  | 'BTS'
  | 'BUT'
  | 'Université'
  | 'Université (Licence / Master)'
  | 'Prépa / Concours'
  | 'Grande École / Doctorat';

export type SchoolType =
  | 'Collège'
  | 'Lycée général'
  | 'Lycée technologique'
  | 'Lycée professionnel'
  | 'Section BTS / CFA'
  | 'IUT (BUT)'
  | 'Université'
  | 'Faculté de Santé (PASS / LAS)'
  | 'CPGE / Prépa'
  | "École d'ingénieur"
  | 'École de commerce / Management'
  | 'Grande École / BTS / IUT';

export interface StudentProfile {
  firstName: string;
  lastName: string;
  email: string;
  roleLabel: string;
  timezone: string;
  bio: string;
  level: StudentLevel;
  schoolType: SchoolType;
  country: string;
  establishment: string;
  track: string;
  specializations: string[];
  mainGoal: string;
  subjects: string[];
  weeklyGoalHours: number;
  onboardingCompleted: boolean;
}

export interface NotificationPreferences {
  urgentDeadlines: boolean;
  scheduleReminders: boolean;
  flashcardsDue: boolean;
  weeklyDigest: boolean;
  productUpdates: boolean;
}

export type ChatSendShortcut = 'ctrl_enter' | 'enter' | 'alt_enter';

export type DictateShortcut = 'ctrl_m' | 'ctrl_shift_v' | 'alt_d' | 'off';

export type DashboardWidgetId =
  | 'tasks_stat'
  | 'focus_stat'
  | 'score_stat'
  | 'cards_stat'
  | 'xp_level'
  | 'quick_tools'
  | 'school_heatmap'
  | 'time_tracker'
  | 'weekly_bars'
  | 'next_reminder'
  | 'courses_decks'
  | 'subjects_nova'
  | 'tasks_gauge'
  | 'study_uptime'
  | 'focus_volume_14d'
  | 'weak_points'
  | 'live_traces'
  | 'subject_time_share';

export type DashboardWidgetSize = 'sm' | 'wide' | 'tall' | 'lg';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  size: DashboardWidgetSize;
  enabled: boolean;
}

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  category: 'Essentiel' | 'Analytique' | 'Productivité' | 'IA & Cours';
  defaultSize: DashboardWidgetSize;
  defaultEnabled: boolean;
}

export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetMeta[] = [
  {
    id: 'tasks_stat',
    title: 'Devoirs actifs',
    description: 'Compteur Kanban des devoirs en cours et terminés.',
    category: 'Essentiel',
    defaultSize: 'sm',
    defaultEnabled: true,
  },
  {
    id: 'focus_stat',
    title: 'Focus semaine',
    description: 'Minutes vérifiées en mode Focus face à votre objectif.',
    category: 'Essentiel',
    defaultSize: 'sm',
    defaultEnabled: true,
  },
  {
    id: 'score_stat',
    title: 'Score académique',
    description: 'Indice global /100 basé sur Focus, devoirs et rappel actif.',
    category: 'Essentiel',
    defaultSize: 'sm',
    defaultEnabled: true,
  },
  {
    id: 'cards_stat',
    title: 'Cartes à réviser',
    description: 'Nombre de flashcards échues dans Annales & Cartes.',
    category: 'Essentiel',
    defaultSize: 'sm',
    defaultEnabled: true,
  },
  {
    id: 'xp_level',
    title: 'Niveau & Progression XP',
    description: 'Barre de niveau gamifiée qui se remplit à chaque travail validé.',
    category: 'Productivité',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'quick_tools',
    title: 'Actions rapides d’étude',
    description: 'Lancer Scanner caméra, Pas à pas, Mode examen ou Fiche.',
    category: 'IA & Cours',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'school_heatmap',
    title: 'Heatmap scolaire (45m)',
    description: 'Carte de chaleur des cours, créneaux et focus des 5 derniers jours.',
    category: 'Analytique',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'weekly_bars',
    title: 'Analytique hebdo',
    description: 'Barres jour par jour comparant le prévu et le Focus réel.',
    category: 'Analytique',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'time_tracker',
    title: 'Time Tracker · Focus',
    description: 'Minuteur Pomodoro complet relié aux matières et devoirs.',
    category: 'Productivité',
    defaultSize: 'lg',
    defaultEnabled: true,
  },
  {
    id: 'next_reminder',
    title: 'Prochain rappel',
    description: 'Prochain créneau d’emploi du temps ou devoir urgent.',
    category: 'Productivité',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'courses_decks',
    title: 'Cours & Cartes',
    description: 'Accès direct aux chapitres et decks récents.',
    category: 'IA & Cours',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'subjects_nova',
    title: 'Matières & Nova AI',
    description: 'Coordination transversale par matière et lancement Nova AI.',
    category: 'IA & Cours',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'tasks_gauge',
    title: 'Progression devoirs',
    description: 'Jauge semi-circulaire des devoirs terminés, en cours et à faire.',
    category: 'Productivité',
    defaultSize: 'wide',
    defaultEnabled: true,
  },
  {
    id: 'study_uptime',
    title: 'Assiduité 30 jours',
    description: 'Bande d’activité sur 30 jours inspirée d’un suivi de disponibilité.',
    category: 'Analytique',
    defaultSize: 'sm',
    defaultEnabled: false,
  },
  {
    id: 'focus_volume_14d',
    title: 'Volume Focus 14 jours',
    description: 'Historique quotidien sur 14 jours et tendance hebdomadaire.',
    category: 'Analytique',
    defaultSize: 'sm',
    defaultEnabled: false,
  },
  {
    id: 'weak_points',
    title: 'Points fragiles & Retards',
    description: 'Cartes notées « À revoir » et devoirs urgents ou en retard.',
    category: 'IA & Cours',
    defaultSize: 'sm',
    defaultEnabled: false,
  },
  {
    id: 'live_traces',
    title: 'Journal d’activité en direct',
    description: 'Flux chronologique des gains XP, focus et révisions.',
    category: 'Analytique',
    defaultSize: 'wide',
    defaultEnabled: false,
  },
  {
    id: 'subject_time_share',
    title: 'Temps par matière',
    description: 'Répartition proportionnelle des heures travaillées par discipline.',
    category: 'Analytique',
    defaultSize: 'wide',
    defaultEnabled: false,
  },
];

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] =
  DASHBOARD_WIDGET_CATALOG.map((w) => ({
    id: w.id,
    size: w.defaultSize,
    enabled: w.defaultEnabled,
  }));

export interface AppSettings {
  accentColor: string;
  weekStart: 0 | 1;
  sendShortcut: ChatSendShortcut;
  dictateShortcut: DictateShortcut;
  subjectColors: Record<string, string>;
  stepColors: string[];
  notifications: NotificationPreferences;
  dashboardWidgets: DashboardWidgetConfig[];
}

export const ACCENT_PRESETS: Array<{ id: string; label: string; hex: string }> = [
  { id: '#1d7347', label: 'Forêt', hex: '#1d7347' },
  { id: '#1f4fa8', label: 'Océan', hex: '#1f4fa8' },
  { id: '#0f766e', label: 'Sarcelle', hex: '#0f766e' },
  { id: '#b1491d', label: 'Ambre', hex: '#b1491d' },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  accentColor: '#1d7347',
  weekStart: 1,
  sendShortcut: 'ctrl_enter',
  dictateShortcut: 'ctrl_m',
  subjectColors: { ...DEFAULT_SUBJECT_COLORS },
  stepColors: [...DEFAULT_STEP_COLORS],
  notifications: {
    urgentDeadlines: true,
    scheduleReminders: true,
    flashcardsDue: true,
    weeklyDigest: false,
    productUpdates: true,
  },
  dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
};

export const DEFAULT_SUBJECTS = [
  'Général',
  'Mathématiques',
  'Physique-Chimie',
  'SVT / Biologie',
  'Informatique / NSI',
  'Histoire-Géographie',
  'Philosophie',
  'Français / Littérature',
  'Économie / SES',
  'Anglais',
  'Espagnol / LV2',
];

export const HIGHER_ED_SUBJECTS = [
  'Algèbre & Analyse',
  'Probabilités & Stats',
  'Algorithmique',
  'Bases de données & Réseaux',
  'Mécanique & Thermo',
  'Électronique & Auto',
  'Biochimie & Génétique',
  'Anatomie & Santé',
  'Droit (Civil, Public, Affaires)',
  'Comptabilité & Finance',
  'Gestion & Management',
  'Marketing & Stratégie',
  'Micro & Macroéconomie',
  'Sociologie & Sciences Po',
  'Culture générale & Expression',
];

export interface AcademicTrackPreset {
  id: string;
  label: string;
  level: StudentLevel;
  schoolType: SchoolType;
  track: string;
  subjects: string[];
  specializations: string[];
}

export const ACADEMIC_TRACK_PRESETS: AcademicTrackPreset[] = [
  {
    id: 'uni_sciences',
    label: 'Licence Sciences & Ingénierie',
    level: 'Université (Licence / Master)',
    schoolType: 'Université',
    track: 'Licence Maths / Physique / Info',
    subjects: ['Algèbre & Analyse', 'Probabilités & Stats', 'Algorithmique', 'Mécanique & Thermo', 'Anglais'],
    specializations: ['Algèbre & Analyse', 'Algorithmique'],
  },
  {
    id: 'uni_sante',
    label: 'PASS / LAS · Santé',
    level: 'Université (Licence / Master)',
    schoolType: 'Faculté de Santé (PASS / LAS)',
    track: 'PASS / LAS Médecine & Santé',
    subjects: ['Anatomie & Santé', 'Biochimie & Génétique', 'SVT / Biologie', 'Physique-Chimie', 'Probabilités & Stats'],
    specializations: ['Anatomie & Santé', 'Biochimie & Génétique'],
  },
  {
    id: 'uni_droit_eco',
    label: 'Licence Droit & Éco-Gestion',
    level: 'Université (Licence / Master)',
    schoolType: 'Université',
    track: 'Licence Droit / Économie-Gestion',
    subjects: ['Droit (Civil, Public, Affaires)', 'Micro & Macroéconomie', 'Comptabilité & Finance', 'Sociologie & Sciences Po', 'Anglais'],
    specializations: ['Droit (Civil, Public, Affaires)', 'Micro & Macroéconomie'],
  },
  {
    id: 'uni_shs',
    label: 'Licence Lettres, Langues & SHS',
    level: 'Université (Licence / Master)',
    schoolType: 'Université',
    track: 'Licence Lettres / Histoire / Philo',
    subjects: ['Français / Littérature', 'Philosophie', 'Histoire-Géographie', 'Sociologie & Sciences Po', 'Anglais', 'Espagnol / LV2'],
    specializations: ['Philosophie', 'Français / Littérature'],
  },
  {
    id: 'but_info',
    label: 'BUT Informatique / RT',
    level: 'BUT',
    schoolType: 'IUT (BUT)',
    track: 'BUT Informatique',
    subjects: ['Algorithmique', 'Bases de données & Réseaux', 'Algèbre & Analyse', 'Gestion & Management', 'Anglais'],
    specializations: ['Algorithmique', 'Bases de données & Réseaux'],
  },
  {
    id: 'but_gea',
    label: 'BUT GEA / TC',
    level: 'BUT',
    schoolType: 'IUT (BUT)',
    track: 'BUT Gestion des Entreprises / TC',
    subjects: ['Comptabilité & Finance', 'Gestion & Management', 'Marketing & Stratégie', 'Droit (Civil, Public, Affaires)', 'Micro & Macroéconomie', 'Anglais'],
    specializations: ['Comptabilité & Finance', 'Marketing & Stratégie'],
  },
  {
    id: 'bts_sio',
    label: 'BTS SIO / CIEL',
    level: 'BTS',
    schoolType: 'Section BTS / CFA',
    track: 'BTS Services Informatiques (SIO)',
    subjects: ['Algorithmique', 'Bases de données & Réseaux', 'Culture générale & Expression', 'Droit (Civil, Public, Affaires)', 'Anglais'],
    specializations: ['Algorithmique', 'Bases de données & Réseaux'],
  },
  {
    id: 'bts_mco',
    label: 'BTS MCO / NDRC / CG',
    level: 'BTS',
    schoolType: 'Section BTS / CFA',
    track: 'BTS Management Commercial / Gestion',
    subjects: ['Gestion & Management', 'Marketing & Stratégie', 'Comptabilité & Finance', 'Culture générale & Expression', 'Anglais'],
    specializations: ['Gestion & Management', 'Marketing & Stratégie'],
  },
  {
    id: 'cpge_prepa',
    label: 'CPGE · MPSI / PCSI / ECG',
    level: 'Prépa / Concours',
    schoolType: 'CPGE / Prépa',
    track: 'Classe Préparatoire (CPGE)',
    subjects: ['Algèbre & Analyse', 'Mécanique & Thermo', 'Physique-Chimie', 'Algorithmique', 'Philosophie', 'Anglais'],
    specializations: ['Algèbre & Analyse', 'Mécanique & Thermo'],
  },
];

export const DEFAULT_PROFILE: StudentProfile = {
  firstName: '',
  lastName: '',
  email: '',
  roleLabel: 'Étudiant XELUP',
  timezone: 'GMT+1 · Paris / Europe',
  bio: 'Organiser mes cours, mes révisions et mes séances Focus au même rythme.',
  level: 'Lycée',
  schoolType: 'Lycée général',
  country: 'France',
  establishment: '',
  track: 'Général',
  specializations: ['Mathématiques', 'Physique-Chimie'],
  mainGoal: 'Obtenir une mention et maîtriser mes cours régulièrement',
  subjects: [
    'Mathématiques',
    'Physique-Chimie',
    'Informatique / NSI',
    'Philosophie',
    'Histoire-Géographie',
    'Anglais',
  ],
  weeklyGoalHours: 10,
  onboardingCompleted: false,
};

export type StudyToolId =
  | 'explain'
  | 'solve_steps'
  | 'exam'
  | 'fiche'
  | 'quiz'
  | 'flashcards'
  | 'essay'
  | 'summary';

export type ArtifactKind = 'text' | 'code' | 'sheet';

export interface ArtifactVersion {
  id: string;
  title: string;
  kind: ArtifactKind;
  content: string;
  language?: string;
  createdAt: number;
}

export interface ArtifactItem {
  id: string;
  title: string;
  kind: ArtifactKind;
  content: string;
  language?: string;
  versions: ArtifactVersion[];
  updatedAt: number;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export type MessageVote = 'up' | 'down' | null;

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thought?: string;
  attachments?: Attachment[];
  artifactId?: string;
  artifactTitle?: string;
  artifactKind?: ArtifactKind;
  studyTool?: StudyToolId;
  sources?: GroundingSource[];
  createdTasks?: Array<{
    id: string;
    title: string;
    subject: string;
    priority: 'high' | 'medium' | 'low';
    dueDate: string;
  }>;
  createdAt: number;
  vote?: MessageVote;
  isError?: boolean;
  isInterrupted?: boolean;
  interruptionReason?: string;
  archived?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  subject: string;
  modelMode: ModelMode;
  messages: ChatMessage[];
  artifacts: Record<string, ArtifactItem>;
  createdAt: number;
  updatedAt: number;
  archivedAt?: number | null;
}

export interface ModelOption {
  id: ModelMode;
  name: string;
  shortName: string;
  description: string;
  badge: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'hydrogen',
    name: 'Nova · Équilibré',
    shortName: 'Nova Équilibré',
    description: 'Idéal au quotidien : explications claires, exercices et fiches.',
    badge: 'Polyvalent',
  },
  {
    id: 'thinking',
    name: 'Nova · Raisonnement',
    shortName: 'Nova Raisonnement',
    description: 'Réflexion approfondie pour maths avancées, physique et démonstrations.',
    badge: 'Approfondi',
  },
  {
    id: 'lite',
    name: 'Nova · Flash',
    shortName: 'Nova Flash',
    description: 'Réponses ultra-rapides pour définitions, quiz express et vérifications.',
    badge: 'Rapide',
  },
];
