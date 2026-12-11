import { BookOpenCheckIcon, LayersIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../lib/utils';
import type { StudentProfile, StudyToolId } from '../types/chat';
import type {
  CourseChapter,
  FlashcardDeck,
  ReviewRating,
  StudyDocItem,
} from '../types/xelup';
import { FlashcardsStudio } from './FlashcardsStudio';
import { StudyDocsView } from './StudyDocsView';

interface AnnalesCartesViewProps {
  profile: StudentProfile;
  chapters: CourseChapter[];
  decks: FlashcardDeck[];
  communityDecks: FlashcardDeck[];
  savedDocIds: string[];
  subjectColors?: Record<string, string>;
  stepColors?: string[];
  onUpdateSubjectColor?: (subject: string, color: string) => void;
  onToggleSaveDoc: (docId: string) => void;
  onAddDocToChapter: (doc: StudyDocItem, chapterId: string) => void;
  onLaunchFocusForDoc: (doc: StudyDocItem) => void;
  onGenerateSimilarInNova: (
    subject: string,
    prompt: string,
    tool?: StudyToolId
  ) => void;
  onCreateDeck: (deck: FlashcardDeck) => void;
  onUpdateDeck: (deck: FlashcardDeck) => void;
  onDeleteDeck: (deckId: string) => void;
  onCloneCommunityDeck: (deck: FlashcardDeck) => FlashcardDeck;
  onCardReviewed?: (deckId: string, cardId: string, rating: ReviewRating) => void;
}

export function AnnalesCartesView({
  profile,
  chapters,
  decks,
  communityDecks,
  savedDocIds,
  subjectColors,
  stepColors,
  onUpdateSubjectColor,
  onToggleSaveDoc,
  onAddDocToChapter,
  onLaunchFocusForDoc,
  onGenerateSimilarInNova,
  onCreateDeck,
  onUpdateDeck,
  onDeleteDeck,
  onCloneCommunityDeck,
  onCardReviewed,
}: AnnalesCartesViewProps) {
  const [activeTab, setActiveTab] = useState<'docs' | 'decks'>('docs');
  const [pendingReviewDeckId, setPendingReviewDeckId] = useState<string | null>(
    null
  );

  const activeDecks = decks.filter((d) => !d.archivedAt);
  const dueCardsTotal = activeDecks.reduce(
    (sum, d) =>
      sum + d.cards.filter((c) => c.nextReviewAt <= Date.now()).length,
    0
  );

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 md:px-8">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
            Annales &amp; Cartes
          </h1>
          <p className="text-[12px] text-[var(--muted-foreground)] tabular-nums">
            Base d&apos;examens corrigés · {activeDecks.length} deck{activeDecks.length > 1 ? 's' : ''} · {dueCardsTotal} carte{dueCardsTotal > 1 ? 's' : ''} à réviser
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-[var(--muted)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-colors whitespace-nowrap',
              activeTab === 'docs'
                ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <BookOpenCheckIcon className="size-3.5" />
            <span>Base d&apos;annales</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('decks')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-colors whitespace-nowrap',
              activeTab === 'decks'
                ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <LayersIcon className="size-3.5" />
            <span>Flashcards ({activeDecks.length})</span>
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 pb-20 md:px-8">
        {activeTab === 'docs' ? (
          <StudyDocsView
            profile={profile}
            chapters={chapters}
            savedDocIds={savedDocIds}
            subjectColors={subjectColors}
            stepColors={stepColors}
            onToggleSaveDoc={onToggleSaveDoc}
            onAddDocToChapter={onAddDocToChapter}
            onLaunchFocusForDoc={onLaunchFocusForDoc}
            onGenerateSimilarInNova={onGenerateSimilarInNova}
            onDeckGenerated={(newDeck) => {
              onCreateDeck(newDeck);
              setPendingReviewDeckId(newDeck.id);
              setActiveTab('decks');
            }}
          />
        ) : (
          <FlashcardsStudio
            profile={profile}
            decks={decks}
            communityDecks={communityDecks}
            chapters={chapters}
            subjectColors={subjectColors}
            stepColors={stepColors}
            onUpdateSubjectColor={onUpdateSubjectColor}
            initialReviewDeckId={pendingReviewDeckId}
            onConsumeInitialDeckId={() => setPendingReviewDeckId(null)}
            onCreateDeck={onCreateDeck}
            onUpdateDeck={onUpdateDeck}
            onDeleteDeck={onDeleteDeck}
            onCloneCommunityDeck={onCloneCommunityDeck}
            onCardReviewed={onCardReviewed}
          />
        )}
      </div>
    </div>
  );
}
