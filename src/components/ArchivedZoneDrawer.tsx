import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckIcon,
  CornerDownRightIcon,
  EyeIcon,
  MessageSquareIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useMemo, useState } from 'react';
import { cn } from '../lib/utils';
import type { ChatMessage, ChatSession } from '../types/chat';

interface ArchivedZoneDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeChat: ChatSession | null;
  allChats: ChatSession[];
  onToggleArchiveMessage: (messageId: string) => void;
  onUnarchiveChat: (chatId: string) => void;
  onSelectChat: (chatId: string) => void;
  onScrollToMessage?: (messageId: string) => void;
}

export function ArchivedZoneDrawer({
  isOpen,
  onClose,
  activeChat,
  allChats,
  onToggleArchiveMessage,
  onUnarchiveChat,
  onSelectChat,
  onScrollToMessage,
}: ArchivedZoneDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'messages' | 'chats'>('messages');

  const archivedMessages = useMemo(() => {
    if (!activeChat) return [];
    return activeChat.messages.filter((m) => Boolean(m.archived));
  }, [activeChat]);

  const archivedChats = useMemo(() => {
    return allChats.filter((c) => Boolean(c.archivedAt));
  }, [allChats]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return archivedMessages;
    return archivedMessages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        (m.thought && m.thought.toLowerCase().includes(q))
    );
  }, [archivedMessages, searchQuery]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return archivedChats;
    return archivedChats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q)
    );
  }, [archivedChats, searchQuery]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
        {/* Backdrop click */}
        <div
          className="absolute inset-0"
          onClick={onClose}
          aria-label="Fermer la zone d'archives"
        />

        <motion.div
          initial={{ x: '100%', opacity: 0.8 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--background)] shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <ArchiveIcon className="size-4" />
              </div>
              <div>
                <h2 className="text-[14.5px] font-semibold text-[var(--foreground)]">
                  Zone des Archives
                </h2>
                <p className="text-[11.5px] text-[var(--muted-foreground)]">
                  Messages &amp; discussions conservés
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              aria-label="Fermer"
            >
              <XIcon className="size-4" />
            </button>
          </div>

          {/* Educational highlight info note */}
          <div className="border-b border-amber-500/20 bg-amber-500/[0.06] p-3 text-[12px] leading-relaxed text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <SparklesIcon className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Où vont les éléments archivés ?</strong>
                <br />
                Ils restent <strong>visibles et accessibles dans votre fil de discussion</strong> (marqués du badge <code>[Archivé]</code>) sans casser le fil du chat, et sont centralisés ici pour une recherche rapide.
              </span>
            </div>
          </div>

          {/* Navigation tabs */}
          <div className="flex border-b border-[var(--border)] px-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={cn(
                'relative flex items-center gap-1.5 pb-2.5 pt-1 text-[12.5px] font-medium transition-colors',
                activeTab === 'messages'
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              <span>Messages de ce fil</span>
              <span className="rounded-full bg-[var(--muted)] px-1.5 py-0.2 text-[11px] font-semibold tabular-nums">
                {archivedMessages.length}
              </span>
              {activeTab === 'messages' && (
                <motion.div
                  layoutId="archiveTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--primary)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('chats')}
              className={cn(
                'relative ml-4 flex items-center gap-1.5 pb-2.5 pt-1 text-[12.5px] font-medium transition-colors',
                activeTab === 'chats'
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              <span>Discussions archivées</span>
              <span className="rounded-full bg-[var(--muted)] px-1.5 py-0.2 text-[11px] font-semibold tabular-nums">
                {archivedChats.length}
              </span>
              {activeTab === 'chats' && (
                <motion.div
                  layoutId="archiveTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--primary)]"
                />
              )}
            </button>
          </div>

          {/* Search box */}
          <div className="p-3 border-b border-[var(--border)]">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'messages'
                    ? 'Rechercher un message archivé...'
                    : 'Rechercher une discussion...'
                }
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] py-1.5 pl-8 pr-3 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
              />
            </div>
          </div>

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {activeTab === 'messages' ? (
              filteredMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="flex size-10 items-center justify-center rounded-full bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <ArchiveIcon className="size-5" />
                  </div>
                  <p className="mt-3 text-[13px] font-medium text-[var(--foreground)]">
                    {searchQuery
                      ? 'Aucun message correspondant'
                      : 'Aucun message archivé dans cette discussion'}
                  </p>
                  <p className="mt-1 max-w-[240px] text-[12px] text-[var(--muted-foreground)]">
                    Vous pouvez archiver un message via son menu ou le bouton sous la réponse de l'IA.
                  </p>
                </div>
              ) : (
                filteredMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="group relative flex flex-col gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-3 text-[12.5px] transition-all hover:border-amber-500/40"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                        <span className="size-1.5 rounded-full bg-amber-500" />
                        {msg.role === 'user' ? 'Votre message' : 'Nova AI'}
                      </span>
                      <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-900 dark:text-amber-200">
                        Archivé
                      </span>
                    </div>

                    <p className="line-clamp-3 text-[12.5px] leading-relaxed text-[var(--foreground)] whitespace-pre-wrap">
                      {msg.content || (msg.thought ? `Raisonnement : ${msg.thought}` : '(Sans texte)')}
                    </p>

                    <div className="mt-1 flex items-center justify-end gap-1.5 pt-1 border-t border-amber-500/15">
                      {onScrollToMessage && (
                        <button
                          type="button"
                          onClick={() => {
                            onScrollToMessage(msg.id);
                            onClose();
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                          title="Aller au message dans le fil de discussion"
                        >
                          <CornerDownRightIcon className="size-3" />
                          <span>Voir dans le fil</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleArchiveMessage(msg.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-500/30 bg-[var(--card)] px-2 text-[11.5px] font-medium text-amber-900 dark:text-amber-200 hover:bg-amber-500/10"
                      >
                        <ArchiveRestoreIcon className="size-3 text-amber-600 dark:text-amber-400" />
                        <span>Désarchiver</span>
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : filteredChats.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-[var(--muted)] text-[var(--muted-foreground)]">
                  <MessageSquareIcon className="size-5" />
                </div>
                <p className="mt-3 text-[13px] font-medium text-[var(--foreground)]">
                  {searchQuery
                    ? 'Aucune discussion trouvée'
                    : 'Aucune discussion archivée'}
                </p>
                <p className="mt-1 max-w-[240px] text-[12px] text-[var(--muted-foreground)]">
                  Les discussions archivées restent accessibles et peuvent être restaurées à tout instant.
                </p>
              </div>
            ) : (
              filteredChats.map((chat) => (
                <div
                  key={chat.id}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-[12.5px] hover:border-[var(--primary)]/30"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--foreground)] truncate max-w-[200px]">
                      {chat.title}
                    </span>
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      {chat.subject}
                    </span>
                  </div>

                  <p className="text-[11.5px] text-[var(--muted-foreground)]">
                    {chat.messages.length} message(s) · Modifié le{' '}
                    {new Date(chat.updatedAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>

                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[var(--border)]">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectChat(chat.id);
                        onClose();
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                    >
                      <EyeIcon className="size-3" />
                      <span>Ouvrir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUnarchiveChat(chat.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--primary)] px-2 text-[11.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
                    >
                      <ArchiveRestoreIcon className="size-3" />
                      <span>Désarchiver</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
