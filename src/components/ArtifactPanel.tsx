import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Code2Icon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FolderPlusIcon,
  LayersIcon,
  Loader2Icon,
  PenLineIcon,
  PlayIcon,
  RotateCwIcon,
  XIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cn, parseCsv } from '../lib/utils';
import type { ArtifactItem } from '../types/chat';
import type { CourseChapter } from '../types/xelup';
import { MarkdownContent } from './MarkdownContent';
import { toast } from './Toast';

interface ArtifactPanelProps {
  artifact: ArtifactItem | null;
  chapters?: CourseChapter[];
  stepColors?: string[];
  onClose: () => void;
  onUpdateContent: (artifactId: string, newContent: string) => void;
  onSaveToChapter?: (artifact: ArtifactItem, chapterId: string) => void;
  onSaveToDecks?: (artifact: ArtifactItem) => Promise<void> | void;
}

export function ArtifactPanel({
  artifact,
  chapters = [],
  stepColors,
  onClose,
  onUpdateContent,
  onSaveToChapter,
  onSaveToDecks,
}: ArtifactPanelProps) {
  const [mode, setMode] = useState<'preview' | 'edit' | 'cards'>('preview');
  const [copied, setCopied] = useState(false);
  const [selectedVersionIdx, setSelectedVersionIdx] = useState<number>(0);
  const [codeOutput, setCodeOutput] = useState<string | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [savedToChapterName, setSavedToChapterName] = useState<string | null>(null);
  const [savingDeckState, setSavingDeckState] = useState<'idle' | 'saving' | 'saved'>('idle');

  useEffect(() => {
    if (artifact) {
      setSelectedVersionIdx(Math.max(0, artifact.versions.length - 1));
      setCodeOutput(null);
      setMode('preview');
      setCardIndex(0);
      setIsCardFlipped(false);
    }
  }, [artifact?.id, artifact?.versions.length]);

  useEffect(() => {
    if (!artifact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [artifact, onClose]);

  const activeContent = useMemo(() => {
    if (!artifact) return '';
    const v = artifact.versions[selectedVersionIdx];
    return v ? v.content : artifact.content;
  }, [artifact, selectedVersionIdx]);

  const csvRows = useMemo(() => {
    if (!artifact || artifact.kind !== 'sheet') return [];
    return parseCsv(activeContent);
  }, [artifact, activeContent]);

  const flashcardRows = useMemo(() => {
    if (csvRows.length < 2) return [];
    return csvRows.slice(1);
  }, [csvRows]);

  if (!artifact) return null;

  const isLatestVersion = selectedVersionIdx === artifact.versions.length - 1;
  const hasFlashcards = artifact.kind === 'sheet' && flashcardRows.length > 0;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeContent);
    setCopied(true);
    toast.success('Copié dans le presse-papiers');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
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
    const safeName = artifact.title
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '_')
      .replace(/^_+|_+$/g, '');
    const blob = new Blob([activeContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName || 'xelup_document'}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunJs = () => {
    const logs: string[] = [];
    const customConsole = {
      log: (...args: unknown[]) => logs.push(args.map((a) => String(a)).join(' ')),
      warn: (...args: unknown[]) =>
        logs.push(`WARN: ${args.map((a) => String(a)).join(' ')}`),
      error: (...args: unknown[]) =>
        logs.push(`ERR: ${args.map((a) => String(a)).join(' ')}`),
    };
    try {
      const fn = new Function('console', activeContent);
      const result = fn(customConsole);
      if (result !== undefined) {
        logs.push(String(result));
      }
      setCodeOutput(
        logs.length > 0 ? logs.join('\n') : '(Exécuté sans sortie console)'
      );
    } catch (err) {
      setCodeOutput(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const canRunJs =
    artifact.kind === 'code' &&
    (!artifact.language ||
      artifact.language.toLowerCase() === 'javascript' ||
      artifact.language.toLowerCase() === 'js');

  const safeCardIdx = Math.min(cardIndex, Math.max(0, flashcardRows.length - 1));
  const currentCard = flashcardRows[safeCardIdx];
  const headers = csvRows[0] ?? [];

  return (
    <section
      aria-label="Panneau d'artefact"
      className="fixed inset-0 z-40 flex flex-col border-l border-[var(--border)] bg-[var(--background)] md:static md:w-[56%] md:shrink-0"
    >
      {/* Header with hover-expanding icons and clear Quitter action */}
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)] px-4 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)]/10 text-[var(--primary)]">
            {artifact.kind === 'code' ? (
              <Code2Icon className="size-4" />
            ) : artifact.kind === 'sheet' ? (
              <FileSpreadsheetIcon className="size-4" />
            ) : (
              <FileTextIcon className="size-4" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-[var(--foreground)]">
              {artifact.title}
            </h2>
            <div className="text-[11px] text-[var(--muted-foreground)]">
              {artifact.kind === 'code'
                ? artifact.language || 'Code'
                : artifact.kind === 'sheet'
                  ? 'Tableau CSV'
                  : 'Fiche explicative'}
              {artifact.versions.length > 1
                ? ` · v${selectedVersionIdx + 1}/${artifact.versions.length}`
                : ''}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {artifact.versions.length > 1 && (
            <select
              value={selectedVersionIdx}
              onChange={(e) => setSelectedVersionIdx(Number(e.target.value))}
              className="h-8 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[12px] text-[var(--foreground)] tabular-nums"
              aria-label="Version de l'artefact"
            >
              {artifact.versions.map((v, idx) => (
                <option key={v.id} value={idx}>
                  v{idx + 1}
                </option>
              ))}
            </select>
          )}

          {artifact.kind !== 'code' && isLatestVersion && (
            <div className="flex items-center gap-0.5 rounded-lg bg-[var(--muted)] p-0.5">
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={cn(
                  'group/act inline-flex h-7 items-center rounded-md px-2 text-[12px] font-medium transition-all whitespace-nowrap',
                  mode === 'preview'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                )}
                title={artifact.kind === 'sheet' ? 'Tableau' : 'Aperçu'}
              >
                <EyeIcon className="size-3.5 shrink-0" />
                <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[80px] group-hover/act:opacity-100">
                  {artifact.kind === 'sheet' ? 'Tableau' : 'Aperçu'}
                </span>
              </button>

              {hasFlashcards && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('cards');
                    setIsCardFlipped(false);
                  }}
                  className={cn(
                    'group/act inline-flex h-7 items-center rounded-md px-2 text-[12px] font-medium transition-all whitespace-nowrap',
                    mode === 'cards'
                      ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                      : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  )}
                  title="Cartes"
                >
                  <LayersIcon className="size-3.5 shrink-0" />
                  <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[70px] group-hover/act:opacity-100">
                    Cartes
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMode('edit')}
                className={cn(
                  'group/act inline-flex h-7 items-center rounded-md px-2 text-[12px] font-medium transition-all whitespace-nowrap',
                  mode === 'edit'
                    ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                )}
                title="Éditer"
              >
                <PenLineIcon className="size-3.5 shrink-0" />
                <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[70px] group-hover/act:opacity-100">
                  Éditer
                </span>
              </button>
            </div>
          )}

          {canRunJs && (
            <button
              type="button"
              onClick={handleRunJs}
              className="group/act inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[12px] font-medium text-[var(--foreground)] transition-all hover:bg-[var(--accent)] whitespace-nowrap"
              title="Exécuter"
            >
              <PlayIcon className="size-3.5 shrink-0" />
              <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[80px] group-hover/act:opacity-100">
                Exécuter
              </span>
            </button>
          )}

          {onSaveToDecks && artifact.kind !== 'code' && (
            <button
              type="button"
              disabled={savingDeckState === 'saving'}
              onClick={async () => {
                const runSaveDeck = async () => {
                  setSavingDeckState('saving');
                  try {
                    await onSaveToDecks(artifact);
                    setSavingDeckState('saved');
                    toast.success('Deck créé dans Annales & Cartes', {
                      description: artifact.title,
                    });
                    setTimeout(() => setSavingDeckState('idle'), 2200);
                  } catch {
                    setSavingDeckState('idle');
                    toast.error('Échec de la création du deck', {
                      description: 'Nova AI n’a pas pu convertir ce document.',
                      action: {
                        label: 'Réessayer',
                        onClick: () => void runSaveDeck(),
                      },
                    });
                  }
                };
                await runSaveDeck();
              }}
              className="group/act inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[12px] font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/10 whitespace-nowrap disabled:opacity-60"
              title="Créer un deck de flashcards"
            >
              {savingDeckState === 'saving' ? (
                <Loader2Icon className="size-3.5 shrink-0 animate-spin" />
              ) : savingDeckState === 'saved' ? (
                <CheckIcon className="size-3.5 shrink-0" />
              ) : (
                <LayersIcon className="size-3.5 shrink-0" />
              )}
              <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[100px] group-hover/act:opacity-100">
                {savingDeckState === 'saving'
                  ? 'Création...'
                  : savingDeckState === 'saved'
                    ? 'Deck créé'
                    : 'Créer Deck'}
              </span>
            </button>
          )}

          {onSaveToChapter && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSaveMenu((prev) => !prev)}
                className="group/act inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[12px] font-medium text-[var(--foreground)] transition-all hover:bg-[var(--accent)] whitespace-nowrap"
                title="Classer dans Matières & Cours"
              >
                <FolderPlusIcon className="size-3.5 shrink-0" />
                <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[90px] group-hover/act:opacity-100">
                  {savedToChapterName ? 'Ajouté' : 'Classer'}
                </span>
              </button>

              {showSaveMenu && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowSaveMenu(false)}
                  />
                  <div className="absolute top-full right-0 z-30 mt-1.5 w-64 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-[var(--shadow-float)]">
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted-foreground)]">
                      Enregistrer dans un chapitre
                    </div>
                    {chapters.filter((c) => c.deletedAt === null).length === 0 ? (
                      <div className="px-2.5 py-2 text-[12px] text-[var(--muted-foreground)]">
                        Aucun chapitre actif. Crée-en un dans Matières &amp; Cours.
                      </div>
                    ) : (
                      <div className="max-h-56 overflow-y-auto space-y-0.5">
                        {chapters
                          .filter((c) => c.deletedAt === null)
                          .map((ch) => (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => {
                                onSaveToChapter(artifact, ch.id);
                                setSavedToChapterName(ch.title);
                                setShowSaveMenu(false);
                                toast.success('Enregistré dans le chapitre', {
                                  description: ch.title,
                                });
                                setTimeout(() => setSavedToChapterName(null), 2200);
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
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="group/act inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[12px] font-medium text-[var(--foreground)] transition-all hover:bg-[var(--accent)] whitespace-nowrap"
            title="Copier le texte"
          >
            {copied ? (
              <CheckIcon className="size-3.5 shrink-0 text-[var(--primary)]" />
            ) : (
              <CopyIcon className="size-3.5 shrink-0" />
            )}
            <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[70px] group-hover/act:opacity-100">
              {copied ? 'Copié' : 'Copier'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="group/act inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[12px] font-medium text-[var(--foreground)] transition-all hover:bg-[var(--accent)] whitespace-nowrap"
            title="Télécharger"
            aria-label="Télécharger"
          >
            <DownloadIcon className="size-3.5 shrink-0" />
            <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/act:ml-1.5 group-hover/act:max-w-[95px] group-hover/act:opacity-100">
              Télécharger
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12px] font-medium text-[var(--foreground)] transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300 whitespace-nowrap"
            title="Quitter la fiche (Échap)"
            aria-label="Quitter le panneau"
          >
            <XIcon className="size-3.5 shrink-0" />
            <span>Quitter</span>
          </button>
        </div>
      </header>

      {/* Content body */}
      <div className="flex-1 overflow-y-auto px-5 py-6 md:px-9 md:py-8">
        {mode === 'edit' && isLatestVersion && artifact.kind !== 'code' ? (
          <textarea
            value={artifact.content}
            onChange={(e) => onUpdateContent(artifact.id, e.target.value)}
            className="h-full min-h-[420px] w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 font-mono text-[13px] leading-relaxed text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
          />
        ) : mode === 'cards' && hasFlashcards && currentCard ? (
          <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-6">
            <div className="mb-4 text-[12px] font-medium text-[var(--muted-foreground)] tabular-nums">
              Carte {safeCardIdx + 1} sur {flashcardRows.length}
            </div>

            <button
              type="button"
              onClick={() => setIsCardFlipped((prev) => !prev)}
              className="flex min-h-[260px] w-full flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-[var(--shadow-card)] transition-transform active:scale-[0.99]"
            >
              <span className="mb-3 text-[11px] font-semibold tracking-wide text-[var(--primary)]">
                {isCardFlipped ? headers[1] || 'Réponse' : headers[0] || 'Question'}
              </span>
              <p className="text-[17px] font-medium leading-relaxed text-[var(--foreground)]">
                {isCardFlipped ? currentCard[1] || '' : currentCard[0] || ''}
              </p>

              {isCardFlipped && currentCard[2] && (
                <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-4 py-2.5 text-[13px] text-[var(--muted-foreground)]">
                  <span className="font-semibold text-[var(--foreground)]">
                    {headers[2] || 'Piège à éviter'} :{' '}
                  </span>
                  {currentCard[2]}
                </div>
              )}

              <span className="mt-6 inline-flex items-center gap-1.5 text-[12px] text-[var(--muted-foreground)]">
                <RotateCwIcon className="size-3.5" />
                <span>Cliquer pour retourner</span>
              </span>
            </button>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={safeCardIdx === 0}
                onClick={() => {
                  setCardIndex((prev) => Math.max(0, prev - 1));
                  setIsCardFlipped(false);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 text-[13px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:opacity-40"
              >
                <ChevronLeftIcon className="size-4" />
                <span>Précédente</span>
              </button>
              <button
                type="button"
                disabled={safeCardIdx >= flashcardRows.length - 1}
                onClick={() => {
                  setCardIndex((prev) =>
                    Math.min(flashcardRows.length - 1, prev + 1)
                  );
                  setIsCardFlipped(false);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <span>Suivante</span>
                <ChevronRightIcon className="size-4" />
              </button>
            </div>
          </div>
        ) : artifact.kind === 'code' ? (
          <div className="space-y-4">
            <textarea
              value={isLatestVersion ? artifact.content : activeContent}
              readOnly={!isLatestVersion}
              onChange={(e) => {
                if (isLatestVersion) onUpdateContent(artifact.id, e.target.value);
              }}
              spellCheck={false}
              className="min-h-[420px] w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--muted)] p-4 font-mono text-[13px] leading-relaxed text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
            {codeOutput !== null && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
                <div className="mb-1.5 text-[11px] font-medium text-[var(--muted-foreground)]">
                  Sortie d&apos;exécution
                </div>
                <pre className="overflow-x-auto font-mono text-[12.5px] leading-relaxed text-[var(--foreground)] whitespace-pre-wrap">
                  {codeOutput}
                </pre>
              </div>
            )}
          </div>
        ) : artifact.kind === 'sheet' ? (
          <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--card)]">
            {csvRows.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[var(--muted-foreground)]">
                Tableau vide
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--muted)]">
                    <th className="w-10 border-r border-[var(--border)] px-3 py-2.5 text-center text-[11px] font-medium text-[var(--muted-foreground)]">
                      #
                    </th>
                    {csvRows[0].map((header, colIdx) => (
                      <th
                        key={colIdx}
                        className="border-r border-[var(--border)] px-3.5 py-2.5 font-semibold text-[var(--foreground)] last:border-r-0"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvRows.slice(1).map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--muted)]/50"
                    >
                      <td className="border-r border-[var(--border)] px-3 py-2 text-center text-[11px] text-[var(--muted-foreground)]">
                        {rowIdx + 1}
                      </td>
                      {csvRows[0].map((_, colIdx) => (
                        <td
                          key={colIdx}
                          className="border-r border-[var(--border)] px-3.5 py-2.5 align-top text-[var(--foreground)] last:border-r-0"
                        >
                          {row[colIdx] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-[var(--shadow-card)] md:p-8">
            <MarkdownContent content={activeContent} stepColors={stepColors} />
          </div>
        )}
      </div>
    </section>
  );
}
