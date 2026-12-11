/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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
  GridIcon,
  ListIcon,
  PaletteIcon,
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
          // ignore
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
  if (mimeType.startsWith('image/')) return <FileImageIcon className="size-4 text-emerald-400" />;
  if (/\.(py|js|ts|tsx|html|css|sql|json)$/i.test(name)) {
    return <FileCode2Icon className="size-4 text-cyan-400" />;
  }
  return <FileTextIcon className="size-4 text-emerald-300" />;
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [tintMode, setTintMode] = useState<'mint' | 'lav'>('mint');
  const [sortBy, setSortBy] = useState<'name' | 'files' | 'recent'>('name');

  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [newChapterSeq, setNewChapterSeq] = useState('Chapitre 1');
  const [newChapterSubject, setNewChapterSubject] = useState(
    profile.subjects[0] ?? 'Mathématiques'
  );

  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [dragOverChapterId, setDragOverChapterId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetChapterRef = useRef<string | null>(null);

  const [noteTargetChapterId, setNoteTargetChapterId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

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

  const sortedChapters = [...visibleChapters].sort((a, b) => {
    if (sortBy === 'name') return a.title.localeCompare(b.title);
    if (sortBy === 'files') return b.files.length - a.files.length;
    return b.createdAt - a.createdAt;
  });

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
    for (const file of rawFiles) {
      if (file.size > 0 && file.size <= MAX_COURSE_FILE_BYTES) {
        validToRead.push(file);
      }
    }
    if (validToRead.length === 0) return;
    const results = await Promise.allSettled(validToRead.map(readBrowserFile));
    const succeeded: CourseFile[] = [];
    results.forEach((res) => {
      if (res.status === 'fulfilled') succeeded.push(res.value);
    });
    if (succeeded.length > 0) {
      onAddFilesToChapter(targetId, succeeded);
      toast.success(
        succeeded.length > 1
          ? `${succeeded.length} documents ajoutés`
          : 'Document ajouté'
      );
    }
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const targetId = uploadTargetChapterRef.current;
    if (!targetId || !e.target.files?.length) return;
    const rawFiles = Array.from(e.target.files);
    e.target.value = '';
    await processFilesForChapter(targetId, rawFiles);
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
    <div className="flex flex-1 flex-col bg-black text-white overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.csv,.json,.py,.js,.ts"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Cables / Shelf Toolbar */}
      <header className="flex h-[88px] shrink-0 items-center justify-between gap-4 border-b border-white/10 px-6 bg-black">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-[22px] font-medium tracking-tight text-white">
              {selectedSubject === 'ALL' ? 'Matières & Cours' : selectedSubject}
            </h1>
            <p className="text-[13px] text-white/50">
              {selectedSubject === 'ALL'
                ? 'Studio / Matières & Cours'
                : `Studio / Matières / ${selectedSubject}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher des fichiers..."
              className="h-10 w-64 rounded-xl border border-white/10 bg-black/50 pl-10 pr-4 text-[13px] text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          {/* Sort selector */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'files' | 'recent')}
            className="h-10 rounded-xl border border-white/10 bg-black/50 px-3 text-[13px] text-white focus:outline-none"
          >
            <option value="name" className="bg-black text-white">Trier par nom</option>
            <option value="files" className="bg-black text-white">Trier par nombre de fichiers</option>
            <option value="recent" className="bg-black text-white">Trier par récents</option>
          </select>

          {/* Grid / List Toggle */}
          <div className="flex h-10 items-center gap-1 rounded-xl border border-white/10 bg-black/50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={cn(
                'flex size-8 items-center justify-center rounded-lg transition-colors',
                viewMode === 'grid' ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'
              )}
              title="Vue grille"
            >
              <GridIcon className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                'flex size-8 items-center justify-center rounded-lg transition-colors',
                viewMode === 'list' ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'
              )}
              title="Vue liste"
            >
              <ListIcon className="size-4" />
            </button>
          </div>

          {/* Tint Switch */}
          <button
            type="button"
            onClick={() => setTintMode((prev) => (prev === 'mint' ? 'lav' : 'mint'))}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-black/50 px-3.5 text-[13px] text-white/80 hover:text-white"
          >
            <span>Tint</span>
            <span
              className="size-4 rounded-full border border-white/20 shadow-sm"
              style={{
                backgroundColor: tintMode === 'mint' ? '#2fd16b' : '#2ab8d0',
              }}
            />
          </button>

          <button
            type="button"
            onClick={() => setShowTrash((prev) => !prev)}
            className={cn(
              'inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-medium transition-colors',
              showTrash
                ? 'border-red-500/50 bg-red-500/10 text-red-400'
                : 'border-white/10 bg-black/50 text-white/70 hover:text-white'
            )}
          >
            <TrashIcon className="size-4" />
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
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-[13px] font-medium text-white hover:bg-emerald-500 transition-opacity"
            >
              <FolderPlusIcon className="size-4" />
              <span>Nouveau chapitre</span>
            </button>
          )}
        </div>
      </header>

      {/* Subject Filter Bar & Color Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black px-6 py-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setSelectedSubject('ALL');
              setColorPickerOpen(false);
            }}
            className={cn(
              'h-9 rounded-xl px-3.5 text-[13px] font-medium transition-colors whitespace-nowrap',
              selectedSubject === 'ALL'
                ? 'bg-white text-black font-semibold'
                : 'text-white/60 hover:bg-white/10 hover:text-white'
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
                        backgroundColor: hexToSoftBg(color, 0.25),
                        borderColor: color,
                      }
                    : undefined
                }
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium transition-colors whitespace-nowrap',
                  active
                    ? 'border text-white font-semibold shadow-md'
                    : 'border-transparent text-white/70 hover:bg-white/10 hover:text-white'
                )}
              >
                <SubjectIcon
                  subject={subj}
                  subjectColors={subjectColors}
                  className="size-4 shrink-0"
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
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/15 bg-black/60 px-3 text-[12.5px] font-medium text-white hover:bg-white/10"
            >
              <PaletteIcon className="size-4 text-emerald-400" />
              <span>Changer couleur</span>
              <span
                className="size-3 rounded-full"
                style={{
                  backgroundColor: getSubjectColor(selectedSubject, subjectColors),
                }}
              />
            </button>
            {colorPickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setColorPickerOpen(false)}
                />
                <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-white/15 bg-[#0c110f] p-3 shadow-2xl">
                  <div className="mb-2.5 text-[11px] font-medium text-white/50">
                    Palette pour {selectedSubject}
                  </div>
                  <div className="grid grid-cols-5 gap-2">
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
                            'flex size-8 items-center justify-center rounded-full border transition-transform hover:scale-110',
                            isPicked ? 'border-white ring-2 ring-white/30' : 'border-transparent'
                          )}
                          style={{ backgroundColor: preset.hex }}
                        >
                          {isPicked && <CheckIcon className="size-4 text-black" />}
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

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto bg-black p-6 pb-24">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* Create Chapter Modal / Form */}
          {isCreatingChapter && !showTrash && (
            <form
              onSubmit={handleCreateSubmit}
              className="rounded-2xl border border-emerald-500/40 bg-[#0c110f] p-6 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-white">
                  Créer un dossier de chapitre
                </h2>
                <button
                  type="button"
                  onClick={() => setIsCreatingChapter(false)}
                  className="rounded-lg p-1 text-white/50 hover:text-white"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <select
                  value={selectedSubject !== 'ALL' ? selectedSubject : newChapterSubject}
                  disabled={selectedSubject !== 'ALL'}
                  onChange={(e) => setNewChapterSubject(e.target.value)}
                  className="h-10 rounded-xl border border-white/15 bg-black px-3 text-[13px] text-white disabled:opacity-70"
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
                  className="h-10 rounded-xl border border-white/15 bg-black px-3 text-[13px] text-white"
                />
                <input
                  type="text"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  placeholder="Titre du chapitre..."
                  autoFocus
                  className="h-10 sm:col-span-2 rounded-xl border border-white/15 bg-black px-3 text-[13px] text-white"
                />
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingChapter(false)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-[13px] font-medium text-white hover:bg-white/10"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4.5 py-2 text-[13px] font-medium text-white hover:bg-emerald-500"
                >
                  Créer le chapitre
                </button>
              </div>
            </form>
          )}

          {/* If ALL subjects selected and not searching/trash: show Subject Folders Grid */}
          {selectedSubject === 'ALL' && !showTrash && !searchQuery.trim() ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {profile.subjects.map((subj) => {
                const subjChapters = activeChapters.filter((c) => c.subject === subj);
                const totalFiles = subjChapters.reduce((sum, c) => sum + c.files.length, 0);
                const subjColor = getSubjectColor(subj, subjectColors);
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className="group relative flex flex-col items-center rounded-2xl border border-white/10 bg-[#0c110f]/90 p-6 text-center transition-all hover:border-white/25 hover:scale-[1.02] shadow-2xl"
                    style={{
                      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 16px 32px -10px rgba(0,0,0,0.8)`,
                    }}
                  >
                    <div
                      className="absolute inset-x-0 -top-6 mx-auto h-32 w-32 rounded-full opacity-25 blur-2xl pointer-events-none transition-opacity group-hover:opacity-50"
                      style={{ backgroundColor: subjColor }}
                    />

                    {/* Cables Folder Icon */}
                    <div className="relative h-24 w-32 select-none mb-3">
                      <div
                        className="absolute inset-0 rounded-2xl border border-white/20 bg-gradient-to-b from-[#16201a] to-[#0c110f] p-2 shadow-2xl transition-transform group-hover:-translate-y-1.5"
                        style={{
                          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.35), 0 0 24px -2px ${subjColor}`,
                        }}
                      >
                        <div className="absolute -top-3 left-3 h-4 w-12 rounded-t-lg bg-[#16201a] border-t border-x border-white/20" />
                        <div className="absolute inset-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                          <SubjectIcon
                            subject={subj}
                            subjectColors={subjectColors}
                            className="size-8 transition-transform group-hover:scale-110"
                            colored
                          />
                        </div>
                        <div
                          className="absolute bottom-2 right-2 rounded-md px-2 py-0.5 text-[10px] font-mono font-bold shadow"
                          style={{ backgroundColor: subjColor, color: '#060807' }}
                        >
                          {subjChapters.length}
                        </div>
                      </div>
                    </div>

                    <h3 className="text-[16px] font-semibold tracking-tight text-white group-hover:text-emerald-400 transition-colors">
                      {subj}
                    </h3>
                    <p className="mt-1 font-mono text-[12px] text-white/50 tabular-nums">
                      {subjChapters.length} chapitre{subjChapters.length > 1 ? 's' : ''} · {totalFiles} fichier{totalFiles > 1 ? 's' : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : sortedChapters.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#0c110f] px-6 py-16 text-center">
              <BookOpenIcon className="size-10 text-white/40" />
              <h2 className="mt-4 text-[16px] font-semibold text-white">
                {showTrash ? 'La corbeille est vide' : 'Aucun chapitre dans cette matière'}
              </h2>
              <p className="mt-1 text-[13px] text-white/50">
                Créez votre premier chapitre ou importez des documents de cours.
              </p>
              {!showTrash && (
                <button
                  type="button"
                  onClick={() => setIsCreatingChapter(true)}
                  className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-[13px] font-medium text-white hover:bg-emerald-500"
                >
                  <PlusIcon className="size-4" />
                  <span>Créer un chapitre</span>
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {sortedChapters.map((chapter) => {
                const subjColor = getSubjectColor(chapter.subject, subjectColors);
                const daysRemaining = chapter.deletedAt
                  ? Math.max(0, TRASH_RETENTION_DAYS - Math.floor((Date.now() - chapter.deletedAt) / MS_PER_DAY))
                  : null;

                return (
                  <div
                    key={chapter.id}
                    className="relative rounded-2xl border border-white/10 bg-[#0c110f]/95 p-5 shadow-2xl"
                    style={{
                      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.1), 0 16px 32px -10px rgba(0,0,0,0.9)`,
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 text-white shadow-lg"
                          style={{ backgroundColor: hexToSoftBg(subjColor, 0.25) }}
                        >
                          <SubjectIcon
                            subject={chapter.subject}
                            subjectColors={subjectColors}
                            className="size-5"
                            colored
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-white/60">
                            {chapter.subject} · {chapter.sequence}
                          </span>
                          <h3 className="truncate text-[15px] font-semibold text-white">
                            {chapter.title}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {!showTrash ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUploadTrigger(chapter.id)}
                              className="flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 hover:text-white"
                              title="Télécharger fichier"
                            >
                              <UploadIcon className="size-3.5" style={{ color: subjColor }} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onTrashChapter(chapter.id);
                                toast.warning('Mis à la corbeille');
                              }}
                              className="flex size-8 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                              title="Supprimer"
                            >
                              <Trash2Icon className="size-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRestoreChapter(chapter.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11.5px] text-white hover:bg-white/20"
                          >
                            <RotateCcwIcon className="size-3" />
                            <span>Restaurer</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Files list without arbitrary card bubbles around files */}
                    <div className="mt-4 divide-y divide-white/10 rounded-xl border border-white/15 bg-black/70 overflow-hidden">
                      {chapter.files.length === 0 ? (
                        <div className="px-4 py-4 text-center text-[12px] text-white/40">
                          Aucun document dans ce chapitre.
                        </div>
                      ) : (
                        chapter.files.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/[0.04] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewData({ chapter, file })}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            >
                              <CourseFileIcon mimeType={file.mimeType} name={file.name} />
                              <div className="min-w-0">
                                <div className="truncate text-[12.5px] font-medium text-white hover:underline">
                                  {file.name}
                                </div>
                                <div className="text-[10.5px] text-white/40 tabular-nums">
                                  {formatFileSize(file.size)}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewData({ chapter, file })}
                                className="flex size-7 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
                                title="Voir"
                              >
                                <EyeIcon className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onSendFileToNova(
                                    chapter.subject,
                                    file,
                                    `Analyse ce document (« ${file.name} ») du chapitre « ${chapter.title} » : résume les notions clés.`,
                                    'explain'
                                  )
                                }
                                className="flex size-7 items-center justify-center rounded-full text-emerald-400 hover:bg-emerald-500/20"
                                title="Nova AI"
                              >
                                <SparklesIcon className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(file)}
                                className="flex size-7 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
                                title="Télécharger"
                              >
                                <DownloadIcon className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-[#0c110f] overflow-hidden">
              {sortedChapters.map((chapter) => {
                const subjColor = getSubjectColor(chapter.subject, subjectColors);
                return (
                  <div key={chapter.id} className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-white/[0.03]">
                    <div className="flex items-center gap-3 min-w-0">
                      <SubjectIcon subject={chapter.subject} subjectColors={subjectColors} className="size-5 shrink-0" colored />
                      <div>
                        <div className="text-[14px] font-semibold text-white">{chapter.title}</div>
                        <div className="text-[11.5px] text-white/50">{chapter.subject} · {chapter.sequence} · {chapter.files.length} fichiers</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUploadTrigger(chapter.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 text-[12px] text-white hover:bg-white/20"
                      >
                        <UploadIcon className="size-3.5" />
                        <span>Télécharger</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* File Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0c110f] shadow-2xl">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-5">
              <div className="truncate text-[14px] font-semibold text-white">
                {previewData.file.name}
              </div>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="flex size-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
              >
                <XIcon className="size-4" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-5">
              {previewData.file.mimeType.startsWith('image/') ? (
                <img
                  src={previewData.file.dataUrl}
                  alt={previewData.file.name}
                  className="mx-auto max-h-[70vh] rounded-xl object-contain"
                />
              ) : previewData.file.textContent ? (
                <MarkdownContent content={previewData.file.textContent} stepColors={stepColors} />
              ) : (
                <div className="py-12 text-center text-white/50">
                  Aperçu non disponible.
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
