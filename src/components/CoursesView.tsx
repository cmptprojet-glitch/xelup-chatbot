import {
  BookOpenIcon,
  CheckIcon,
  DownloadIcon,
  EyeIcon,
  FileCode2Icon,
  FileImageIcon,
  FilePlus2Icon,
  FileTextIcon,
  FolderPlusIcon,
  PenLineIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  getSubjectColor,
  hexToSoftBg,
  SUBJECT_COLOR_PRESETS,
} from '../lib/subjectColors';
import { cn, formatFileSize } from '../lib/utils';
import type { Attachment, StudentProfile, StudyToolId } from '../types/chat';
import type { CourseChapter, CourseFile } from '../types/xelup';
import { MarkdownContent } from './MarkdownContent';
import { SubjectIcon } from './SubjectIcon';
import { toast } from './Toast';

const MAX_COURSE_FILE_BYTES = 10 * 1024 * 1024;

const TRASH_RETENTION_DAYS = 30;
const MS_PER_DAY = 86_400_000;

interface CoursesViewProps {
  profile: StudentProfile;
  chapters: CourseChapter[];
  subjectColors?: Record<string, string>;
  stepColors?: string[];
  onUpdateSubjectColor?: (subject: string, color: string) => void;
  onCreateChapter: (subject: string, title: string, sequence: string) => void;
  onRenameChapter: (chapterId: string, newTitle: string) => void;
  onTrashChapter: (chapterId: string) => void;
  onRestoreChapter: (chapterId: string) => void;
  onPurgeChapter: (chapterId: string) => void;
  onAddFilesToChapter: (chapterId: string, files: CourseFile[]) => void;
  onDeleteFileFromChapter: (chapterId: string, fileId: string) => void;
  onSendFileToNova: (
    subject: string,
    file: CourseFile,
    prompt?: string,
    tool?: StudyToolId
  ) => void;
}

