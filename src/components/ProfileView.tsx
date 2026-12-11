import {
  BellIcon,
  CheckIcon,
  CompassIcon,
  KeyboardIcon,
  LayoutGridIcon,
  MicIcon,
  MoonIcon,
  PaletteIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SparklesIcon,
  SunIcon,
  UserRoundIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  DEFAULT_STEP_COLORS,
  getSubjectColor,
  SUBJECT_COLOR_PRESETS,
} from '../lib/subjectColors';
import { cn } from '../lib/utils';
import {
  ACADEMIC_TRACK_PRESETS,
  ACCENT_PRESETS,
  DASHBOARD_WIDGET_CATALOG,
  DEFAULT_DASHBOARD_WIDGETS,
  DEFAULT_SUBJECTS,
  HIGHER_ED_SUBJECTS,
  type AcademicTrackPreset,
  type AppSettings,
  type ChatSendShortcut,
  type DashboardWidgetSize,
  type DictateShortcut,
  type NotificationPreferences,
  type SchoolType,
  type StudentLevel,
  type StudentProfile,
} from '../types/chat';
import type {
  CourseChapter,
  FlashcardDeck,
  FocusSession,
  StudyTask,
} from '../types/xelup';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

const LEVELS: StudentLevel[] = [
  'Collège',
  'Lycée',
  'BTS',
  'BUT',
  'Université (Licence / Master)',
  'Prépa / Concours',
  'Grande École / Doctorat',
];

const SCHOOL_TYPES: SchoolType[] = [
  'Collège',
  'Lycée général',
  'Lycée technologique',
  'Lycée professionnel',
  'Section BTS / CFA',
  'IUT (BUT)',
  'Université',
  'Faculté de Santé (PASS / LAS)',
  'CPGE / Prépa',
  "École d'ingénieur",
  'École de commerce / Management',
];

const COUNTRIES = [
  'France',
  'Belgique',
  'Suisse',
  'Canada',
  'Maroc',
  'Sénégal',
  'Tunisie',
  'Autre',
];

const TIMEZONES = [
  'GMT+1 · Paris / Europe',
  'GMT+0 · Londres / Casablanca',
  'GMT−5 · Montréal / New York',
  'GMT+2 · Bruxelles / Genève',
];

const GOAL_PRESETS = [
  'Obtenir une mention et maîtriser mes cours régulièrement',
  'Réussir mes partiels ou concours sélectifs',
  'Combler mes lacunes dans mes matières prioritaires',
  'Améliorer mon organisation et arrêter la procrastination',
];

type SettingsTab = 'profile' | 'notify' | 'appearance' | 'commands' | 'widgets';

const TABS: Array<{ id: SettingsTab; label: string; icon: LucideIcon }> = [
  { id: 'profile', label: 'Profil & Parcours', icon: UserRoundIcon },
  { id: 'notify', label: 'Notifications', icon: BellIcon },
  { id: 'appearance', label: 'Apparence', icon: PaletteIcon },
  { id: 'commands', label: 'Commandes & MàJ', icon: KeyboardIcon },
  { id: 'widgets', label: 'Widgets', icon: LayoutGridIcon },
];

const SHORTCUT_OPTIONS: Array<{
  id: ChatSendShortcut;
  title: string;
  kbd: string;
  desc: string;
}> = [
  {
    id: 'ctrl_enter',
    title: 'Ctrl + Entrée (⌘ + Entrée)',
    kbd: 'Ctrl + ↵',
    desc: 'Recommandé : Entrée ajoute un saut de ligne, Ctrl+Entrée envoie le message.',
  },
  {
    id: 'enter',
    title: 'Entrée simple',
    kbd: '↵',
    desc: 'Entrée envoie immédiatement ; Maj+Entrée ajoute un saut de ligne.',
  },
  {
    id: 'alt_enter',
    title: 'Alt + Entrée',
    kbd: 'Alt + ↵',
    desc: 'Entrée ajoute un saut de ligne ; Alt+Entrée lance l’envoi.',
  },
];

const DICTATE_SHORTCUT_OPTIONS: Array<{
  id: DictateShortcut;
  title: string;
  kbd: string;
  desc: string;
}> = [
  {
    id: 'ctrl_m',
    title: 'Ctrl + M (⌘ + M)',
    kbd: 'Ctrl + M',
    desc: 'Recommandé : démarre ou arrête immédiatement la dictée vocale dans Nova AI.',
  },
  {
    id: 'ctrl_shift_v',
    title: 'Ctrl + Maj + V',
    kbd: 'Ctrl + ⇧ + V',
    desc: 'Active ou coupe le micro sans interférer avec les raccourcis du navigateur.',
  },
  {
    id: 'alt_d',
    title: 'Alt + D',
    kbd: 'Alt + D',
    desc: 'Raccourci rapide à une main pour dicter une question ou une consigne.',
  },
  {
    id: 'off',
    title: 'Désactivé',
    kbd: '—',
    desc: 'Utiliser uniquement le bouton « Dicter » du compositeur.',
  },
];

const WIDGET_SIZE_LABELS: Array<{ id: DashboardWidgetSize; label: string }> = [
  { id: 'sm', label: 'Compact' },
  { id: 'wide', label: 'Large' },
  { id: 'tall', label: 'Haut' },
  { id: 'lg', label: 'Grand' },
];

