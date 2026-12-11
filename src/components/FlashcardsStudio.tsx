import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  LayersIcon,
  Loader2Icon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RotateCwIcon,
  SparklesIcon,
  Trash2Icon,
  UsersIcon,
  XCircleIcon,
  XIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getSubjectColor,
  hexToSoftBg,
  SUBJECT_COLOR_PRESETS,
} from '../lib/subjectColors';
import { cn } from '../lib/utils';
import type { StudentProfile } from '../types/chat';
import {
  FLASHCARD_TYPE_LABELS,
  type CourseChapter,
  type FlashcardDeck,
  type FlashcardItem,
  type FlashcardType,
  type ReviewRating,
} from '../types/xelup';
import { MarkdownContent } from './MarkdownContent';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

const ALL_CARD_TYPES: FlashcardType[] = [
  'qa',
  'qcm',
  'true_false',
  'ordering',
  'matching',
  'cloze',
  'code_formula',
];

interface FlashcardsStudioProps {
  profile: StudentProfile;
  decks: FlashcardDeck[];
  communityDecks: FlashcardDeck[];
  chapters: CourseChapter[];
  subjectColors?: Record<string, string>;
  stepColors?: string[];
  onUpdateSubjectColor?: (subject: string, color: string) => void;
  initialReviewDeckId?: string | null;
  onConsumeInitialDeckId?: () => void;
  onCreateDeck: (deck: FlashcardDeck) => void;
  onUpdateDeck: (deck: FlashcardDeck) => void;
  onDeleteDeck: (deckId: string) => void;
  onCloneCommunityDeck: (deck: FlashcardDeck) => FlashcardDeck;
  onCardReviewed?: (deckId: string, cardId: string, rating: ReviewRating) => void;
}

function computeNextSm2(card: FlashcardItem, rating: ReviewRating): FlashcardItem {
  const now = Date.now();
  let ease = card.easeFactor || 2.5;
  let reps = card.repetitions || 0;
  let intervalDays = card.intervalDays || 0;

  if (rating === 'again') {
    reps = 0;
    intervalDays = 0;
    ease = Math.max(1.3, ease - 0.2);
    return {
      ...card,
      repetitions: reps,
      intervalDays,
      easeFactor: ease,
      nextReviewAt: now + 10 * 60 * 1000,
      lastRating: rating,
    };
  }

  if (rating === 'hard') {
    reps = Math.max(1, reps + 1);
    intervalDays = Math.max(1, Math.round((intervalDays || 1) * 1.2));
    ease = Math.max(1.3, ease - 0.15);
  } else if (rating === 'good') {
    reps += 1;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 6;
    else intervalDays = Math.max(2, Math.round(intervalDays * ease));
  } else {
    // easy
    reps += 1;
    if (reps === 1) intervalDays = 3;
    else if (reps === 2) intervalDays = 8;
    else intervalDays = Math.max(4, Math.round(intervalDays * ease * 1.3));
    ease = Math.min(3.0, ease + 0.15);
  }

  return {
    ...card,
    repetitions: reps,
    intervalDays,
    easeFactor: Number(ease.toFixed(2)),
    nextReviewAt: now + intervalDays * 86_400_000,
    lastRating: rating,
  };
}

function previewIntervalLabel(card: FlashcardItem, rating: ReviewRating): string {
  if (rating === 'again') return '< 1 j';
  const next = computeNextSm2(card, rating);
  return `${next.intervalDays} j`;
}