function readBrowserFile(file: File): Promise<CourseFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const isText =
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json|py|js|ts)$/i.test(file.name);
      let textContent: string | undefined;
      if (isText) {
        try {
          const comma = dataUrl.indexOf(',');
          if (comma !== -1) {
            textContent = decodeURIComponent(
              escape(atob(dataUrl.slice(comma + 1)))
            );
          }
        } catch {
          // ignore decode error
        }
      }
      resolve({
        id: `cfile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        textContent,
        source: 'upload',
        createdAt: Date.now(),
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function CourseFileIcon({ mimeType, name }: { mimeType: string; name: string }) {
  if (mimeType.startsWith('image/')) return <FileImageIcon className="size-4" />;
  if (/\.(py|js|ts|tsx|html|css|sql|json)$/i.test(name)) {
    return <FileCode2Icon className="size-4" />;
  }
  return <FileTextIcon className="size-4" />;
}

export function CoursesView({
  profile,
  chapters,
  subjectColors,
  stepColors,
  onUpdateSubjectColor,
  onCreateChapter,
  onRenameChapter,
  onTrashChapter,
  onRestoreChapter,
  onPurgeChapter,
  onAddFilesToChapter,
  onDeleteFileFromChapter,
  onSendFileToNova,
}: CoursesViewProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [showTrash, setShowTrash] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  // Create chapter modal/inline state
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [newChapterSeq, setNewChapterSeq] = useState('Chapitre 1');
  const [newChapterSubject, setNewChapterSubject] = useState(
    profile.subjects[0] ?? 'Mathématiques'
  );

  // Rename chapter inline
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  // Drag & drop highlight
  const [dragOverChapterId, setDragOverChapterId] = useState<string | null>(null);

  // Hidden file input per upload trigger
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetChapterRef = useRef<string | null>(null);

  // New Markdown note modal
  const [noteTargetChapterId, setNoteTargetChapterId] = useState<string | null>(
    null
  );
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  // File Preview modal
  const [previewData, setPreviewData] = useState<{
    chapter: CourseChapter;
    file: CourseFile;
  } | null>(null);

  const activeChapters = chapters.filter((c) => c.deletedAt === null);
  const trashedChapters = chapters.filter((c) => c.deletedAt !== null);

  const visibleChapters = (showTrash ? trashedChapters : activeChapters).filter(
    (c) => {
      if (!showTrash && selectedSubject !== 'ALL' && c.subject !== selectedSubject) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.sequence.toLowerCase().includes(q) ||
        c.files.some(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.textContent?.toLowerCase().includes(q) ?? false)
        )
      );
    }
  );

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChapterTitle.trim()) return;
    const subj =
      selectedSubject !== 'ALL' ? selectedSubject : newChapterSubject;
    onCreateChapter(
      subj,
      newChapterTitle.trim(),
      newChapterSeq.trim() || 'Chapitre'
    );
    setNewChapterTitle('');
    setIsCreatingChapter(false);
  };

  const handleUploadTrigger = (chapterId: string) => {
    uploadTargetChapterRef.current = chapterId;
    fileInputRef.current?.click();
  };

  const processFilesForChapter = async (
    targetId: string,
    rawFiles: File[]
  ) => {
    const validToRead: File[] = [];
    const invalidNames: string[] = [];

    for (const file of rawFiles) {
      if (file.size === 0 || file.size > MAX_COURSE_FILE_BYTES) {
        invalidNames.push(
          file.size === 0
            ? `${file.name} (fichier vide)`
            : `${file.name} (> 10 Mo)`
        );
      } else {
        validToRead.push(file);
      }
    }

    if (invalidNames.length > 0) {
      toast.error('Échec du téléversement', {
        description: `${invalidNames[0]} n’a pas pu être importé.`,
        action: {
          label: 'Réessayer',
          onClick: () => handleUploadTrigger(targetId),
        },
      });
    }

    if (validToRead.length === 0) return;

    const results = await Promise.allSettled(validToRead.map(readBrowserFile));
    const succeeded: CourseFile[] = [];
    const failedFiles: File[] = [];

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        succeeded.push(res.value);
      } else {
        failedFiles.push(validToRead[idx]);
      }
    });

    if (succeeded.length > 0) {
      onAddFilesToChapter(targetId, succeeded);
      toast.success(
        succeeded.length > 1
          ? `${succeeded.length} documents ajoutés`
          : 'Document ajouté',
        {
          description:
            succeeded.length === 1 ? succeeded[0].name : undefined,
        }
      );
    }

    if (failedFiles.length > 0) {
      toast.error('Échec du téléversement', {
        description: `Impossible de lire ${failedFiles[0].name}.`,
        action: {
          label: 'Réessayer',
          onClick: () => void processFilesForChapter(targetId, failedFiles),
        },
      });
    }
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const targetId = uploadTargetChapterRef.current;
    if (!targetId || !e.target.files?.length) return;
    const rawFiles = Array.from(e.target.files);
    e.target.value = '';
    await processFilesForChapter(targetId, rawFiles);
  };

  const handleDropOnChapter = async (
    e: DragEvent<HTMLDivElement>,
    chapterId: string
  ) => {
    e.preventDefault();
    setDragOverChapterId(null);
    if (!e.dataTransfer.files?.length) return;
    await processFilesForChapter(chapterId, Array.from(e.dataTransfer.files));
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTargetChapterId || !noteTitle.trim()) return;
    const content = noteBody.trim() || `# ${noteTitle.trim()}\n`;
    const base64 = btoa(unescape(encodeURIComponent(content)));
    const fileName = `${noteTitle
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '_')}.md`;
    const noteFile: CourseFile = {
      id: `cfile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: fileName,
      mimeType: 'text/markdown',
      size: new Blob([content]).size,
      dataUrl: `data:text/markdown;base64,${base64}`,
      textContent: content,
      source: 'upload',
      createdAt: Date.now(),
    };
    onAddFilesToChapter(noteTargetChapterId, [noteFile]);
    toast.success('Note enregistrée', { description: noteFile.name });
    setNoteTargetChapterId(null);
    setNoteTitle('');
    setNoteBody('');
  };

  const handleDownloadFile = (file: CourseFile) => {
    const a = document.createElement('a');
    a.href = file.dataUrl;
    a.download = file.name;
    a.click();
  };

  const totalFilesCount = activeChapters.reduce(
    (sum, c) => sum + c.files.length,
    0
  );

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.csv,.json,.py,.js,.ts"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 md:px-8">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
            Matières & Cours
          </h1>
          <p className="text-[12px] text-[var(--muted-foreground)] tabular-nums">
            {activeChapters.length} chapitre{activeChapters.length > 1 ? 's' : ''} · {totalFilesCount} document{totalFilesCount > 1 ? 's' : ''} indexé{totalFilesCount > 1 ? 's' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un cours, PDF..."
              className="h-9 w-48 sm:w-64 rounded-xl border border-[var(--border)] bg-[var(--card)] pr-3 pl-8 text-[13px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowTrash((prev) => !prev)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0',
              showTrash
                ? 'border-[var(--destructive)]/50 bg-[var(--destructive)]/10 text-[var(--destructive)]'
                : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            )}
          >
            <TrashIcon className="size-3.5" />
            <span>Corbeille ({trashedChapters.length})</span>
          </button>

          {!showTrash && (
            <button
              type="button"
              onClick={() => {
                if (selectedSubject !== 'ALL') {
                  setNewChapterSubject(selectedSubject);
                }
                setIsCreatingChapter(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12.5px] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <FolderPlusIcon className="size-4" />
              <span>Nouveau chapitre</span>
            </button>
          )}
        </div>
      </header>

      {/* Subject Filter Strip */}
      {!showTrash && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)]/50 px-4 py-2.5 md:px-8">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSelectedSubject('ALL');
                setColorPickerOpen(false);
              }}
              className={cn(
                'h-8 rounded-lg px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0',
                selectedSubject === 'ALL'
                  ? 'bg-[var(--foreground)] text-[var(--background)]'
                  : 'text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]'
              )}
            >
              Toutes les matières
            </button>
            {profile.subjects.map((subj) => {
              const color = getSubjectColor(subj, subjectColors);
              const active = selectedSubject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setSelectedSubject(subj);
                    setColorPickerOpen(false);
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: hexToSoftBg(color, 0.16),
                          borderColor: color,
                          color: 'var(--foreground)',
                        }
                      : undefined
                  }
                  className={cn(
                    'inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0',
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

          {selectedSubject !== 'ALL' && onUpdateSubjectColor && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setColorPickerOpen((prev) => !prev)}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{
                    backgroundColor: getSubjectColor(
                      selectedSubject,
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
                      Couleur pour {selectedSubject}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {SUBJECT_COLOR_PRESETS.map((preset) => {
                        const isPicked =
                          getSubjectColor(selectedSubject, subjectColors).toLowerCase() ===
                          preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.label}
                            onClick={() => {
                              onUpdateSubjectColor(selectedSubject, preset.hex);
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
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 pb-20 md:px-8">
        <div className="mx-auto max-w-5xl space-y-5">
          {/* New Chapter Inline Form */}
          {isCreatingChapter && !showTrash && (
            <form
              onSubmit={handleCreateSubmit}
              className="rounded-2xl border border-[var(--primary)]/40 bg-[var(--card)] p-5 shadow-[var(--shadow-card)]"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
                  Créer un dossier de chapitre
                </h2>
                <button
                  type="button"
                  onClick={() => setIsCreatingChapter(false)}
                  className="rounded-lg p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select
                  value={selectedSubject !== 'ALL' ? selectedSubject : newChapterSubject}
                  disabled={selectedSubject !== 'ALL'}
                  onChange={(e) => setNewChapterSubject(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)] disabled:opacity-70"
                >
                  {profile.subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newChapterSeq}
                  onChange={(e) => setNewChapterSeq(e.target.value)}
                  placeholder="Séquence (ex : Chapitre 1)"
                  className="h-10 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
                />
                <input
                  type="text"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  placeholder="Titre du chapitre (ex : Dérivation et limites)"
                  autoFocus
                  className="h-10 sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13px] text-[var(--foreground)]"
                />
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingChapter(false)}
                  className="rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--primary)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
                >
                  Créer le chapitre
                </button>
              </div>
            </form>
          )}

          {showTrash && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)] px-4 py-3 text-[13px] text-[var(--muted-foreground)]">
              Les chapitres placés dans la corbeille sont automatiquement supprimés après 30 jours.
            </div>
          )}

          {/* Empty state */}
          {visibleChapters.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] px-6 py-14 text-center">
              <BookOpenIcon className="size-8 text-[var(--muted-foreground)] opacity-60" />
              <h2 className="mt-3 text-[15px] font-semibold text-[var(--foreground)]">
                {showTrash
                  ? 'La corbeille est vide'
                  : searchQuery
                    ? 'Aucun chapitre ou fichier ne correspond'
                    : 'Aucun chapitre pour le moment'}
              </h2>
              <p className="mt-1 max-w-md text-[13px] text-[var(--muted-foreground)]">
                {showTrash
                  ? 'Les chapitres supprimés apparaîtront ici pendant 30 jours avant suppression définitive.'
                  : 'Crée ton premier chapitre pour y déposer tes PDF, photos de cours et fiches générées par Nova AI.'}
              </p>
              {!showTrash && !searchQuery && (
                <button
                  type="button"
                  onClick={() => setIsCreatingChapter(true)}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)]"
                >
                  <PlusIcon className="size-4" />
                  <span>Créer un chapitre</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {visibleChapters.map((chapter) => {
                const isEditing = editingChapterId === chapter.id;
                const isDragOver = dragOverChapterId === chapter.id;
                const daysRemaining = chapter.deletedAt
                  ? Math.max(
                      0,
                      TRASH_RETENTION_DAYS -
                        Math.floor((Date.now() - chapter.deletedAt) / MS_PER_DAY)
                    )
                  : null;

                return (
                  <div
                    key={chapter.id}
                    onDragOver={(e) => {
                      if (!showTrash) {
                        e.preventDefault();
                        setDragOverChapterId(chapter.id);
                      }
                    }}
                    onDragLeave={() => setDragOverChapterId(null)}
                    onDrop={(e) => {
                      if (!showTrash) void handleDropOnChapter(e, chapter.id);
                    }}
                    className={cn(
                      'rounded-2xl border bg-[var(--card)] p-5 transition-colors',
                      isDragOver
                        ? 'border-[var(--primary)] bg-[var(--primary)]/5'
                        : 'border-[var(--border)]'
                    )}
                  >
                    {/* Chapter Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {(() => {
                          const subjColor = getSubjectColor(
                            chapter.subject,
                            subjectColors
                          );
                          return (
                            <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[var(--muted-foreground)]">
                              <span
                                className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                                style={{
                                  backgroundColor: hexToSoftBg(subjColor, 0.12),
                                  borderColor: hexToSoftBg(subjColor, 0.32),
                                  color: subjColor,
                                }}
                              >
                                <SubjectIcon
                                  subject={chapter.subject}
                                  subjectColors={subjectColors}
                                  className="size-3 shrink-0"
                                />
                                {chapter.subject}
                              </span>
                              <span>{chapter.sequence}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {chapter.files.length} fichier{chapter.files.length > 1 ? 's' : ''}
                              </span>
                              {daysRemaining !== null && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[var(--destructive)]">
                                    Expire dans {daysRemaining} j
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })()}

                        {isEditing ? (
                          <div className="mt-1.5 flex max-w-md items-center gap-2">
                            <input
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editingTitle.trim()) {
                                  onRenameChapter(chapter.id, editingTitle.trim());
                                  setEditingChapterId(null);
                                }
                                if (e.key === 'Escape') setEditingChapterId(null);
                              }}
                              autoFocus
                              className="h-8 flex-1 rounded-lg border border-[var(--ring)] bg-[var(--background)] px-2.5 text-[14px] font-semibold text-[var(--foreground)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editingTitle.trim()) {
                                  onRenameChapter(chapter.id, editingTitle.trim());
                                }
                                setEditingChapterId(null);
                              }}
                              className="rounded-lg p-1.5 text-[var(--primary)] hover:bg-[var(--accent)]"
                            >
                              <CheckIcon className="size-4" />
                            </button>
                          </div>
                        ) : (
                          <h3 className="mt-1 text-[16px] font-semibold text-[var(--foreground)]">
                            {chapter.title}
                          </h3>
                        )}
                      </div>

                      {/* Chapter actions */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {showTrash ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreChapter(chapter.id);
                                toast.success('Chapitre restauré', {
                                  description: chapter.title,
                                });
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                            >
                              <RotateCcwIcon className="size-3.5" />
                              <span>Restaurer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onPurgeChapter(chapter.id);
                                toast.warning('Chapitre supprimé définitivement', {
                                  description: chapter.title,
                                });
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--destructive)] px-3 text-[12px] font-medium text-white hover:opacity-90"
                            >
                              <Trash2Icon className="size-3.5" />
                              <span>Supprimer</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUploadTrigger(chapter.id)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] whitespace-nowrap"
                            >
                              <UploadIcon className="size-3.5" />
                              <span>Importer fichier</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteTargetChapterId(chapter.id);
                                setNoteTitle('');
                                setNoteBody('');
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] whitespace-nowrap"
                            >
                              <FilePlus2Icon className="size-3.5" />
                              <span>Nouvelle note</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingChapterId(chapter.id);
                                setEditingTitle(chapter.title);
                              }}
                              className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                              title="Renommer le chapitre"
                            >
                              <PenLineIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onTrashChapter(chapter.id);
                                toast.warning('Chapitre mis à la corbeille', {
                                  description: 'Suppression automatique dans 30 jours.',
                                  action: {
                                    label: 'Annuler',
                                    onClick: () => onRestoreChapter(chapter.id),
                                  },
                                });
                              }}
                              className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--destructive)]"
                              title="Mettre à la corbeille"
                            >
                              <Trash2Icon className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Files List or Drop Hint */}
                    {chapter.files.length === 0 ? (
                      <div className="mt-4 rounded-xl border border-dashed border-[var(--border)] px-4 py-5 text-center text-[12.5px] text-[var(--muted-foreground)]">
                        Glisse-dépose un PDF, une image de cours ou une note ici pour l&apos;indexer dans ce chapitre.
                      </div>
                    ) : (
                      <div className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--background)]">
                        {chapter.files.map((file) => (
                          <div
                            key={file.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewData({ chapter, file })}
                              className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            >
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--muted)] text-[var(--foreground)]">
                                <CourseFileIcon
                                  mimeType={file.mimeType}
                                  name={file.name}
                                />
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-medium text-[var(--foreground)] hover:underline">
                                  {file.name}
                                </div>
                                <div className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                                  {file.source === 'nova' ? 'Nova AI' : 'Importé'} ·{' '}
                                  {formatFileSize(file.size)}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewData({ chapter, file })}
                                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                                title="Aperçu"
                              >
                                <EyeIcon className="size-3.5" />
                                <span className="hidden sm:inline">Voir</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  onSendFileToNova(
                                    chapter.subject,
                                    file,
                                    `Analyse ce document de cours (« ${file.name} ») du chapitre « ${chapter.title} » : résume les notions clés et propose 3 questions de vérification.`,
                                    'explain'
                                  )
                                }
                                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-[var(--primary)] hover:bg-[var(--primary)]/10 whitespace-nowrap"
                                title="Réviser avec Nova AI"
                              >
                                <SparklesIcon className="size-3.5" />
                                <span className="hidden sm:inline">Nova AI</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDownloadFile(file)}
                                className="flex size-7 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                                title="Télécharger"
                              >
                                <DownloadIcon className="size-3.5" />
                              </button>

                              {!showTrash && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDeleteFileFromChapter(chapter.id, file.id)
                                  }
                                  className="flex size-7 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--destructive)]"
                                  title="Retirer le fichier"
                                >
                                  <Trash2Icon className="size-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Markdown Note Modal */}
      {noteTargetChapterId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveNote}
            className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[var(--foreground)]">
                Nouvelle note de cours
              </h3>
              <button
                type="button"
                onClick={() => setNoteTargetChapterId(null)}
                className="rounded-lg p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                <XIcon className="size-4" />
              </button>
            </div>
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Titre de la note (ex : Formules de trigonométrie)"
              autoFocus
              className="mt-3 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[13.5px] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
            <textarea
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              rows={8}
              placeholder="Écris ton cours ou colle tes notes en Markdown / LaTeX..."
              className="mt-3 w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-[13px] leading-relaxed text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTargetChapterId(null)}
                className="rounded-xl border border-[var(--border)] px-3.5 py-2 text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--primary)] px-4 py-2 text-[13px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
              >
                Enregistrer la note
              </button>
            </div>
          </form>
        </div>
      )}

      {/* File Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]">
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-[var(--foreground)]">
                  {previewData.file.name}
                </div>
                <div className="text-[11px] text-[var(--muted-foreground)]">
                  {previewData.chapter.subject} · {previewData.chapter.title}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const { chapter, file } = previewData;
                    setPreviewData(null);
                    onSendFileToNova(
                      chapter.subject,
                      file,
                      `Crée un tableau CSV de flashcards à partir de ce document (« ${file.name} »).`,
                      'flashcards'
                    );
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 text-[12px] font-medium text-[var(--primary-foreground)]"
                >
                  <SparklesIcon className="size-3.5" />
                  <span>Générer Flashcards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewData(null)}
                  className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5">
              {previewData.file.mimeType.startsWith('image/') ? (
                <img
                  src={previewData.file.dataUrl}
                  alt={previewData.file.name}
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-[70vh] rounded-xl border border-[var(--border)] object-contain"
                />
              ) : previewData.file.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewData.file.dataUrl}
                  title={previewData.file.name}
                  className="h-[68vh] w-full rounded-xl border border-[var(--border)]"
                />
              ) : previewData.file.textContent ? (
                <MarkdownContent
                  content={previewData.file.textContent}
                  stepColors={stepColors}
                />
              ) : (
                <div className="py-12 text-center text-[13px] text-[var(--muted-foreground)]">
                  Aperçu non pris en charge pour ce format. Utilise Télécharger ou envoie-le à Nova AI.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function courseFileToAttachment(file: CourseFile): Attachment {
  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size,
    dataUrl: file.dataUrl,
  };
}