const NOTIFICATION_SWITCHES: Array<{
  key: keyof NotificationPreferences;
  title: string;
  desc: string;
}> = [
  {
    key: 'urgentDeadlines',
    title: 'Échéances de devoirs (< 24 h)',
    desc: 'Alerte prioritaire lorsqu’un devoir du tableau Kanban approche ou est en retard.',
  },
  {
    key: 'scheduleReminders',
    title: "Rappels d'emploi du temps",
    desc: 'Rappels pour vos prochains cours, révisions et examens planifiés.',
  },
  {
    key: 'flashcardsDue',
    title: 'Cartes mémoires à réviser',
    desc: 'Notification quand des flashcards atteignent leur date de répétition espacée.',
  },
  {
    key: 'weeklyDigest',
    title: 'Résumé hebdomadaire',
    desc: 'Synthèse de vos minutes Focus, devoirs terminés et progression chaque semaine.',
  },
  {
    key: 'productUpdates',
    title: 'Mises à jour Nova AI & XELUP',
    desc: 'Nouvelles fonctionnalités et améliorations de l’espace étudiant.',
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface ProfileViewProps {
  profile: StudentProfile;
  theme: 'light' | 'dark';
  settings: AppSettings;
  chapters?: CourseChapter[];
  tasks?: StudyTask[];
  decks?: FlashcardDeck[];
  focusSessions?: FocusSession[];
  appVersion?: string;
  hasUpdateAvailable?: boolean;
  checkingUpdates?: boolean;
  onCheckForUpdates?: () => void;
  onSaveProfile: (updated: StudentProfile) => void;
  onChangeTheme: (theme: 'light' | 'dark') => void;
  onUpdateSettings: (updated: AppSettings) => void;
  onReturnToNova: () => void;
  onAnalyzeProfileWithNova?: () => void;
}

function ToggleSwitch({
  on,
  label,
  desc,
  onToggle,
}: {
  on: boolean;
  label: string;
  desc: string;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <li className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-[14.5px] font-medium">
          {label}
        </label>
        <p className="mt-0.5 text-[13px] text-[var(--muted-foreground)]">{desc}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on}
        onClick={onToggle}
        className={`fy-focus relative h-[30px] w-[52px] flex-none rounded-full transition-colors duration-300 ${
          on ? 'bg-[var(--fy-700)]' : 'bg-[var(--muted)] shadow-[inset_0_0_0_1.5px_var(--border)]'
        }`}
      >
        <motion.span
          aria-hidden="true"
          animate={{ x: on ? 24 : 3 }}
          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
          className={`absolute left-0 top-[3px] h-6 w-6 rounded-full shadow-sm ${
            on ? 'bg-white' : 'bg-[var(--card)]'
          }`}
        />
      </button>
    </li>
  );
}

export function ProfileView({
  profile,
  theme,
  settings,
  chapters = [],
  tasks = [],
  decks = [],
  focusSessions = [],
  appVersion = '1.5.0',
  hasUpdateAvailable = false,
  checkingUpdates = false,
  onCheckForUpdates,
  onSaveProfile,
  onChangeTheme,
  onUpdateSettings,
  onReturnToNova,
  onAnalyzeProfileWithNova,
}: ProfileViewProps) {
  const [tab, setTab] = useState<SettingsTab>('profile');

  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName ?? '');
  const [email, setEmail] = useState(profile.email ?? '');
  const [roleLabel, setRoleLabel] = useState(profile.roleLabel ?? 'Étudiant XELUP');
  const [timezone, setTimezone] = useState(profile.timezone ?? TIMEZONES[0]);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [level, setLevel] = useState<StudentLevel>(
    profile.level === 'Université' ? 'Université (Licence / Master)' : profile.level
  );
  const [schoolType, setSchoolType] = useState<SchoolType>(
    profile.schoolType ?? 'Lycée général'
  );
  const [country, setCountry] = useState(profile.country ?? 'France');
  const [establishment, setEstablishment] = useState(profile.establishment ?? '');
  const [track, setTrack] = useState(profile.track);
  const [specializations, setSpecializations] = useState<string[]>(
    profile.specializations ?? []
  );
  const [mainGoal, setMainGoal] = useState(
    profile.mainGoal ?? 'Obtenir une mention et maîtriser mes cours régulièrement'
  );
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(profile.weeklyGoalHours);
  const [subjects, setSubjects] = useState<string[]>(profile.subjects);
  const [customSubject, setCustomSubject] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const secondarySubjects = Array.from(
    new Set([...DEFAULT_SUBJECTS.filter((s) => s !== 'Général')])
  );
  const higherSubjects = Array.from(
    new Set([
      ...HIGHER_ED_SUBJECTS,
      ...subjects.filter(
        (s) => !DEFAULT_SUBJECTS.includes(s) && !HIGHER_ED_SUBJECTS.includes(s)
      ),
    ])
  );

  const applyTrackPreset = (preset: AcademicTrackPreset) => {
    setLevel(preset.level);
    setSchoolType(preset.schoolType);
    setTrack(preset.track);
    setSubjects((prev) => Array.from(new Set([...preset.subjects, ...prev.filter((s) => prev.includes(s) && preset.subjects.includes(s))])));
    setSubjects(preset.subjects);
    setSpecializations(preset.specializations);
    toast.success(`Parcours « ${preset.label} » appliqué`, {
      description: 'Matières et spécialités du supérieur pré-configurées.',
    });
  };

  const initials = useMemo(() => {
    const full = `${firstName} ${lastName}`.trim() || 'XELUP';
    return full
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }, [firstName, lastName]);

  const toggleSubject = (subj: string) => {
    setSubjects((prev) => {
      if (prev.includes(subj)) {
        if (prev.length <= 1) return prev;
        setSpecializations((sp) => sp.filter((item) => item !== subj));
        return prev.filter((s) => s !== subj);
      }
      return [...prev, subj];
    });
  };

  const toggleSpecialization = (subj: string) => {
    setSpecializations((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  };

  const handleAddCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!subjects.includes(trimmed)) {
      setSubjects((prev) => [...prev, trimmed]);
    }
    setCustomSubject('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      setEmailErr('Adresse e-mail invalide.');
      return;
    }
    setEmailErr('');

    onSaveProfile({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: trimmedEmail,
      roleLabel: roleLabel.trim() || 'Étudiant XELUP',
      timezone,
      bio: bio.trim(),
      level,
      schoolType,
      country: country.trim() || 'France',
      establishment: establishment.trim(),
      track: track.trim() || 'Général',
      specializations: specializations.filter((s) => subjects.includes(s)),
      mainGoal:
        mainGoal.trim() || 'Obtenir une mention et maîtriser mes cours régulièrement',
      subjects,
      weeklyGoalHours: Math.max(1, Math.min(80, Number(weeklyGoalHours) || 10)),
      onboardingCompleted: true,
    });
    setSavedNotice(true);
    toast.success('Paramètres et profil enregistrés', {
      description: 'Ton espace et Nova AI sont synchronisés.',
    });
    setTimeout(() => setSavedNotice(false), 2400);
  };

  const alignmentStats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86_400_000;
    const weeklyFocusMinutes = focusSessions
      .filter((s) => s.completedAt >= weekAgo)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const goalMinutes = Math.max(1, weeklyGoalHours) * 60;
    const goalProgressPct = Math.min(
      100,
      Math.round((weeklyFocusMinutes / goalMinutes) * 100)
    );

    const activeChapters = chapters.filter((c) => c.deletedAt === null);
    const coveredSubjects = new Set<string>([
      ...activeChapters.map((c) => c.subject),
      ...tasks.map((t) => t.subject),
      ...decks.map((d) => d.subject),
      ...focusSessions.map((s) => s.subject),
    ]);
    const uncoveredSubjects = subjects.filter((s) => !coveredSubjects.has(s));

    return {
      weeklyFocusMinutes,
      goalProgressPct,
      coveredCount: subjects.length - uncoveredSubjects.length,
      uncoveredSubjects,
    };
  }, [chapters, decks, focusSessions, subjects, tasks, weeklyGoalHours]);

  const inputCls =
    'mt-1.5 h-11 w-full rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--muted)] px-3.5 text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none transition-[border-color,box-shadow] focus:border-[var(--fy-600)]';

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 pb-24 md:px-8 md:py-7">
      <div className="mx-auto max-w-[1080px] space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--foreground)] sm:text-[34px]">
              Paramètres &amp; Profil
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--muted-foreground)]">
              Profil étudiant, notifications, apparence, raccourcis d&apos;envoi, mises à jour et widgets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onAnalyzeProfileWithNova && (
              <button
                type="button"
                onClick={onAnalyzeProfileWithNova}
                className="fy-primary fy-focus inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium"
              >
                <CompassIcon className="size-4" />
                <span>Comparer avec Nova AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToNova}
              className="fy-ghost fy-focus inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium"
            >
              <SparklesIcon className="size-4 text-[var(--fy-text)]" />
              <span>Ouvrir Nova AI</span>
            </button>
          </div>
        </div>

        {/* Fernly 2-column Settings Layout */}
        <div className="fy-set">
          {/* Left Tab Switcher */}
          <div className="rounded-[20px] bg-[var(--card)] p-2 shadow-[var(--fy-shadow)]">
            <div role="tablist" aria-label="Sections des paramètres" className="grid grid-cols-2 gap-1 sm:grid-cols-5 md:grid-cols-1">
              {TABS.map((t) => {
                const on = t.id === tab;
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setTab(t.id)}
                    className={`fy-focus-in relative flex h-11 min-w-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-3 text-[13.5px] font-medium transition-colors md:justify-start md:px-4 ${
                      on
                        ? 'text-[#f2f8f4]'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {on && (
                      <motion.span
                        layoutId="fy-settings-pill"
                        className="fy-primary absolute inset-0 rounded-full"
                        transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                      />
                    )}
                    <Icon className="relative size-4 shrink-0 hidden sm:block" strokeWidth={1.9} />
                    <span className="relative truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Settings Card */}
          <div className="min-w-0 rounded-[20px] bg-[var(--card)] p-5 shadow-[var(--fy-shadow)] sm:p-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
                transition={{ duration: 0.3 }}
              >
                {tab === 'profile' ? (
                  <form noValidate onSubmit={handleSubmit} className="space-y-6">
                    {/* Avatar + Identity Headline */}
                    <div className="flex items-center gap-4">
                      <span
                        aria-hidden="true"
                        className="grid size-16 flex-none place-items-center rounded-full bg-[#f4c9b4] text-[20px] font-semibold text-[#131a15]"
                      >
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[19px] font-semibold tracking-[-0.02em]">
                          Profil étudiant
                        </h2>
                        <p className="mt-0.5 text-[13.5px] text-[var(--muted-foreground)]">
                          Ces informations personnalisent ton tableau de bord et les conseils de Nova AI.
                        </p>
                      </div>
                    </div>

                    {/* Alignment Summary */}
                    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4 sm:grid-cols-3">
                      <div>
                        <div className="text-[11.5px] text-[var(--muted-foreground)]">
                          Rythme hebdo (7j)
                        </div>
                        <div className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums">
                          {Math.round((alignmentStats.weeklyFocusMinutes / 60) * 10) / 10} h /{' '}
                          {weeklyGoalHours} h
                        </div>
                      </div>
                      <div>
                        <div className="text-[11.5px] text-[var(--muted-foreground)]">
                          Matières actives
                        </div>
                        <div className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums">
                          {alignmentStats.coveredCount} / {subjects.length}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11.5px] text-[var(--muted-foreground)]">
                          Référentiel
                        </div>
                        <div className="mt-0.5 truncate text-[14px] font-semibold">
                          {level} · {country}
                        </div>
                      </div>
                    </div>

                    {/* Fernly Profile Fields + XELUP fields */}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Prénom
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Ex : Samira"
                          className={inputCls}
                        />
                      </label>
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Nom
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Ex : Benali"
                          className={inputCls}
                        />
                      </label>
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        E-mail
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setEmailErr('');
                          }}
                          placeholder="etudiant@xelup.app"
                          className={inputCls}
                        />
                        {emailErr && (
                          <span className="mt-1 block text-[12px] text-[var(--fy-rose)]">
                            {emailErr}
                          </span>
                        )}
                      </label>
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Rôle / Statut
                        <input
                          type="text"
                          value={roleLabel}
                          onChange={(e) => setRoleLabel(e.target.value)}
                          placeholder="Ex : Élève de Terminale"
                          className={inputCls}
                        />
                      </label>
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Fuseau horaire
                        <select
                          value={timezone}
                          onChange={(e) => setTimezone(e.target.value)}
                          className={inputCls}
                        >
                          {TIMEZONES.map((z) => (
                            <option key={z} value={z}>
                              {z}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Établissement (optionnel)
                        <input
                          type="text"
                          value={establishment}
                          onChange={(e) => setEstablishment(e.target.value)}
                          placeholder="Ex : Lycée Henri-IV"
                          className={inputCls}
                        />
                      </label>
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)] sm:col-span-2">
                        Bio
                        <textarea
                          rows={2}
                          maxLength={200}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Décris ton rythme d'étude ou tes objectifs..."
                          className={`${inputCls} h-auto resize-none py-3`}
                        />
                      </label>
                    </div>

                    {/* Academic Level */}
                    <div>
                      <span className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Niveau d&apos;études (Secondaire &amp; Supérieur)
                      </span>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {LEVELS.map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setLevel(lvl)}
                            className={cn(
                              'h-9 rounded-xl border px-3 text-[12.5px] font-medium transition-all duration-150 hover:scale-[1.02] active:scale-[0.98]',
                              level === lvl
                                ? 'border-[var(--fy-600)] bg-[var(--fy-soft)] text-[var(--fy-text)] font-semibold'
                                : 'border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                            )}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Higher-Ed & University Specializations Quick Presets */}
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[13px] font-semibold text-[var(--foreground)]">
                            Spécialités &amp; Parcours du Supérieur (BTS · BUT · Université · Prépa)
                          </span>
                          <p className="mt-0.5 text-[11.5px] text-[var(--muted-foreground)]">
                            Pré-remplit ta filière, ton établissement et les matières correspondantes en un clic.
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {ACADEMIC_TRACK_PRESETS.map((preset) => {
                          const selected = track === preset.track;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyTrackPreset(preset)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-all duration-150 hover:scale-[1.02]',
                                selected
                                  ? 'border-[var(--fy-600)] bg-[var(--fy-700)] text-white'
                                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-[var(--primary)]/50'
                              )}
                            >
                              <span>{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* School type, country, track, goal */}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Type d&apos;établissement
                        <select
                          value={schoolType}
                          onChange={(e) => setSchoolType(e.target.value as SchoolType)}
                          className={inputCls}
                        >
                          {SCHOOL_TYPES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Pays / Programme
                        <select
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className={inputCls}
                        >
                          {COUNTRIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                        Filière / Classe
                        <input
                          type="text"
                          value={track}
                          onChange={(e) => setTrack(e.target.value)}
                          placeholder="Ex : Terminale Maths / Physique"
                          className={inputCls}
                        />
                      </label>

                      <div>
                        <span className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                          Objectif hebdomadaire :{' '}
                          <strong className="font-mono text-[var(--foreground)]">
                            {weeklyGoalHours} h / sem.
                          </strong>
                        </span>
                        <input
                          type="range"
                          min={2}
                          max={40}
                          value={weeklyGoalHours}
                          onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
                          className="mt-4 w-full accent-[var(--fy-700)]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                          Objectif académique principal
                          <input
                            type="text"
                            value={mainGoal}
                            onChange={(e) => setMainGoal(e.target.value)}
                            className={inputCls}
                          />
                        </label>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {GOAL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setMainGoal(preset)}
                              className={cn(
                                'rounded-full border px-2.5 py-1 text-[11px] transition-colors',
                                mainGoal === preset
                                  ? 'border-[var(--fy-600)] bg-[var(--fy-soft)] text-[var(--fy-text)]'
                                  : 'border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                              )}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Subjects & Specializations */}
                    <div className="space-y-4">
                      <div>
                        <span className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                          Matières générales &amp; tronc commun
                        </span>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {secondarySubjects.map((subj) => {
                            const active = subjects.includes(subj);
                            return (
                              <button
                                key={subj}
                                type="button"
                                onClick={() => toggleSubject(subj)}
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-all duration-150 hover:scale-[1.02]',
                                  active
                                    ? 'border-[var(--fy-600)] bg-[var(--fy-soft)] text-[var(--fy-text)]'
                                    : 'border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                                )}
                              >
                                <SubjectIcon subject={subj} subjectColors={settings.subjectColors} />
                                <span>{subj}</span>
                                {active ? (
                                  <CheckIcon className="size-3.5" />
                                ) : (
                                  <PlusIcon className="size-3.5 opacity-60" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[13px] font-medium text-[var(--muted-foreground)]">
                          Matières du supérieur (BTS · BUT · Université · Santé · Prépa)
                        </span>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {higherSubjects.map((subj) => {
                            const active = subjects.includes(subj);
                            return (
                              <button
                                key={subj}
                                type="button"
                                onClick={() => toggleSubject(subj)}
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-all duration-150 hover:scale-[1.02]',
                                  active
                                    ? 'border-[var(--fy-600)] bg-[var(--fy-soft)] text-[var(--fy-text)]'
                                    : 'border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                                )}
                              >
                                <SubjectIcon subject={subj} subjectColors={settings.subjectColors} />
                                <span>{subj}</span>
                                {active ? (
                                  <CheckIcon className="size-3.5" />
                                ) : (
                                  <PlusIcon className="size-3.5 opacity-60" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customSubject}
                          onChange={(e) => setCustomSubject(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomSubject();
                            }
                          }}
                          placeholder="Ajouter une matière (ex : Génie civil, Pharmacologie...)"
                          className="h-10 flex-1 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3 text-[13px]"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomSubject}
                          className="fy-chip h-10 rounded-xl px-4 text-[13px] font-medium"
                        >
                          Ajouter
                        </button>
                      </div>

                      <div>
                        <span className="block text-[12px] font-medium text-[var(--muted-foreground)]">
                          Spécialités prioritaires (mises en avant par Nova AI)
                        </span>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {subjects.map((subj) => {
                            const isSpec = specializations.includes(subj);
                            return (
                              <button
                                key={subj}
                                type="button"
                                onClick={() => toggleSpecialization(subj)}
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-all duration-150 hover:scale-[1.02]',
                                  isSpec
                                    ? 'border-[var(--fy-600)] bg-[var(--fy-700)] text-white'
                                    : 'border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)]'
                                )}
                              >
                                <SubjectIcon
                                  subject={subj}
                                  subjectColors={settings.subjectColors}
                                  colored={!isSpec}
                                />
                                <span>{subj}</span>
                                {isSpec && <XIcon className="size-3" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
                      {savedNotice && (
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--fy-text)]">
                          <CheckIcon className="size-4" /> Enregistré
                        </span>
                      )}
                      <button
                        type="submit"
                        className="fy-primary fy-focus h-11 rounded-full px-6 text-[14.5px] font-medium"
                      >
                        Enregistrer les modifications
                      </button>
                    </div>
                  </form>
                ) : tab === 'notify' ? (
                  <div>
                    <h2 className="text-[19px] font-semibold tracking-[-0.02em]">
                      Notifications
                    </h2>
                    <p className="mt-0.5 text-[13.5px] text-[var(--muted-foreground)]">
                      Choisis les alertes affichées dans ton centre de notifications XELUP.
                    </p>
                    <ul className="mt-4 divide-y divide-[var(--border)]">
                      {NOTIFICATION_SWITCHES.map((sw) => {
                        const on = settings.notifications[sw.key];
                        return (
                          <ToggleSwitch
                            key={sw.key}
                            on={on}
                            label={sw.title}
                            desc={sw.desc}
                            onToggle={() => {
                              const nextVal = !on;
                              onUpdateSettings({
                                ...settings,
                                notifications: {
                                  ...settings.notifications,
                                  [sw.key]: nextVal,
                                },
                              });
                              toast.info(`${sw.title} ${nextVal ? 'activée' : 'désactivée'}`);
                            }}
                          />
                        );
                      })}
                    </ul>
                  </div>
                ) : tab === 'appearance' ? (
                  <div className="grid gap-7">
                    <div>
                      <h2 className="text-[19px] font-semibold tracking-[-0.02em]">
                        Apparence
                      </h2>
                      <p className="mt-0.5 text-[13.5px] text-[var(--muted-foreground)]">
                        Le thème, la couleur d&apos;accent et le début de semaine s&apos;appliquent à tout XELUP.
                      </p>
                    </div>

                    {/* Theme Light / Dark stored here */}
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                        Thème de l&apos;interface
                      </p>
                      <div role="radiogroup" aria-label="Thème" className="mt-3 flex flex-wrap gap-2.5">
                        {(
                          [
                            { id: 'light', label: 'Mode clair', icon: SunIcon },
                            { id: 'dark', label: 'Mode sombre', icon: MoonIcon },
                          ] as const
                        ).map((opt) => {
                          const on = theme === opt.id;
                          const Icon = opt.icon;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => onChangeTheme(opt.id)}
                              className={`fy-focus inline-flex h-11 items-center gap-2.5 rounded-full pl-2 pr-4 text-[14px] font-medium transition-all ${
                                on
                                  ? 'bg-[var(--fy-soft)] text-[var(--foreground)] shadow-[inset_0_0_0_2px_var(--fy-600)]'
                                  : 'bg-[var(--muted)] text-[var(--muted-foreground)] shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              <span
                                className={`grid h-7 w-7 place-items-center rounded-full ${
                                  on ? 'fy-primary' : 'bg-[var(--card)]'
                                }`}
                              >
                                <Icon className="size-4" />
                              </span>
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Accent Swatches */}
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                        Couleur d&apos;accent
                      </p>
                      <div role="radiogroup" aria-label="Couleur d'accent" className="mt-3 flex flex-wrap gap-2.5">
                        {ACCENT_PRESETS.map((acc) => {
                          const on = settings.accentColor.toLowerCase() === acc.hex.toLowerCase();
                          return (
                            <button
                              key={acc.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => {
                                onUpdateSettings({ ...settings, accentColor: acc.hex });
                                toast.success(`Accent « ${acc.label} » appliqué`);
                              }}
                              className={`fy-focus inline-flex h-11 items-center gap-2.5 rounded-full pl-2 pr-4 text-[14px] font-medium transition-all ${
                                on
                                  ? 'bg-[var(--fy-soft)] text-[var(--foreground)] shadow-[inset_0_0_0_2px_var(--fy-600)]'
                                  : 'bg-[var(--muted)] text-[var(--muted-foreground)] shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              <span
                                className="grid h-7 w-7 place-items-center rounded-full text-white"
                                style={{ background: acc.hex }}
                              >
                                {on && <CheckIcon className="size-4" strokeWidth={2.5} />}
                              </span>
                              {acc.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Week Start (Sunday vs Monday) */}
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                        Début de la semaine (Calendrier &amp; Analytique)
                      </p>
                      <div role="radiogroup" aria-label="Début de semaine" className="mt-3 flex flex-wrap gap-2.5">
                        {(
                          [
                            { id: 0 as const, label: 'Dimanche' },
                            { id: 1 as const, label: 'Lundi' },
                          ]
                        ).map((opt) => {
                          const on = settings.weekStart === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => {
                                onUpdateSettings({ ...settings, weekStart: opt.id });
                                toast.info(`La semaine commence le ${opt.label}`);
                              }}
                              className={`fy-focus inline-flex h-11 items-center rounded-full px-5 text-[14px] font-medium transition-all ${
                                on
                                  ? 'bg-[var(--fy-soft)] text-[var(--foreground)] shadow-[inset_0_0_0_2px_var(--fy-600)]'
                                  : 'bg-[var(--muted)] text-[var(--muted-foreground)] shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Subject Color Coding */}
                    <div className="border-t border-[var(--border)] pt-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                            Couleurs par matière (Cours, Annales, Cartes &amp; Dashboard)
                          </p>
                          <p className="mt-0.5 text-[12px] text-[var(--muted-foreground)]">
                            Attribue une couleur distinctive à chaque matière pour les repérer en un coup d&apos;œil.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ ...settings, subjectColors: {} });
                            toast.info('Couleurs des matières réinitialisées');
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[11.5px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        >
                          <RotateCcwIcon className="size-3" />
                          <span>Par défaut</span>
                        </button>
                      </div>

                      <div className="mt-3 space-y-2.5">
                        {subjects.map((subj) => {
                          const currentHex = getSubjectColor(
                            subj,
                            settings.subjectColors
                          );
                          return (
                            <div
                              key={subj}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 px-3.5 py-2.5"
                            >
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="size-3 rounded-full shrink-0"
                                  style={{ backgroundColor: currentHex }}
                                />
                                <SubjectIcon
                                  subject={subj}
                                  subjectColors={settings.subjectColors}
                                />
                                <span className="text-[13px] font-medium text-[var(--foreground)]">
                                  {subj}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {SUBJECT_COLOR_PRESETS.map((preset) => {
                                  const selected =
                                    currentHex.toLowerCase() ===
                                    preset.hex.toLowerCase();
                                  return (
                                    <button
                                      key={preset.hex}
                                      type="button"
                                      title={preset.label}
                                      aria-label={`${subj} : ${preset.label}`}
                                      onClick={() =>
                                        onUpdateSettings({
                                          ...settings,
                                          subjectColors: {
                                            ...(settings.subjectColors ?? {}),
                                            [subj]: preset.hex,
                                          },
                                        })
                                      }
                                      className={cn(
                                        'flex size-6 items-center justify-center rounded-full border transition-transform hover:scale-110',
                                        selected
                                          ? 'border-[var(--foreground)] ring-2 ring-[var(--foreground)]/25'
                                          : 'border-transparent'
                                      )}
                                      style={{ backgroundColor: preset.hex }}
                                    >
                                      {selected && (
                                        <CheckIcon className="size-3 text-white" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Step-by-Step Colors */}
                    <div className="border-t border-[var(--border)] pt-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                            Couleurs « Pas à pas » (Étapes de résolution)
                          </p>
                          <p className="mt-0.5 text-[12px] text-[var(--muted-foreground)]">
                            Distingue visuellement chaque étape numérotée dans les corrigés et fiches.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSettings({
                              ...settings,
                              stepColors: DEFAULT_STEP_COLORS,
                            });
                            toast.info('Couleurs Pas à pas réinitialisées');
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[11.5px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        >
                          <RotateCcwIcon className="size-3" />
                          <span>Par défaut</span>
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {[0, 1, 2, 3].map((stepIdx) => {
                          const activeStepColors =
                            settings.stepColors && settings.stepColors.length >= 4
                              ? settings.stepColors
                              : DEFAULT_STEP_COLORS;
                          const currentHex =
                            activeStepColors[stepIdx] ??
                            DEFAULT_STEP_COLORS[stepIdx];
                          return (
                            <div
                              key={stepIdx}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-2.5"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex size-6 items-center justify-center rounded-md text-[11.5px] font-bold text-white tabular-nums"
                                  style={{ backgroundColor: currentHex }}
                                >
                                  {stepIdx + 1}
                                </span>
                                <span className="text-[12.5px] font-medium text-[var(--foreground)]">
                                  Étape {stepIdx + 1}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                {SUBJECT_COLOR_PRESETS.slice(0, 7).map((preset) => {
                                  const selected =
                                    currentHex.toLowerCase() ===
                                    preset.hex.toLowerCase();
                                  return (
                                    <button
                                      key={preset.hex}
                                      type="button"
                                      title={preset.label}
                                      onClick={() => {
                                        const next = [...activeStepColors];
                                        next[stepIdx] = preset.hex;
                                        onUpdateSettings({
                                          ...settings,
                                          stepColors: next,
                                        });
                                      }}
                                      className={cn(
                                        'flex size-5 items-center justify-center rounded-full border transition-transform hover:scale-110',
                                        selected
                                          ? 'border-[var(--foreground)] ring-2 ring-[var(--foreground)]/20'
                                          : 'border-transparent'
                                      )}
                                      style={{ backgroundColor: preset.hex }}
                                    >
                                      {selected && (
                                        <CheckIcon className="size-2.5 text-white" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : tab === 'commands' ? (
                  <div className="space-y-7">
                    <div>
                      <span className="xelup-kicker">COMMANDES &amp; SYSTÈME</span>
                      <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.02em]">
                        Raccourcis du chat &amp; Mises à jour
                      </h2>
                      <p className="mt-0.5 text-[13.5px] text-[var(--muted-foreground)]">
                        Choisis la touche pour lancer le chat Nova AI et gère les mises à jour de XELUP.
                      </p>
                    </div>

                    {/* Chat send shortcut */}
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--muted-foreground)]">
                        Raccourci pour envoyer un message
                      </p>
                      <div role="radiogroup" aria-label="Raccourci d'envoi" className="mt-3 grid gap-2.5">
                        {SHORTCUT_OPTIONS.map((opt) => {
                          const active = (settings.sendShortcut ?? 'ctrl_enter') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                onUpdateSettings({
                                  ...settings,
                                  sendShortcut: opt.id,
                                });
                                toast.success(`Raccourci « ${opt.title} » activé`);
                              }}
                              className={cn(
                                'fy-focus flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all',
                                active
                                  ? 'border-[var(--fy-600)] bg-[var(--fy-soft)]'
                                  : 'border-[var(--border)] bg-[var(--muted)]/50 hover:border-[var(--foreground)]/20'
                              )}
                            >
                              <div className="min-w-0">
                                <div className="text-[13.5px] font-semibold text-[var(--foreground)]">
                                  {opt.title}
                                </div>
                                <div className="mt-0.5 text-[12px] text-[var(--muted-foreground)]">
                                  {opt.desc}
                                </div>
                              </div>
                              <kbd className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-[var(--foreground)] tabular-nums">
                                {opt.kbd}
                              </kbd>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Voice dictation shortcut */}
                    <div className="border-t border-[var(--border)] pt-6">
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--muted-foreground)]">
                        <MicIcon className="size-3.5 text-[var(--primary)]" />
                        <span>Raccourci pour dicter (Dictée vocale)</span>
                      </p>
                      <div role="radiogroup" aria-label="Raccourci de dictée" className="mt-3 grid gap-2.5 sm:grid-cols-2">
                        {DICTATE_SHORTCUT_OPTIONS.map((opt) => {
                          const active = (settings.dictateShortcut ?? 'ctrl_m') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                onUpdateSettings({
                                  ...settings,
                                  dictateShortcut: opt.id,
                                });
                                toast.success(`Raccourci dictée « ${opt.title} » configuré`);
                              }}
                              className={cn(
                                'fy-focus flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all',
                                active
                                  ? 'border-[var(--fy-600)] bg-[var(--fy-soft)]'
                                  : 'border-[var(--border)] bg-[var(--muted)]/50 hover:border-[var(--foreground)]/20'
                              )}
                            >
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-[var(--foreground)]">
                                  {opt.title}
                                </div>
                                <div className="mt-0.5 text-[11.5px] text-[var(--muted-foreground)]">
                                  {opt.desc}
                                </div>
                              </div>
                              <kbd className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-1 font-mono text-[11px] font-semibold text-[var(--foreground)] tabular-nums">
                                {opt.kbd}
                              </kbd>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* App updates inside Settings & Profile */}
                    <div className="border-t border-[var(--border)] pt-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-semibold text-[var(--foreground)]">
                              Mises à jour XELUP
                            </span>
                            <span className="rounded-md border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--foreground)] tabular-nums">
                              v{appVersion}
                            </span>
                            {hasUpdateAvailable ? (
                              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                Mise à jour disponible
                              </span>
                            ) : (
                              <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                À jour
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[12.5px] text-[var(--muted-foreground)]">
                            Vérifie si une nouvelle version des outils d&apos;étude et de Nova AI est prête.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={checkingUpdates}
                            onClick={() => onCheckForUpdates?.()}
                            className="fy-ghost fy-focus inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium disabled:opacity-60"
                          >
                            <RefreshCwIcon
                              className={cn('size-3.5', checkingUpdates && 'animate-spin')}
                            />
                            <span>
                              {checkingUpdates ? 'Vérification...' : 'Vérifier les mises à jour'}
                            </span>
                          </button>
                          {hasUpdateAvailable && (
                            <button
                              type="button"
                              onClick={() => window.location.reload()}
                              className="fy-primary fy-focus inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium"
                            >
                              <span>Recharger l&apos;application</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="xelup-kicker">DASHBOARD PERSONNALISABLE</span>
                        <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.02em]">
                          Widgets du tableau de bord
                        </h2>
                        <p className="mt-0.5 text-[13.5px] text-[var(--muted-foreground)]">
                          Active, retire ou redimensionne les cartes du Dashboard. Tu peux aussi les réorganiser par glisser-déposer.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSettings({
                            ...settings,
                            dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
                          });
                          toast.info('Disposition par défaut restaurée');
                        }}
                        className="fy-ghost fy-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium"
                      >
                        <RotateCcwIcon className="size-3.5" />
                        <span>Réinitialiser</span>
                      </button>
                    </div>

                    <div className="grid gap-2.5">
                      {DASHBOARD_WIDGET_CATALOG.map((meta) => {
                        const current =
                          settings.dashboardWidgets.find((w) => w.id === meta.id) ?? {
                            id: meta.id,
                            size: meta.defaultSize,
                            enabled: meta.defaultEnabled,
                          };

                        const updateWidget = (
                          patch: Partial<{ enabled: boolean; size: DashboardWidgetSize }>
                        ) => {
                          const exists = settings.dashboardWidgets.some(
                            (w) => w.id === meta.id
                          );
                          const nextList = exists
                            ? settings.dashboardWidgets.map((w) =>
                                w.id === meta.id ? { ...w, ...patch } : w
                              )
                            : [...settings.dashboardWidgets, { ...current, ...patch }];
                          onUpdateSettings({
                            ...settings,
                            dashboardWidgets: nextList,
                          });
                        };

                        return (
                          <div
                            key={meta.id}
                            className={cn(
                              'flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors',
                              current.enabled
                                ? 'border-[var(--fy-600)]/40 bg-[var(--fy-soft)]/50'
                                : 'border-[var(--border)] bg-[var(--muted)]/40'
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[13.5px] font-semibold text-[var(--foreground)]">
                                  {meta.title}
                                </span>
                                <span className="rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                                  {meta.category}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[12px] text-[var(--muted-foreground)]">
                                {meta.description}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <select
                                value={current.size}
                                aria-label={`Taille de ${meta.title}`}
                                onChange={(e) =>
                                  updateWidget({
                                    size: e.target.value as DashboardWidgetSize,
                                  })
                                }
                                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-[12px] font-medium text-[var(--foreground)] focus:outline-none"
                              >
                                {WIDGET_SIZE_LABELS.map((sz) => (
                                  <option key={sz.id} value={sz.id}>
                                    {sz.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => updateWidget({ enabled: !current.enabled })}
                                className={cn(
                                  'h-8 min-w-[82px] rounded-lg px-3 text-[12px] font-semibold transition-colors',
                                  current.enabled
                                    ? 'bg-[var(--fy-700)] text-white'
                                    : 'border border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                                )}
                              >
                                {current.enabled ? 'Activé' : 'Ajouter'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