function shuffleStrings(items: string[], seedKey: string): string[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedKey.length; i++) {
    seed = (seed * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function FlashcardsStudio({
  profile,
  decks,
  communityDecks,
  chapters,
  subjectColors,
  stepColors,
  onUpdateSubjectColor,
  initialReviewDeckId,
  onConsumeInitialDeckId,
  onCreateDeck,
  onUpdateDeck,
  onDeleteDeck,
  onCloneCommunityDeck,
  onCardReviewed,
}: FlashcardsStudioProps) {
  const [subTab, setSubTab] = useState<'mine' | 'community' | 'archived'>('mine');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  // Review session state
  const [reviewDeckId, setReviewDeckId] = useState<string | null>(null);
  const [reviewOnlyDue, setReviewOnlyDue] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  // Per-card interactive answer state during review
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [selectedTf, setSelectedTf] = useState<boolean | null>(null);
  const [userOrder, setUserOrder] = useState<string[]>([]);
  const [orderChecked, setOrderChecked] = useState(false);
  const [selectedLeftIdx, setSelectedLeftIdx] = useState<number | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<number, string>>({});
  const [matchingChecked, setMatchingChecked] = useState(false);
  const [clozeInput, setClozeInput] = useState('');

  // Create / AI Generate Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState<'ai' | 'manual'>('ai');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubject, setDraftSubject] = useState(
    profile.subjects[0] ?? 'Mathématiques'
  );
  const [draftChapterId, setDraftChapterId] = useState<string>('');
  const [draftSourceFileId, setDraftSourceFileId] = useState<string>('');
  const [draftSourceText, setDraftSourceText] = useState('');
  const [draftCount, setDraftCount] = useState(6);
  const [draftTypes, setDraftTypes] = useState<FlashcardType[]>([
    'qa',
    'qcm',
    'true_false',
    'cloze',
    'matching',
    'ordering',
    'code_formula',
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Edit / Manage Cards Modal for an existing deck
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [newCardType, setNewCardType] = useState<FlashcardType>('qa');
  const [newCardPrompt, setNewCardPrompt] = useState('');
  const [newCardAnswer, setNewCardAnswer] = useState('');
  const [newCardTrap, setNewCardTrap] = useState('');
  const [newCardChoices, setNewCardChoices] = useState(['', '', '', '']);
  const [newCardCorrectIdx, setNewCardCorrectIdx] = useState(0);
  const [newCardIsTrue, setNewCardIsTrue] = useState(true);
  const [newCardOrderLines, setNewCardOrderLines] = useState('');
  const [newCardMatchLines, setNewCardMatchLines] = useState('');
  const [newCardCodeLang, setNewCardCodeLang] = useState('latex');

  useEffect(() => {
    if (!initialReviewDeckId) return;
    const found = decks.find((d) => d.id === initialReviewDeckId);
    if (found && found.cards.length > 0) {
      setReviewDeckId(found.id);
      setReviewOnlyDue(false);
      setReviewIdx(0);
      setRevealed(false);
      onConsumeInitialDeckId?.();
    }
  }, [decks, initialReviewDeckId, onConsumeInitialDeckId]);

  const activeChapters = useMemo(
    () => chapters.filter((c) => c.deletedAt === null),
    [chapters]
  );

  const selectedChapterFiles = useMemo(() => {
    const ch = activeChapters.find((c) => c.id === draftChapterId);
    return ch?.files ?? [];
  }, [activeChapters, draftChapterId]);

  const activeDecks = useMemo(
    () => decks.filter((d) => !d.archivedAt),
    [decks]
  );
  const archivedDecks = useMemo(
    () => decks.filter((d) => Boolean(d.archivedAt)),
    [decks]
  );

  const now = Date.now();
  const visibleDecks = useMemo(() => {
    const base =
      subTab === 'mine'
        ? activeDecks
        : subTab === 'archived'
          ? archivedDecks
          : communityDecks;
    return base.filter(
      (d) => subjectFilter === 'ALL' || d.subject === subjectFilter
    );
  }, [activeDecks, archivedDecks, communityDecks, subTab, subjectFilter]);

  const reviewDeck = useMemo(
    () => decks.find((d) => d.id === reviewDeckId) ?? null,
    [decks, reviewDeckId]
  );

  const reviewQueue = useMemo(() => {
    if (!reviewDeck) return [];
    if (!reviewOnlyDue) return reviewDeck.cards;
    const due = reviewDeck.cards.filter((c) => c.nextReviewAt <= Date.now());
    return due.length > 0 ? due : reviewDeck.cards;
  }, [reviewDeck, reviewOnlyDue]);

  const currentCard = reviewQueue[reviewIdx] ?? null;

  const editingDeck = useMemo(
    () => decks.find((d) => d.id === editingDeckId) ?? null,
    [decks, editingDeckId]
  );

  const resetCardInteraction = (nextCard?: FlashcardItem | null) => {
    setRevealed(false);
    setSelectedChoice(null);
    setSelectedTf(null);
    setOrderChecked(false);
    setSelectedLeftIdx(null);
    setMatchedPairs({});
    setMatchingChecked(false);
    setClozeInput('');
    if (nextCard?.type === 'ordering' && nextCard.orderItems) {
      setUserOrder(shuffleStrings(nextCard.orderItems, nextCard.id + 'ord'));
    } else {
      setUserOrder([]);
    }
  };

  const startReview = (deck: FlashcardDeck, onlyDue = false) => {
    if (deck.cards.length === 0) return;
    const queue = onlyDue
      ? deck.cards.filter((c) => c.nextReviewAt <= Date.now())
      : deck.cards;
    const first = (queue.length > 0 ? queue : deck.cards)[0];
    setReviewDeckId(deck.id);
    setReviewOnlyDue(onlyDue);
    setReviewIdx(0);
    resetCardInteraction(first);
  };

  const handleRateCard = (rating: ReviewRating) => {
    if (!reviewDeck || !currentCard) return;
    const updatedCard = computeNextSm2(currentCard, rating);
    const updatedDeck: FlashcardDeck = {
      ...reviewDeck,
      cards: reviewDeck.cards.map((c) =>
        c.id === currentCard.id ? updatedCard : c
      ),
      updatedAt: Date.now(),
    };
    onUpdateDeck(updatedDeck);
    onCardReviewed?.(reviewDeck.id, currentCard.id, rating);

    if (reviewIdx + 1 < reviewQueue.length) {
      const nextCard = reviewQueue[reviewIdx + 1];
      setReviewIdx(reviewIdx + 1);
      resetCardInteraction(nextCard);
    } else {
      // Completed deck cycle
      setReviewIdx(reviewQueue.length);
    }
  };

  const runAiGenerate = async () => {
    const ch = activeChapters.find((c) => c.id === draftChapterId);
    const chosenFile = selectedChapterFiles.find(
      (f) => f.id === draftSourceFileId
    );
    if (!draftSourceText.trim() && !chosenFile && !draftTitle.trim()) {
      setGenError('Ajoute un sujet, une note de cours ou sélectionne un document.');
      return;
    }

    setGenError(null);
    setIsGenerating(true);
    try {
      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draftTitle.trim() || chosenFile?.name || undefined,
          subject: draftSubject,
          level: profile.level,
          sourceText:
            draftSourceText.trim() ||
            chosenFile?.textContent ||
            `Notions clés de ${draftSubject} (${draftTitle})`,
          count: draftCount,
          preferredTypes: draftTypes.length > 0 ? draftTypes : ALL_CARD_TYPES,
          attachment: chosenFile
            ? {
                name: chosenFile.name,
                mimeType: chosenFile.mimeType,
                dataUrl: chosenFile.dataUrl,
              }
            : undefined,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        cards?: FlashcardItem[];
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Échec de génération des flashcards');
      }
      if (!data.cards || data.cards.length === 0) {
        throw new Error('Aucune carte générée.');
      }

      const newDeck: FlashcardDeck = {
        id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: data.title || draftTitle.trim() || `Deck ${draftSubject}`,
        subject: draftSubject,
        chapterId: ch?.id ?? null,
        chapterTitle: ch?.title,
        description: data.description || `Deck généré par Nova AI`,
        source: 'ai',
        cards: data.cards,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onCreateDeck(newDeck);
      toast.success('Deck créé', {
        description: `${newDeck.title} (${newDeck.cards.length} cartes)`,
      });
      setShowCreateModal(false);
      setDraftTitle('');
      setDraftSourceText('');
      setDraftSourceFileId('');
      startReview(newDeck, false);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Erreur inattendue';
      setGenError(errMsg);
      toast.error('Échec de génération du deck', {
        description: errMsg,
        action: {
          label: 'Réessayer',
          onClick: () => void runAiGenerate(),
        },
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);

    if (createMode === 'manual') {
      if (!draftTitle.trim()) return;
      const ch = activeChapters.find((c) => c.id === draftChapterId);
      const deck: FlashcardDeck = {
        id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: draftTitle.trim(),
        subject: draftSubject,
        chapterId: ch?.id ?? null,
        chapterTitle: ch?.title,
        description: 'Deck créé manuellement.',
        source: 'manual',
        cards: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onCreateDeck(deck);
      toast.success('Deck créé', { description: deck.title });
      setShowCreateModal(false);
      setDraftTitle('');
      setEditingDeckId(deck.id);
      return;
    }

    await runAiGenerate();
  };

  const handleToggleArchiveDeck = (deck: FlashcardDeck) => {
    const willArchive = !deck.archivedAt;
    onUpdateDeck({
      ...deck,
      archivedAt: willArchive ? Date.now() : null,
      updatedAt: Date.now(),
    });
    if (willArchive) {
      toast.info('Deck archivé', {
        description: deck.title,
        action: {
          label: 'Annuler',
          onClick: () =>
            onUpdateDeck({
              ...deck,
              archivedAt: null,
              updatedAt: Date.now(),
            }),
        },
      });
    } else {
      toast.success('Deck restauré', { description: deck.title });
    }
  };

  const handleAddCardToEditingDeck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeck || !newCardPrompt.trim()) return;

    const nowTs = Date.now();
    const base: FlashcardItem = {
      id: `card_${nowTs}_${Math.random().toString(36).slice(2, 5)}`,
      type: newCardType,
      prompt: newCardPrompt.trim(),
      answer: newCardAnswer.trim(),
      trapHint: newCardTrap.trim() || undefined,
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewAt: nowTs,
    };

    if (newCardType === 'qcm') {
      const cleaned = newCardChoices.map((c) => c.trim()).filter(Boolean);
      const choices = cleaned.length >= 2 ? cleaned : ['Option A', 'Option B'];
      const idx = Math.min(newCardCorrectIdx, choices.length - 1);
      base.choices = choices;
      base.correctChoiceIndex = idx;
      base.answer = base.answer || choices[idx];
    } else if (newCardType === 'true_false') {
      base.isTrue = newCardIsTrue;
      base.answer =
        base.answer || (newCardIsTrue ? 'Vrai.' : 'Faux.');
    } else if (newCardType === 'ordering') {
      const items = newCardOrderLines
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      base.orderItems = items;
      base.answer = base.answer || items.join(' → ');
    } else if (newCardType === 'matching') {
      const pairs = newCardMatchLines
        .split('\n')
        .map((line) => {
          const [left, right] = line.split('=').map((s) => s.trim());
          return left && right ? { left, right } : null;
        })
        .filter((x): x is { left: string; right: string } => Boolean(x));
      base.matchingPairs = pairs;
      base.answer =
        base.answer || pairs.map((p) => `${p.left} ↔ ${p.right}`).join(' · ');
    } else if (newCardType === 'code_formula') {
      base.codeLanguage = newCardCodeLang;
    }

    onUpdateDeck({
      ...editingDeck,
      cards: [...editingDeck.cards, base],
      updatedAt: Date.now(),
    });

    setNewCardPrompt('');
    setNewCardAnswer('');
    setNewCardTrap('');
    setNewCardChoices(['', '', '', '']);
    setNewCardOrderLines('');
    setNewCardMatchLines('');
  };

  // Active Spaced Repetition Review Screen
  if (reviewDeck) {
    const isFinished = reviewIdx >= reviewQueue.length;
    const progressPercent =
      reviewQueue.length > 0
        ? Math.round((Math.min(reviewIdx, reviewQueue.length) / reviewQueue.length) * 100)
        : 100;

    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setReviewDeckId(null)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
          >
            <ArrowLeftIcon className="size-4" />
            <span>Retour aux decks</span>
          </button>

          <div className="text-right">
            <div className="text-[14px] font-semibold text-[var(--foreground)]">
              {reviewDeck.title}
            </div>
            <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[12px] text-[var(--muted-foreground)] tabular-nums">
              <span
                className="size-2 rounded-full"
                style={{
                  backgroundColor: getSubjectColor(
                    reviewDeck.subject,
                    subjectColors
                  ),
                }}
              />
              <span>
                {reviewDeck.subject} ·{' '}
                {isFinished
                  ? 'Session terminée'
                  : `Carte ${reviewIdx + 1} / ${reviewQueue.length}`}
              </span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--muted)]">
          <div
            className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {isFinished || !currentCard ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-[var(--shadow-card)]">
            <CheckCircle2Icon className="mx-auto size-10 text-[var(--primary)]" />
            <h2 className="mt-3 text-lg font-semibold text-[var(--foreground)]">
              Session de répétition espacée terminée
            </h2>
            <p className="mt-1.5 text-[13.5px] text-[var(--muted-foreground)]">
              Tes intervalles de rappel ont été mis à jour pour optimiser ta mémorisation à long terme.
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => startReview(reviewDeck, false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                <RotateCwIcon className="size-3.5" />
                <span>Revoir tout le deck</span>
              </button>
              <button
                type="button"
                onClick={() => setReviewDeckId(null)}
                className="inline-flex h-9 items-center rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)]"
              >
                Terminer
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 md:p-8 shadow-[var(--shadow-card)] space-y-6">
            {/* Card Type & Meta */}
            <div className="flex items-center justify-between text-[12px] text-[var(--muted-foreground)]">
              <span className="font-semibold text-[var(--primary)]">
                {FLASHCARD_TYPE_LABELS[currentCard.type]}
              </span>
              <span className="font-mono tabular-nums">
                Répétitions : {currentCard.repetitions} · Intervalle actuel : {currentCard.intervalDays} j
              </span>
            </div>

            {/* Format-specific prompt & interactive surface */}
            {currentCard.type === 'cloze' ? (
              <div className="space-y-4">
                <div className="text-[16px] leading-relaxed font-medium text-[var(--foreground)]">
                  <MarkdownContent
                    stepColors={stepColors}
                    content={
                      revealed
                        ? currentCard.prompt.replace(
                            /\{\{([^}]+)\}\}/g,
                            '**[$1]**'
                          )
                        : currentCard.prompt.replace(
                            /\{\{([^}]+)\}\}/g,
                            '**[ _____ ]**'
                          )
                    }
                  />
                </div>
                {!revealed && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={clozeInput}
                      onChange={(e) => setClozeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setRevealed(true);
                      }}
                      placeholder="Tape ta réponse pour tester ta mémoire..."
                      className="h-10 flex-1 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13.5px] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
                    />
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="h-10 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)]"
                    >
                      Vérifier
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[16px] leading-relaxed font-medium text-[var(--foreground)]">
                <MarkdownContent
                  content={currentCard.prompt}
                  stepColors={stepColors}
                />
              </div>
            )}

            {/* QCM Choices */}
            {currentCard.type === 'qcm' && currentCard.choices && (
              <div className="space-y-2">
                {currentCard.choices.map((choice, idx) => {
                  const isPicked = selectedChoice === idx;
                  const isRight = currentCard.correctChoiceIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() => {
                        setSelectedChoice(idx);
                        setRevealed(true);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-[13.5px] transition-colors',
                        !revealed &&
                          'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/50',
                        revealed &&
                          isRight &&
                          'border-emerald-500/60 bg-emerald-500/10 text-[var(--foreground)]',
                        revealed &&
                          isPicked &&
                          !isRight &&
                          'border-[var(--destructive)]/60 bg-[var(--destructive)]/10 text-[var(--foreground)]',
                        revealed &&
                          !isPicked &&
                          !isRight &&
                          'border-[var(--border)] opacity-60'
                      )}
                    >
                      <span>
                        <strong className="mr-2 font-mono text-[12px] text-[var(--muted-foreground)]">
                          {String.fromCharCode(65 + idx)}.
                        </strong>
                        {choice}
                      </span>
                      {revealed && isRight && (
                        <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      {revealed && isPicked && !isRight && (
                        <XCircleIcon className="size-4 shrink-0 text-[var(--destructive)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* True / False */}
            {currentCard.type === 'true_false' && (
              <div className="grid grid-cols-2 gap-3">
                {[true, false].map((val) => {
                  const isPicked = selectedTf === val;
                  const isRight = currentCard.isTrue === val;
                  return (
                    <button
                      key={String(val)}
                      type="button"
                      disabled={revealed}
                      onClick={() => {
                        setSelectedTf(val);
                        setRevealed(true);
                      }}
                      className={cn(
                        'flex h-12 items-center justify-center gap-2 rounded-xl border text-[14px] font-semibold transition-colors',
                        !revealed &&
                          'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/50',
                        revealed &&
                          isRight &&
                          'border-emerald-500/60 bg-emerald-500/10',
                        revealed &&
                          isPicked &&
                          !isRight &&
                          'border-[var(--destructive)]/60 bg-[var(--destructive)]/10'
                      )}
                    >
                      <span>{val ? 'Vrai' : 'Faux'}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Ordering */}
            {currentCard.type === 'ordering' &&
              currentCard.orderItems &&
              currentCard.orderItems.length > 0 && (
                <div className="space-y-2">
                  {(userOrder.length > 0 ? userOrder : currentCard.orderItems).map(
                    (step, idx, arr) => {
                      const isCorrectPos =
                        orderChecked && currentCard.orderItems?.[idx] === step;
                      return (
                        <div
                          key={`${step}_${idx}`}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[13px]',
                            !orderChecked &&
                              'border-[var(--border)] bg-[var(--background)]',
                            orderChecked &&
                              isCorrectPos &&
                              'border-emerald-500/60 bg-emerald-500/10',
                            orderChecked &&
                              !isCorrectPos &&
                              'border-[var(--destructive)]/60 bg-[var(--destructive)]/10'
                          )}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[12px] text-[var(--muted-foreground)] tabular-nums">
                              {idx + 1}.
                            </span>
                            <span>{step}</span>
                          </div>
                          {!orderChecked && (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  const next = [...arr];
                                  [next[idx - 1], next[idx]] = [
                                    next[idx],
                                    next[idx - 1],
                                  ];
                                  setUserOrder(next);
                                }}
                                className="flex size-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-30"
                                aria-label="Monter"
                              >
                                <ArrowUpIcon className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === arr.length - 1}
                                onClick={() => {
                                  const next = [...arr];
                                  [next[idx + 1], next[idx]] = [
                                    next[idx],
                                    next[idx + 1],
                                  ];
                                  setUserOrder(next);
                                }}
                                className="flex size-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-30"
                                aria-label="Descendre"
                              >
                                <ArrowDownIcon className="size-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }
                  )}
                  {!orderChecked && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderChecked(true);
                        setRevealed(true);
                      }}
                      className="h-9 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)]"
                    >
                      Vérifier l&apos;ordre
                    </button>
                  )}
                </div>
              )}

            {/* Matching */}
            {currentCard.type === 'matching' &&
              currentCard.matchingPairs &&
              currentCard.matchingPairs.length > 0 && (() => {
                const pairs = currentCard.matchingPairs;
                const shuffledRights = shuffleStrings(
                  pairs.map((p) => p.right),
                  currentCard.id + 'match'
                );
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
                          1. Sélectionne un élément à gauche
                        </div>
                        {pairs.map((p, idx) => {
                          const assigned = matchedPairs[idx];
                          const isOk =
                            matchingChecked && assigned === p.right;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={matchingChecked}
                              onClick={() => setSelectedLeftIdx(idx)}
                              className={cn(
                                'flex w-full flex-col rounded-xl border px-3 py-2 text-left text-[13px] transition-colors',
                                selectedLeftIdx === idx
                                  ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                                  : 'border-[var(--border)] bg-[var(--background)]',
                                matchingChecked &&
                                  (isOk
                                    ? 'border-emerald-500/60 bg-emerald-500/10'
                                    : 'border-[var(--destructive)]/60 bg-[var(--destructive)]/10')
                              )}
                            >
                              <span className="font-medium">{p.left}</span>
                              {assigned && (
                                <span className="mt-0.5 text-[11.5px] text-[var(--primary)]">
                                  → {assigned}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
                          2. Associe sa correspondance à droite
                        </div>
                        {shuffledRights.map((rightText, rIdx) => (
                          <button
                            key={rIdx}
                            type="button"
                            disabled={
                              matchingChecked || selectedLeftIdx === null
                            }
                            onClick={() => {
                              if (selectedLeftIdx === null) return;
                              setMatchedPairs((prev) => ({
                                ...prev,
                                [selectedLeftIdx]: rightText,
                              }));
                              setSelectedLeftIdx(null);
                            }}
                            className="flex w-full items-center rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-left text-[13px] hover:border-[var(--primary)]/50 disabled:opacity-60"
                          >
                            {rightText}
                          </button>
                        ))}
                      </div>
                    </div>

                    {!matchingChecked && (
                      <button
                        type="button"
                        onClick={() => {
                          setMatchingChecked(true);
                          setRevealed(true);
                        }}
                        className="h-9 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)]"
                      >
                        Vérifier les associations
                      </button>
                    )}
                  </div>
                );
              })()}

            {/* Reveal Button for QA & Code/Formula */}
            {!revealed &&
              (currentCard.type === 'qa' ||
                currentCard.type === 'code_formula') && (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-[13.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
                >
                  <RotateCwIcon className="size-4" />
                  <span>Afficher la réponse</span>
                </button>
              )}

            {/* Answer & Spaced Repetition Grading */}
            {revealed && (
              <div className="space-y-4 border-t border-[var(--border)] pt-5">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--primary)]">
                    Réponse &amp; Correction
                  </div>
                  {currentCard.type === 'code_formula' &&
                  currentCard.codeLanguage &&
                  currentCard.codeLanguage !== 'latex' &&
                  !currentCard.answer.includes('```') ? (
                    <MarkdownContent
                      stepColors={stepColors}
                      content={`\`\`\`${currentCard.codeLanguage}\n${currentCard.answer}\n\`\`\``}
                    />
                  ) : (
                    <MarkdownContent
                      content={currentCard.answer}
                      stepColors={stepColors}
                    />
                  )}

                  {currentCard.trapHint && (
                    <div className="mt-3 border-t border-[var(--border)] pt-2.5 text-[12.5px] text-[var(--muted-foreground)]">
                      <strong className="text-[var(--foreground)]">
                        Piège à éviter :{' '}
                      </strong>
                      {currentCard.trapHint}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-2 text-[12px] font-medium text-[var(--muted-foreground)]">
                    Comment as-tu réussi cette carte ? (Répétition espacée)
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: 'again', label: 'À revoir', tone: 'text-[var(--destructive)] border-[var(--destructive)]/40 hover:bg-[var(--destructive)]/10' },
                        { id: 'hard', label: 'Difficile', tone: 'text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--accent)]' },
                        { id: 'good', label: 'Bien', tone: 'text-[var(--primary)] border-[var(--primary)]/40 hover:bg-[var(--primary)]/10' },
                        { id: 'easy', label: 'Facile', tone: 'text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/10' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleRateCard(btn.id)}
                        className={cn(
                          'flex flex-col items-center justify-center rounded-xl border bg-[var(--background)] py-2.5 transition-colors',
                          btn.tone
                        )}
                      >
                        <span className="text-[13px] font-semibold">
                          {btn.label}
                        </span>
                        <span className="font-mono text-[11px] opacity-80 tabular-nums">
                          {previewIntervalLabel(currentCard, btn.id)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--muted)] p-1">
          <button
            type="button"
            onClick={() => setSubTab('mine')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors',
              subTab === 'mine'
                ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <LayersIcon className="size-3.5" />
            <span>Mes Decks ({activeDecks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('community')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors',
              subTab === 'community'
                ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <UsersIcon className="size-3.5" />
            <span>Decks communautaires ({communityDecks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('archived')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors',
              subTab === 'archived'
                ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <ArchiveIcon className="size-3.5" />
            <span>Archives ({archivedDecks.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setColorPickerOpen(false);
            }}
            aria-label="Filtrer les decks par matière"
            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-[12.5px] text-[var(--foreground)]"
          >
            <option value="ALL">Toutes les matières</option>
            {profile.subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {subjectFilter !== 'ALL' && onUpdateSubjectColor && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setColorPickerOpen((prev) => !prev)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{
                    backgroundColor: getSubjectColor(
                      subjectFilter,
                      subjectColors
                    ),
                  }}
                />
                <span>Couleur</span>
              </button>
              {colorPickerOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setColorPickerOpen(false)}
                  />
                  <div className="absolute top-full right-0 z-30 mt-1.5 w-52 rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 shadow-[var(--shadow-float)]">
                    <div className="mb-2 text-[11px] font-medium text-[var(--muted-foreground)]">
                      Couleur pour {subjectFilter}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {SUBJECT_COLOR_PRESETS.map((preset) => {
                        const isPicked =
                          getSubjectColor(subjectFilter, subjectColors).toLowerCase() ===
                          preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.label}
                            onClick={() => {
                              onUpdateSubjectColor(subjectFilter, preset.hex);
                              setColorPickerOpen(false);
                              toast.success(`Couleur « ${preset.label} » appliquée`);
                            }}
                            className={cn(
                              'flex size-7 items-center justify-center rounded-full border transition-transform hover:scale-110',
                              isPicked
                                ? 'border-[var(--foreground)] ring-2 ring-[var(--foreground)]/25'
                                : 'border-transparent'
                            )}
                            style={{ backgroundColor: preset.hex }}
                          >
                            {isPicked && <CheckIcon className="size-3.5 text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setCreateMode('manual');
              setGenError(null);
              setShowCreateModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-[12.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] whitespace-nowrap"
          >
            <PlusIcon className="size-3.5" />
            <span>Deck manuel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateMode('ai');
              setGenError(null);
              setShowCreateModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90 whitespace-nowrap"
          >
            <SparklesIcon className="size-3.5" />
            <span>Générer par IA</span>
          </button>
        </div>
      </div>

      {/* Decks Grid */}
      {visibleDecks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] px-6 py-14 text-center">
          <LayersIcon className="mx-auto size-8 text-[var(--muted-foreground)] opacity-60" />
          <h2 className="mt-3 text-[15px] font-semibold text-[var(--foreground)]">
            Aucun deck dans cette vue
          </h2>
          <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
            Crée un deck manuellement, génère-le par IA depuis tes notes de cours, ou duplique un deck communautaire.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleDecks.map((deck) => {
            const dueCount = deck.cards.filter(
              (c) => c.nextReviewAt <= now
            ).length;
            const masteredCount = deck.cards.filter(
              (c) => c.repetitions >= 2 && c.intervalDays >= 3
            ).length;
            const masteryPct =
              deck.cards.length > 0
                ? Math.round((masteredCount / deck.cards.length) * 100)
                : 0;
            const isCommunity = subTab === 'community';

            const subjColor = getSubjectColor(deck.subject, subjectColors);

            return (
              <div
                key={deck.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--muted-foreground)]">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: hexToSoftBg(subjColor, 0.12),
                          borderColor: hexToSoftBg(subjColor, 0.32),
                          color: subjColor,
                        }}
                      >
                        <SubjectIcon
                          subject={deck.subject}
                          subjectColors={subjectColors}
                          className="size-3 shrink-0"
                        />
                        {deck.subject}
                      </span>
                      {deck.chapterTitle && (
                        <span className="truncate">{deck.chapterTitle}</span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono tabular-nums">
                      {deck.cards.length} carte{deck.cards.length > 1 ? 's' : ''}
                      {!isCommunity && dueCount > 0 ? ` · ${dueCount} à revoir` : ''}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-[16px] font-semibold text-[var(--foreground)]">
                    {deck.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                    {deck.description}
                  </p>

                  {/* Types summary */}
                  <div className="mt-3 text-[11.5px] text-[var(--muted-foreground)]">
                    {Array.from(new Set(deck.cards.map((c) => FLASHCARD_TYPE_LABELS[c.type]))).join(
                      ' · '
                    ) || 'Aucune carte pour le moment'}
                  </div>
                </div>

                <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-3.5">
                  {!isCommunity && deck.cards.length > 0 && (
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--muted)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${masteryPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                        {masteryPct}% maîtrisé
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isCommunity ? (
                      <button
                        type="button"
                        onClick={() => {
                          const cloned = onCloneCommunityDeck(deck);
                          toast.success('Deck copié dans Mes Decks', {
                            description: cloned.title,
                          });
                          setSubTab('mine');
                          startReview(cloned, false);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
                      >
                        <CopyIcon className="size-3.5" />
                        <span>Copier &amp; personnaliser</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={deck.cards.length === 0}
                          onClick={() => startReview(deck, dueCount > 0)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-40"
                        >
                          <PlayIcon className="size-3.5" />
                          <span>
                            {dueCount > 0
                              ? `Réviser (${dueCount})`
                              : 'Réviser tout'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingDeckId(deck.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 text-[12.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                        >
                          <PencilIcon className="size-3.5" />
                          <span>Éditer ({deck.cards.length})</span>
                        </button>
                      </div>
                    )}

                    {!isCommunity && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleArchiveDeck(deck)}
                          className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                          title={
                            deck.archivedAt ? 'Désarchiver ce deck' : 'Archiver ce deck'
                          }
                          aria-label={
                            deck.archivedAt ? 'Désarchiver ce deck' : 'Archiver ce deck'
                          }
                        >
                          {deck.archivedAt ? (
                            <ArchiveRestoreIcon className="size-3.5" />
                          ) : (
                            <ArchiveIcon className="size-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDeck(deck.id);
                            toast.warning('Deck supprimé', {
                              description: deck.title,
                            });
                          }}
                          className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--destructive)]"
                          title="Supprimer ce deck"
                        >
                          <Trash2Icon className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / AI Generate Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateSubmit}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--shadow-float)] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--foreground)]">
                {createMode === 'ai'
                  ? 'Générer des flashcards par IA'
                  : 'Créer un deck manuel'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                <XIcon className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--muted)] p-1">
              <button
                type="button"
                onClick={() => setCreateMode('ai')}
                className={cn(
                  'h-8 rounded-lg text-[12.5px] font-medium',
                  createMode === 'ai'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)]'
                )}
              >
                Génération IA (7 formats)
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('manual')}
                className={cn(
                  'h-8 rounded-lg text-[12.5px] font-medium',
                  createMode === 'manual'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)]'
                )}
              >
                Création manuelle
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--foreground)]">
                  Titre du deck
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Ex : Théorèmes d'analyse & limites"
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--foreground)]">
                  Matière
                </label>
                <select
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
                >
                  {profile.subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Link to a chapter from Matières & Cours */}
            {activeChapters.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[var(--foreground)]">
                    Lier à un chapitre (optionnel)
                  </label>
                  <select
                    value={draftChapterId}
                    onChange={(e) => {
                      setDraftChapterId(e.target.value);
                      setDraftSourceFileId('');
                    }}
                    className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
                  >
                    <option value="">Aucun chapitre lié</option>
                    {activeChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.subject} · {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                {createMode === 'ai' && selectedChapterFiles.length > 0 && (
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[var(--foreground)]">
                      Document du chapitre (optionnel)
                    </label>
                    <select
                      value={draftSourceFileId}
                      onChange={(e) => setDraftSourceFileId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
                    >
                      <option value="">Utiliser le texte ci-dessous</option>
                      {selectedChapterFiles.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {createMode === 'ai' && (
              <>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[var(--foreground)]">
                    Note de résumé, cours ou thème à transformer en cartes
                  </label>
                  <textarea
                    value={draftSourceText}
                    onChange={(e) => setDraftSourceText(e.target.value)}
                    rows={4}
                    placeholder="Colle ta fiche, ton résumé de cours ou indique un thème précis..."
                    className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[13px] text-[var(--foreground)]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[var(--foreground)]">
                      Formats souhaités (7 types disponibles)
                    </span>
                    <span className="font-mono text-[var(--muted-foreground)] tabular-nums">
                      {draftCount} cartes
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_CARD_TYPES.map((t) => {
                      const active = draftTypes.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            setDraftTypes((prev) =>
                              prev.includes(t)
                                ? prev.filter((x) => x !== t)
                                : [...prev, t]
                            )
                          }
                          className={cn(
                            'h-8 rounded-lg border px-2.5 text-[12px] font-medium transition-colors',
                            active
                              ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                              : 'border-[var(--border)] text-[var(--muted-foreground)]'
                          )}
                        >
                          {FLASHCARD_TYPE_LABELS[t]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <span className="text-[12px] text-[var(--muted-foreground)]">
                      Nombre de cartes :
                    </span>
                    {[4, 6, 8, 12].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDraftCount(n)}
                        className={cn(
                          'h-7 rounded-lg border px-2.5 text-[12px] font-mono tabular-nums',
                          draftCount === n
                            ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                            : 'border-[var(--border)] text-[var(--muted-foreground)]'
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {genError && (
              <div className="rounded-xl border border-[var(--destructive)]/40 bg-[var(--destructive)]/10 px-3 py-2 text-[12.5px] text-[var(--destructive)]">
                {genError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="h-9 rounded-xl border border-[var(--border)] px-3.5 text-[13px] font-medium text-[var(--foreground)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)] disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2Icon className="size-4 animate-spin" />
                    <span>Génération en cours...</span>
                  </>
                ) : createMode === 'ai' ? (
                  <>
                    <SparklesIcon className="size-4" />
                    <span>Générer le deck</span>
                  </>
                ) : (
                  <>
                    <CheckIcon className="size-4" />
                    <span>Créer le deck</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Deck Editor Modal (Add / Delete Cards across all 7 formats) */}
      {editingDeck && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
              <div>
                <div className="text-[15px] font-semibold text-[var(--foreground)]">
                  Éditer · {editingDeck.title}
                </div>
                <div className="text-[11.5px] text-[var(--muted-foreground)]">
                  {editingDeck.subject} · {editingDeck.cards.length} carte{editingDeck.cards.length > 1 ? 's' : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingDeckId(null)}
                className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
              >
                <XIcon className="size-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Add new card form */}
              <form
                onSubmit={handleAddCardToEditingDeck}
                className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--foreground)]">
                    Ajouter une carte (7 formats)
                  </span>
                  <select
                    value={newCardType}
                    onChange={(e) =>
                      setNewCardType(e.target.value as FlashcardType)
                    }
                    className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12px] text-[var(--foreground)]"
                  >
                    {ALL_CARD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {FLASHCARD_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <textarea
                  value={newCardPrompt}
                  onChange={(e) => setNewCardPrompt(e.target.value)}
                  rows={2}
                  placeholder={
                    newCardType === 'cloze'
                      ? 'Phrase à trous avec {{mot clé}} (ex : La dérivée de ln(x) est {{1/x}})'
                      : 'Question, affirmation ou consigne...'
                  }
                  className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 text-[13px] text-[var(--foreground)]"
                />

                {newCardType === 'qcm' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {newCardChoices.map((c, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="qcmCorrect"
                          checked={newCardCorrectIdx === idx}
                          onChange={() => setNewCardCorrectIdx(idx)}
                          aria-label={`Bonne réponse ${idx + 1}`}
                        />
                        <input
                          type="text"
                          value={c}
                          onChange={(e) =>
                            setNewCardChoices((prev) =>
                              prev.map((x, i) => (i === idx ? e.target.value : x))
                            )
                          }
                          placeholder={`Choix ${idx + 1}`}
                          className="h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12.5px]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {newCardType === 'true_false' && (
                  <div className="flex items-center gap-3 text-[13px]">
                    <span className="text-[var(--muted-foreground)]">
                      Réponse attendue :
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewCardIsTrue(true)}
                      className={cn(
                        'h-8 rounded-lg border px-3 font-medium',
                        newCardIsTrue
                          ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                          : 'border-[var(--border)]'
                      )}
                    >
                      Vrai
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewCardIsTrue(false)}
                      className={cn(
                        'h-8 rounded-lg border px-3 font-medium',
                        !newCardIsTrue
                          ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                          : 'border-[var(--border)]'
                      )}
                    >
                      Faux
                    </button>
                  </div>
                )}

                {newCardType === 'ordering' && (
                  <textarea
                    value={newCardOrderLines}
                    onChange={(e) => setNewCardOrderLines(e.target.value)}
                    rows={3}
                    placeholder="Étapes dans le bon ordre (une par ligne)..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 text-[12.5px]"
                  />
                )}

                {newCardType === 'matching' && (
                  <textarea
                    value={newCardMatchLines}
                    onChange={(e) => setNewCardMatchLines(e.target.value)}
                    rows={3}
                    placeholder="Paires à associer au format Élément = Correspondance (une par ligne)..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 text-[12.5px]"
                  />
                )}

                {newCardType === 'code_formula' && (
                  <select
                    value={newCardCodeLang}
                    onChange={(e) => setNewCardCodeLang(e.target.value)}
                    className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12px]"
                  >
                    <option value="latex">Formule LaTeX</option>
                    <option value="python">Python</option>
                    <option value="javascript">JavaScript</option>
                  </select>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newCardAnswer}
                    onChange={(e) => setNewCardAnswer(e.target.value)}
                    placeholder="Réponse / justification..."
                    className="h-9 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-[12.5px]"
                  />
                  <input
                    type="text"
                    value={newCardTrap}
                    onChange={(e) => setNewCardTrap(e.target.value)}
                    placeholder="Piège à éviter (optionnel)..."
                    className="h-9 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-[12.5px]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-[12px] font-medium text-[var(--primary-foreground)]"
                  >
                    <PlusIcon className="size-3.5" />
                    <span>Ajouter la carte</span>
                  </button>
                </div>
              </form>

              {/* Existing cards list */}
              <div className="space-y-2">
                <div className="text-[12.5px] font-semibold text-[var(--foreground)]">
                  Cartes du deck
                </div>
                {editingDeck.cards.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border)] py-8 text-center text-[13px] text-[var(--muted-foreground)]">
                    Aucune carte dans ce deck. Ajoute ta première carte ci-dessus.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--background)]">
                    {editingDeck.cards.map((card, i) => (
                      <div
                        key={card.id}
                        className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-medium text-[var(--primary)]">
                            #{i + 1} · {FLASHCARD_TYPE_LABELS[card.type]}
                          </div>
                          <div className="mt-0.5 text-[13px] font-medium text-[var(--foreground)]">
                            {card.prompt}
                          </div>
                          <div className="mt-0.5 truncate text-[12px] text-[var(--muted-foreground)]">
                            Réponse : {card.answer}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDeck({
                              ...editingDeck,
                              cards: editingDeck.cards.filter(
                                (c) => c.id !== card.id
                              ),
                              updatedAt: Date.now(),
                            })
                          }
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
                          title="Supprimer la carte"
                        >
                          <Trash2Icon className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
