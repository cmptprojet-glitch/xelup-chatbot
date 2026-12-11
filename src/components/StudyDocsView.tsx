import {
  AlertTriangleIcon,
  BookmarkCheckIcon,
  BookmarkIcon,
  CheckCircle2Icon,
  FileTextIcon,
  FolderPlusIcon,
  LayersIcon,
  Loader2Icon,
  PlayCircleIcon,
  SearchIcon,
  SparklesIcon,
  TimerIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { STUDY_DOCS_CATALOG } from '../data/studyDocsData';
import { getSubjectColor, hexToSoftBg } from '../lib/subjectColors';
import { cn } from '../lib/utils';
import type { StudentProfile, StudyToolId } from '../types/chat';
import type {
  CourseChapter,
  ExamDifficulty,
  ExamLevel,
  FlashcardDeck,
  FlashcardItem,
  StudyDocItem,
} from '../types/xelup';
import { MarkdownContent } from './MarkdownContent';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

const EXAM_LEVELS: ExamLevel[] = [
  'Lycée · Baccalauréat',
  'Université · Licence',
  'Prépa / Concours',
];

const EXAM_DIFFICULTIES: ExamDifficulty[] = [
  'Fondamental',
  'Intermédiaire',
  'Avancé',
  'Élite',
];

interface StudyDocsViewProps {
  profile: StudentProfile;
  chapters: CourseChapter[];
  savedDocIds: string[];
  subjectColors?: Record<string, string>;
  stepColors?: string[];
  onToggleSaveDoc: (docId: string) => void;
  onAddDocToChapter: (doc: StudyDocItem, chapterId: string) => void;
  onLaunchFocusForDoc: (doc: StudyDocItem) => void;
  onGenerateSimilarInNova: (
    subject: string,
    prompt: string,
    tool?: StudyToolId
  ) => void;
  onDeckGenerated: (deck: FlashcardDeck) => void;
}

export function StudyDocsView({
  profile,
  chapters,
  savedDocIds,
  subjectColors,
  stepColors,
  onToggleSaveDoc,
  onAddDocToChapter,
  onLaunchFocusForDoc,
  onGenerateSimilarInNova,
  onDeckGenerated,
}: StudyDocsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | ExamLevel>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [institutionFilter, setInstitutionFilter] = useState<string>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<
    'ALL' | ExamDifficulty
  >('ALL');
  // Multi-select subjects: empty array = All subjects; 1, 2 or more = show only those
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [onlySaved, setOnlySaved] = useState(false);

  const [activeDocId, setActiveDocId] = useState<string>(
    STUDY_DOCS_CATALOG[0]?.id ?? ''
  );
  const [activePart, setActivePart] = useState<
    'subject' | 'video' | 'solutions'
  >('subject');

  const [showChapterMenu, setShowChapterMenu] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const [isGeneratingDeck, setIsGeneratingDeck] = useState(false);
  const [deckError, setDeckError] = useState<string | null>(null);

  const allSubjects = useMemo(() => {
    const fromCatalog = STUDY_DOCS_CATALOG.map((d) => d.subject);
    return Array.from(new Set([...profile.subjects, ...fromCatalog])).filter(
      (s) => s !== 'Général'
    );
  }, [profile.subjects]);

  const allYears = useMemo(
    () =>
      Array.from(new Set(STUDY_DOCS_CATALOG.map((d) => String(d.year)))).sort(
        (a, b) => Number(b) - Number(a)
      ),
    []
  );

  const allInstitutions = useMemo(
    () => Array.from(new Set(STUDY_DOCS_CATALOG.map((d) => d.institution))),
    []
  );

  const filteredDocs = useMemo(() => {
    return STUDY_DOCS_CATALOG.filter((doc) => {
      if (onlySaved && !savedDocIds.includes(doc.id)) return false;
      if (levelFilter !== 'ALL' && doc.level !== levelFilter) return false;
      if (yearFilter !== 'ALL' && String(doc.year) !== yearFilter) return false;
      if (
        institutionFilter !== 'ALL' &&
        doc.institution !== institutionFilter
      ) {
        return false;
      }
      if (difficultyFilter !== 'ALL' && doc.difficulty !== difficultyFilter) {
        return false;
      }
      if (
        selectedSubjects.length > 0 &&
        !selectedSubjects.includes(doc.subject)
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.subject.toLowerCase().includes(q) ||
          doc.summary.toLowerCase().includes(q) ||
          doc.institution.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    difficultyFilter,
    institutionFilter,
    levelFilter,
    onlySaved,
    savedDocIds,
    searchQuery,
    selectedSubjects,
    yearFilter,
  ]);

  const activeDoc = useMemo(
    () =>
      filteredDocs.find((d) => d.id === activeDocId) ?? filteredDocs[0] ?? null,
    [activeDocId, filteredDocs]
  );

  const activeChapters = useMemo(
    () => chapters.filter((c) => c.deletedAt === null),
    [chapters]
  );

  const toggleSubject = (subj: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  };

  const handleGenerateFlashcards = async (doc: StudyDocItem) => {
    setDeckError(null);
    setIsGeneratingDeck(true);
    try {
      const sourceText = `Sujet : ${doc.title} (${doc.level}, ${doc.institution} ${doc.year})
Énoncé :
${doc.examSubjectContent}

Corrigé et méthodes :
${doc.solvedExercisesContent}

Pièges d'examinateurs :
${doc.examinerTraps.map((t) => `- ${t}`).join('\n')}`;

      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Annale · ${doc.title}`,
          subject: doc.subject,
          level: doc.level,
          sourceText,
          count: 6,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        cards?: FlashcardItem[];
        error?: string;
      };
      if (!res.ok || data.error || !data.cards?.length) {
        throw new Error(data.error || 'Impossible de générer le deck.');
      }

      const newDeck: FlashcardDeck = {
        id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: data.title || `Annale · ${doc.title}`,
        subject: doc.subject,
        description:
          data.description ||
          `Flashcards extraites de l'annale ${doc.institution} (${doc.year})`,
        source: 'ai',
        cards: data.cards,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onDeckGenerated(newDeck);
      toast.success('Deck généré depuis l’annale', {
        description: `${newDeck.cards.length} cartes ajoutées.`,
      });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Erreur lors de la génération.';
      setDeckError(errMsg);
      toast.error('Échec de génération du deck', {
        description: errMsg,
        action: {
          label: 'Réessayer',
          onClick: () => void handleGenerateFlashcards(doc),
        },
      });
    } finally {
      setIsGeneratingDeck(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Multi-Criteria Filter Bar */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une annale, un thème, une académie..."
              className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] pr-3 pl-8 text-[13px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
          </div>

          <select
            value={levelFilter}
            onChange={(e) =>
              setLevelFilter(e.target.value as 'ALL' | ExamLevel)
            }
            aria-label="Niveau et concours"
            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12.5px] text-[var(--foreground)]"
          >
            <option value="ALL">Tous niveaux</option>
            {EXAM_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Année"
            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12.5px] text-[var(--foreground)] tabular-nums"
          >
            <option value="ALL">Toutes années</option>
            {allYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={institutionFilter}
            onChange={(e) => setInstitutionFilter(e.target.value)}
            aria-label="Établissement ou académie"
            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12.5px] text-[var(--foreground)]"
          >
            <option value="ALL">Tous établissements</option>
            {allInstitutions.map((inst) => (
              <option key={inst} value={inst}>
                {inst}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) =>
              setDifficultyFilter(e.target.value as 'ALL' | ExamDifficulty)
            }
            aria-label="Difficulté"
            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12.5px] text-[var(--foreground)]"
          >
            <option value="ALL">Toutes difficultés</option>
            {EXAM_DIFFICULTIES.map((diff) => (
              <option key={diff} value={diff}>
                {diff}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlySaved((prev) => !prev)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap',
              onlySaved
                ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <BookmarkCheckIcon className="size-3.5" />
            <span>Enregistrées ({savedDocIds.length})</span>
          </button>
        </div>

        {/* Multi-Subject Selection (1, 2 or All subjects) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-1 text-[11.5px] font-medium text-[var(--muted-foreground)]">
            Matières affichées :
          </span>
          <button
            type="button"
            onClick={() => setSelectedSubjects([])}
            className={cn(
              'h-7 rounded-lg px-2.5 text-[12px] font-medium transition-colors',
              selectedSubjects.length === 0
                ? 'bg-[var(--foreground)] text-[var(--background)]'
                : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]'
            )}
          >
            Toutes
          </button>
          {allSubjects.map((subj) => {
            const active = selectedSubjects.includes(subj);
            const subjColor = getSubjectColor(subj, subjectColors);
            return (
              <button
                key={subj}
                type="button"
                onClick={() => toggleSubject(subj)}
                style={
                  active
                    ? {
                        backgroundColor: hexToSoftBg(subjColor, 0.16),
                        borderColor: subjColor,
                        color: 'var(--foreground)',
                      }
                    : undefined
                }
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors',
                  active
                    ? 'font-semibold'
                    : 'border-transparent text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]'
                )}
              >
                <SubjectIcon
                  subject={subj}
                  subjectColors={subjectColors}
                  className="size-3.5 shrink-0"
                  colored
                />
                <span>{subj}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Split View */}
      {filteredDocs.length === 0 || !activeDoc ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] px-6 py-14 text-center">
          <FileTextIcon className="mx-auto size-8 text-[var(--muted-foreground)] opacity-60" />
          <h2 className="mt-3 text-[15px] font-semibold text-[var(--foreground)]">
            Aucune annale ne correspond aux filtres sélectionnés
          </h2>
          <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
            Élargis la difficulté, l&apos;année ou les matières sélectionnées.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Matching Exam List */}
          <div className="space-y-2.5 lg:col-span-4">
            <div className="px-1 text-[12px] font-medium text-[var(--muted-foreground)] tabular-nums">
              {filteredDocs.length} ressource{filteredDocs.length > 1 ? 's' : ''} trouvée{filteredDocs.length > 1 ? 's' : ''}
            </div>
            {filteredDocs.map((doc) => {
              const isSelected = doc.id === activeDoc.id;
              const isSaved = savedDocIds.includes(doc.id);
              const subjColor = getSubjectColor(doc.subject, subjectColors);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setActiveDocId(doc.id);
                    setActivePart('subject');
                    setDeckError(null);
                  }}
                  style={
                    isSelected
                      ? { borderColor: subjColor }
                      : undefined
                  }
                  className={cn(
                    'flex w-full flex-col rounded-2xl border p-4 text-left transition-colors',
                    isSelected
                      ? 'bg-[var(--card)] shadow-[var(--shadow-card)]'
                      : 'border-[var(--border)] bg-[var(--card)]/70 hover:bg-[var(--card)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted-foreground)]">
                    <span
                      className="inline-flex items-center gap-1.5 font-semibold"
                      style={{ color: subjColor }}
                    >
                      <SubjectIcon
                        subject={doc.subject}
                        subjectColors={subjectColors}
                        className="size-3.5 shrink-0"
                      />
                      {doc.subject} · {doc.difficulty}
                    </span>
                    <span className="flex items-center gap-1.5 font-mono tabular-nums">
                      {doc.year}
                      {isSaved && (
                        <BookmarkCheckIcon className="size-3.5 text-[var(--primary)]" />
                      )}
                    </span>
                  </div>
                  <div className="mt-1 text-[14px] font-semibold leading-snug text-[var(--foreground)]">
                    {doc.title}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[var(--muted-foreground)]">
                    {doc.level} · {doc.institution}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right 3-Part Study Doc Workspace */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 md:p-6 lg:col-span-8 space-y-5">
            {/* Active Doc Header */}
            <div className="space-y-3 border-b border-[var(--border)] pb-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {(() => {
                    const activeColor = getSubjectColor(
                      activeDoc.subject,
                      subjectColors
                    );
                    return (
                      <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[var(--muted-foreground)] tabular-nums">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: hexToSoftBg(activeColor, 0.12),
                            borderColor: hexToSoftBg(activeColor, 0.32),
                            color: activeColor,
                          }}
                        >
                          <SubjectIcon
                            subject={activeDoc.subject}
                            subjectColors={subjectColors}
                            className="size-3 shrink-0"
                          />
                          {activeDoc.subject}
                        </span>
                        <span>
                          {activeDoc.level} · {activeDoc.institution} ·{' '}
                          {activeDoc.year} ·{' '}
                          <span className="font-semibold text-[var(--foreground)]">
                            {activeDoc.difficulty}
                          </span>{' '}
                          · {activeDoc.durationMinutes} min
                        </span>
                      </div>
                    );
                  })()}
                  <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-[var(--foreground)]">
                    {activeDoc.title}
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                    {activeDoc.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleSaveDoc(activeDoc.id)}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-medium transition-colors',
                    savedDocIds.includes(activeDoc.id)
                      ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                      : 'border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--accent)]'
                  )}
                >
                  {savedDocIds.includes(activeDoc.id) ? (
                    <>
                      <BookmarkCheckIcon className="size-4" />
                      <span>Enregistrée</span>
                    </>
                  ) : (
                    <>
                      <BookmarkIcon className="size-4" />
                      <span>Sauvegarder</span>
                    </>
                  )}
                </button>
              </div>

              {/* Action Bar: Focus, Generate Flashcards, Similar Exercise in Nova, Classer / Cours as Floating Bubbles */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onLaunchFocusForDoc(activeDoc)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--background)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] shadow-xs transition-transform hover:scale-105 whitespace-nowrap"
                >
                  <TimerIcon className="size-3.5 text-[var(--primary)]" />
                  <span>Session Focus</span>
                </button>

                <button
                  type="button"
                  disabled={isGeneratingDeck}
                  onClick={() => void handleGenerateFlashcards(activeDoc)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 text-[12px] font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-60 shadow-xs transition-transform hover:scale-105 whitespace-nowrap"
                >
                  {isGeneratingDeck ? (
                    <Loader2Icon className="size-3.5 animate-spin" />
                  ) : (
                    <LayersIcon className="size-3.5" />
                  )}
                  <span>
                    {isGeneratingDeck
                      ? 'Création du deck...'
                      : 'Créer deck'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onGenerateSimilarInNova(
                      activeDoc.subject,
                      `À partir de cette annale (« ${activeDoc.title} », niveau ${activeDoc.level}, difficulté ${activeDoc.difficulty}), génère un NOUVEL exercice d'entraînement inédit ayant exactement la même structure logique et les mêmes notions, suivi de sa méthode pas à pas et des pièges à éviter.\n\nSujet de référence :\n${activeDoc.examSubjectContent}`,
                      'explain'
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-3 text-[12px] font-medium text-[var(--primary)] hover:bg-[var(--primary)]/20 shadow-xs transition-transform hover:scale-105 whitespace-nowrap"
                >
                  <SparklesIcon className="size-3.5" />
                  <span>Exercice similaire</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowChapterMenu((prev) => !prev)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--background)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] shadow-xs transition-transform hover:scale-105 whitespace-nowrap"
                  >
                    {addedFeedback ? (
                      <>
                        <CheckCircle2Icon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Classé dans {addedFeedback}</span>
                      </>
                    ) : (
                      <>
                        <FolderPlusIcon className="size-3.5 text-[var(--primary)]" />
                        <span>Classer / Cours</span>
                      </>
                    )}
                  </button>

                  {showChapterMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setShowChapterMenu(false)}
                      />
                      <div className="absolute top-full left-0 z-30 mt-1.5 w-64 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-[var(--shadow-float)]">
                        <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted-foreground)]">
                          Classer dans Matières &amp; Cours
                        </div>
                        {activeChapters.length === 0 ? (
                          <div className="px-2.5 py-2 text-[12px] text-[var(--muted-foreground)]">
                            Aucun chapitre actif. Crée un chapitre dans Matières &amp; Cours.
                          </div>
                        ) : (
                          <div className="max-h-52 overflow-y-auto space-y-0.5">
                            {activeChapters.map((ch) => (
                              <button
                                key={ch.id}
                                type="button"
                                onClick={() => {
                                  onAddDocToChapter(activeDoc, ch.id);
                                  setAddedFeedback(ch.title);
                                  setShowChapterMenu(false);
                                  toast.success('Annale ajoutée au cours', {
                                    description: ch.title,
                                  });
                                  setTimeout(() => setAddedFeedback(null), 2400);
                                }}
                                className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--accent)]"
                              >
                                <span className="truncate text-[12.5px] font-medium text-[var(--foreground)]">
                                  {ch.title}
                                </span>
                                <span className="text-[11px] text-[var(--muted-foreground)]">
                                  {ch.subject} · {ch.sequence}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {deckError && (
                <div className="rounded-xl border border-[var(--destructive)]/40 bg-[var(--destructive)]/10 px-3 py-2 text-[12.5px] text-[var(--destructive)]">
                  {deckError}
                </div>
              )}
            </div>

            {/* 3-Part Switcher: Sujet d'examen | Vidéo & Démonstrations | Corrigés & Pièges */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--muted)] p-1">
              <button
                type="button"
                onClick={() => setActivePart('subject')}
                className={cn(
                  'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap',
                  activePart === 'subject'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                )}
              >
                <FileTextIcon className="size-3.5" />
                <span>Sujet d&apos;examen</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePart('video')}
                className={cn(
                  'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap',
                  activePart === 'video'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                )}
              >
                <PlayCircleIcon className="size-3.5" />
                <span>Vidéo &amp; Démonstrations</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePart('solutions')}
                className={cn(
                  'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap',
                  activePart === 'solutions'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                )}
              >
                <AlertTriangleIcon className="size-3.5" />
                <span>Corrigés &amp; Pièges</span>
              </button>
            </div>

            {/* Active Part Content */}
            <div className="space-y-5">
              {activePart === 'subject' && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-5">
                  <MarkdownContent
                    content={activeDoc.examSubjectContent}
                    stepColors={stepColors}
                  />
                </div>
              )}

              {activePart === 'video' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--muted)] px-4 py-3">
                    <div className="flex items-center gap-2.5 text-[13px] font-medium text-[var(--foreground)]">
                      <PlayCircleIcon className="size-4 text-[var(--primary)]" />
                      <span>Capsule de démonstration &amp; méthode</span>
                    </div>
                    <span className="font-mono text-[12px] text-[var(--muted-foreground)] tabular-nums">
                      {activeDoc.videoDurationLabel}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-5">
                    <MarkdownContent
                      content={activeDoc.videoDemoContent}
                      stepColors={stepColors}
                    />
                  </div>
                </div>
              )}

              {activePart === 'solutions' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-5">
                    <MarkdownContent
                      content={activeDoc.solvedExercisesContent}
                      stepColors={stepColors}
                    />
                  </div>

                  {/* Examiner Traps Section */}
                  <div className="rounded-xl border border-[var(--destructive)]/35 bg-[var(--destructive)]/5 p-5">
                    <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--destructive)]">
                      <AlertTriangleIcon className="size-4 shrink-0" />
                      <span>Pièges d&apos;examinateurs à éviter</span>
                    </div>
                    <ul className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-[var(--foreground)]">
                      {activeDoc.examinerTraps.map((trap, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="font-mono text-[12px] font-semibold text-[var(--destructive)] tabular-nums">
                            0{i + 1}.
                          </span>
                          <span>{trap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
