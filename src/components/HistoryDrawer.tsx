import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckIcon,
  MessageSquareIcon,
  PenLineIcon,
  PenSquareIcon,
  SearchIcon,
  Trash2Icon,
  TrashIcon,
  XIcon,
} from 'lucide-react';
import { useState } from 'react';
import { cn, groupChatsByDate } from '../lib/utils';
import type { ChatSession } from '../types/chat';

interface HistoryDrawerProps {
  isOpen: boolean;
  chats: ChatSession[];
  activeChatId: string;
  onClose: () => void;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, newTitle: string) => void;
  onArchiveChat?: (chatId: string) => void;
  onUnarchiveChat?: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onDeleteAllChats: () => void;
}

export function HistoryDrawer({
  isOpen,
  chats,
  activeChatId,
  onClose,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onArchiveChat,
  onUnarchiveChat,
  onDeleteChat,
  onDeleteAllChats,
}: HistoryDrawerProps) {
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  if (!isOpen) return null;

  const activeChats = chats.filter((c) => !c.archivedAt);
  const archivedChats = chats.filter((c) => Boolean(c.archivedAt));
  const tabChats = tab === 'archived' ? archivedChats : activeChats;

  const filteredChats = searchQuery.trim()
    ? tabChats.filter(
        (c) =>
          c.title.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          c.subject.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : tabChats;

  const grouped = groupChatsByDate(filteredChats);

  const handleCommitRename = (chatId: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameChat(chatId, trimmed);
    }
    setEditingChatId(null);
  };

  const renderGroup = (label: string, items: ChatSession[]) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-4">
        <div className="px-2 pb-1.5 text-[11px] font-medium text-[var(--muted-foreground)]">
          {label}
        </div>
        <div className="space-y-1">
          {items.map((chat) => {
            const isActive = chat.id === activeChatId;
            const isEditing = editingChatId === chat.id;

            return (
              <div
                key={chat.id}
                className={cn(
                  'group relative flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] transition-colors',
                  isActive
                    ? 'bg-[var(--accent)] font-medium text-[var(--foreground)]'
                    : 'text-[var(--foreground)] hover:bg-[var(--muted)]'
                )}
              >
                {isEditing ? (
                  <div className="flex w-full items-center gap-1.5">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitRename(chat.id);
                        if (e.key === 'Escape') setEditingChatId(null);
                      }}
                      autoFocus
                      className="min-w-0 flex-1 rounded-lg bg-[var(--background)] px-2.5 py-1 text-[13px] text-[var(--foreground)] ring-1 ring-[var(--ring)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleCommitRename(chat.id)}
                      className="rounded-md p-1 text-[var(--primary)] hover:bg-[var(--background)]"
                      aria-label="Valider"
                    >
                      <CheckIcon className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectChat(chat.id);
                        onClose();
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <MessageSquareIcon className="mt-0.5 size-3.5 shrink-0 text-[var(--muted-foreground)]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{chat.title}</div>
                        <div className="truncate text-[11px] font-normal text-[var(--muted-foreground)]">
                          {chat.subject} · {chat.messages.length} msg
                        </div>
                      </div>
                    </button>

                    <div className="ml-1 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingChatId(chat.id);
                          setEditingTitle(chat.title);
                        }}
                        className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--background)] hover:text-[var(--foreground)]"
                        title="Renommer"
                        aria-label="Renommer"
                      >
                        <PenLineIcon className="size-3" />
                      </button>
                      {chat.archivedAt ? (
                        onUnarchiveChat && (
                          <button
                            type="button"
                            onClick={() => onUnarchiveChat(chat.id)}
                            className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--background)] hover:text-[var(--primary)]"
                            title="Désarchiver"
                            aria-label="Désarchiver"
                          >
                            <ArchiveRestoreIcon className="size-3" />
                          </button>
                        )
                      ) : (
                        onArchiveChat && (
                          <button
                            type="button"
                            onClick={() => onArchiveChat(chat.id)}
                            className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--background)] hover:text-[var(--foreground)]"
                            title="Archiver"
                            aria-label="Archiver"
                          >
                            <ArchiveIcon className="size-3" />
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteChat(chat.id)}
                        className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--background)] hover:text-[var(--destructive)]"
                        title="Supprimer"
                        aria-label="Supprimer"
                      >
                        <Trash2Icon className="size-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-xs"
        onClick={onClose}
      />
      <aside className="relative z-50 flex h-full w-full max-w-[340px] flex-col border-l border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]">
        <header className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
          <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
            Historique Nova AI
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            aria-label="Fermer l'historique"
          >
            <XIcon className="size-4" />
          </button>
        </header>

        <div className="space-y-2.5 border-b border-[var(--border)] p-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-3 text-[13px] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
          >
            <PenSquareIcon className="size-4" />
            <span>Nouvelle discussion</span>
          </button>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--muted)] p-1">
            <button
              type="button"
              onClick={() => setTab('active')}
              className={cn(
                'h-7 rounded-lg text-[12px] font-medium transition-colors',
                tab === 'active'
                  ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              Discussions ({activeChats.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('archived')}
              className={cn(
                'h-7 rounded-lg text-[12px] font-medium transition-colors',
                tab === 'archived'
                  ? 'bg-[var(--card)] text-[var(--foreground)] shadow-xs'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              Archives ({archivedChats.length})
            </button>
          </div>

          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer par titre ou matière..."
              className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] pr-3 pl-8 text-[13px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {filteredChats.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--muted-foreground)]">
              {searchQuery
                ? 'Aucune discussion trouvée.'
                : tab === 'archived'
                  ? 'Aucune discussion archivée.'
                  : 'Aucune discussion enregistrée.'}
            </div>
          ) : (
            <>
              {renderGroup("Aujourd'hui", grouped.today)}
              {renderGroup('Hier', grouped.yesterday)}
              {renderGroup('7 derniers jours', grouped.lastWeek)}
              {renderGroup('Plus ancien', grouped.older)}
            </>
          )}
        </div>

        {chats.length > 1 && (
          <div className="border-t border-[var(--border)] p-3">
            {confirmDeleteAll ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--muted)] p-2.5 text-[12px]">
                <span className="text-[var(--foreground)]">Tout effacer ?</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[var(--foreground)] hover:bg-[var(--background)]"
                  >
                    Non
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteAll(false);
                      onDeleteAllChats();
                    }}
                    className="rounded-lg bg-[var(--destructive)] px-2.5 py-1 font-medium text-white"
                  >
                    Oui
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(true)}
                className="flex h-8 w-full items-center justify-center gap-2 rounded-lg text-[12px] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--destructive)]"
              >
                <TrashIcon className="size-3.5" />
                <span>Supprimer tout l&apos;historique</span>
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
