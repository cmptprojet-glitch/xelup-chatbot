import {
  BookOpenIcon,
  CheckIcon,
  FolderPlusIcon,
  LayersIcon,
  Loader2Icon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { StudentProfile } from '../types/chat';
import type { CourseChapter } from '../types/xelup';
import { MarkdownContent } from './MarkdownContent';
import { toast } from './Toast';

interface RevisionSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: StudentProfile;
  chapters: CourseChapter[];
  stepColors?: string[];
  initialSubject?: string;
  initialTitle?: string;
  initialSourceText?: string;
  initialDetailLevel?: DetailLevel;
  onSaveSheetToChapter: (chapterId: string, title: string, content: string) => void;
  onOpenInNova: (subject: string, title: string, content: string) => void;
  onGenerateFlashcardsFromSheet: (
    subject: string,
    title: string,
    content: string
  ) => Promise<void>;
  onSheetGenerated?: (subject: string, title: string) => void;
}

type DetailLevel = 'express' | 'complete' | 'formulas';

export function RevisionSheetModal({
  isOpen,
  onClose,
  profile,
  chapters,
  stepColors,
  initialSubject,
  initialTitle,
  initialSourceText,
  initialDetailLevel,
  onSaveSheetToChapter,
  onOpenInNova,
  onGenerateFlashcardsFromSheet,
  onSheetGenerated,
}: RevisionSheetModalProps) {
  const activeChapters = useMemo(
    () => chapters.filter((c) => c.deletedAt === null),
    [chapters]
  );

  const [subject, setSubject] = useState(
    initialSubject || profile.subjects[0] || 'Mathématiques'
  );
  const [title, setTitle] = useState(initialTitle || '');
  const [detailLevel, setDetailLevel] = useState<DetailLevel>(
    initialDetailLevel || 'complete'
  );
  const [sourceText, setSourceText] = useState(initialSourceText || '');
  const [targetChapterId, setTargetChapterId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialSubject) setSubject(initialSubject);
    if (initialTitle !== undefined) setTitle(initialTitle);
    if (initialSourceText !== undefined) setSourceText(initialSourceText);
    if (initialDetailLevel) setDetailLevel(initialDetailLevel);
  }, [isOpen, initialSubject, initialTitle, initialSourceText, initialDetailLevel]);

  const [generatedTitle, setGeneratedTitle] = useState('');
  const [generatedContent, setGeneratedContent] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isMakingCards, setIsMakingCards] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const matchingChapters = useMemo(() => {
    const bySubj = activeChapters.filter((c) => c.subject === subject);
    return bySubj.length > 0 ? bySubj : activeChapters;
  }, [activeChapters, subject]);

  useEffect(() => {
    if (!isOpen) return;
    if (!targetChapterId && matchingChapters.length > 0) {
      setTargetChapterId(matchingChapters[0].id);
    }
  }, [isOpen, matchingChapters, targetChapterId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoadFromChapterFile = (chapterId: string) => {
    const chap = activeChapters.find((c) => c.id === chapterId);
    if (!chap) return;
    const textFiles = chap.files.filter((f) => f.textContent && f.textContent.trim());
    if (textFiles.length === 0) {
      toast.info('Aucun texte exploitable dans ce chapitre', {
        description: 'Ajoute des notes ci-dessous ou génère directement à partir du titre.',
      });
      return;
    }
    const merged = textFiles
      .slice(0, 3)
      .map((f) => `### ${f.name}\n${f.textContent?.slice(0, 6000) ?? ''}`)
      .join('\n\n');
    setSourceText(merged);
    if (!title.trim()) setTitle(chap.title);
    toast.success(`Notes importées depuis « ${chap.title} »`);
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const effectiveTitle = title.trim() || `Fiche · ${subject}`;
    setIsGenerating(true);
    setSavedFlag(false);
    try {
      const res = await fetch('/api/revision-sheet/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: effectiveTitle,
          subject,
          level: profile.level,
          detailLevel,
          sourceText: sourceText.trim(),
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        content?: string;
        error?: string;
      };
      if (!res.ok || !data.content) {
        throw new Error(data.error || 'Génération de la fiche impossible');
      }
      setGeneratedTitle(data.title || effectiveTitle);
      setGeneratedContent(data.content);
      onSheetGenerated?.(subject, data.title || effectiveTitle);
      toast.success('Fiche de révision générée', {
        description: `${data.title || effectiveTitle} · ${subject}`,
      });
    } catch (err) {
      toast.error('Impossible de créer la fiche', {
        description:
          err instanceof Error ? err.message : 'Perturbation temporaire du serveur.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveChapter = () => {
    if (!generatedContent.trim() || !targetChapterId) return;
    onSaveSheetToChapter(
      targetChapterId,
      generatedTitle || title || `Fiche ${subject}`,
      generatedContent
    );
    setSavedFlag(true);
    toast.success('Fiche enregistrée dans Matières & Cours');
  };

  const handleCreateFlashcards = async () => {
    if (!generatedContent.trim()) return;
    setIsMakingCards(true);
    try {
      await onGenerateFlashcardsFromSheet(
        subject,
        generatedTitle || title || `Fiche ${subject}`,
        generatedContent
      );
      toast.success('Deck de flashcards créé à partir de votre fiche');
    } catch (err) {
      toast.error('Création de flashcards impossible', {
        description: err instanceof Error ? err.message : 'Réessayez dans un instant.',
      });
    } finally {
      setIsMakingCards(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revision-sheet-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
              <BookOpenIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="revision-sheet-modal-title"
                className="truncate text-[14.5px] font-semibold text-[var(--foreground)]"
              >
                Créateur de fiches de révision
              </h2>
              <p className="text-[11.5px] text-[var(--muted-foreground)]">
                Synthétisez un chapitre avec formules LaTeX, méthodes et pièges d&apos;examen.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12px] font-medium text-[var(--foreground)] hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300"
            aria-label="Quitter"
          >
            <XIcon className="size-3.5" />
            <span>Quitter</span>
          </button>
        </header>

        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left Form */}
          <form
            onSubmit={handleGenerate}
            className="space-y-4 border-b border-[var(--border)] p-5 lg:col-span-5 lg:border-r lg:border-b-0"
          >
            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              Matière
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
              >
                {['Général', ...profile.subjects.filter((s) => s !== 'Général')].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              Titre ou notion du chapitre
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex : Intégration par parties, Guerre froide, Métabolisme..."
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
              />
            </label>

            <div>
              <span className="block text-[12px] font-medium text-[var(--muted-foreground)]">
                Format de la fiche
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'express', label: 'Express' },
                    { id: 'complete', label: 'Complète' },
                    { id: 'formulas', label: 'Formules' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDetailLevel(opt.id)}
                    className={`h-9 rounded-xl border px-2 text-[12px] font-medium transition-colors ${
                      detailLevel === opt.id
                        ? 'border-[var(--primary)] bg-[var(--primary)]/12 text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {activeChapters.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-[var(--foreground)]">
                    Chapitre cible
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLoadFromChapterFile(targetChapterId)}
                    className="font-medium text-[var(--primary)] hover:underline"
                  >
                    Importer ses notes
                  </button>
                </div>
                <select
                  value={targetChapterId}
                  onChange={(e) => setTargetChapterId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-[12px] text-[var(--foreground)]"
                >
                  {matchingChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.subject} · {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              Notes ou extrait de cours (optionnel)
              <textarea
                rows={5}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Collez un extrait de cours, des définitions ou des points à inclure..."
                className="mt-1 w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
              />
            </label>

            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  <span>Rédaction de la fiche...</span>
                </>
              ) : (
                <>
                  <SparklesIcon className="size-4" />
                  <span>Générer la fiche</span>
                </>
              )}
            </button>
          </form>

          {/* Right Live Preview */}
          <div className="flex flex-col p-5 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
                Aperçu de la fiche
              </span>
              {generatedTitle && (
                <span className="rounded-lg bg-[var(--muted)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--foreground)]">
                  {generatedTitle}
                </span>
              )}
            </div>

            <div className="min-h-[280px] flex-1 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5 md:p-6">
              {generatedContent ? (
                <MarkdownContent content={generatedContent} stepColors={stepColors} />
              ) : (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-[13px] text-[var(--muted-foreground)]">
                  <BookOpenIcon className="mb-2 size-8 opacity-35" />
                  <p className="max-w-xs">
                    Renseigne un titre ou des notes à gauche puis clique sur « Générer la fiche ».
                  </p>
                </div>
              )}
            </div>

            {generatedContent && (
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                {targetChapterId && (
                  <button
                    type="button"
                    onClick={handleSaveChapter}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                  >
                    {savedFlag ? (
                      <CheckIcon className="size-3.5 text-emerald-500" />
                    ) : (
                      <FolderPlusIcon className="size-3.5 text-[var(--primary)]" />
                    )}
                    <span>
                      {savedFlag ? 'Enregistrée dans le chapitre' : 'Enregistrer dans le chapitre'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isMakingCards}
                  onClick={() => void handleCreateFlashcards()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] disabled:opacity-50"
                >
                  {isMakingCards ? (
                    <Loader2Icon className="size-3.5 animate-spin" />
                  ) : (
                    <LayersIcon className="size-3.5 text-[var(--primary)]" />
                  )}
                  <span>Générer Flashcards</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenInNova(
                      subject,
                      generatedTitle || title || `Fiche ${subject}`,
                      generatedContent
                    );
                    onClose();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[12px] font-semibold text-[var(--primary-foreground)] hover:opacity-90"
                >
                  <SparklesIcon className="size-3.5" />
                  <span>Réviser avec Nova AI</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
