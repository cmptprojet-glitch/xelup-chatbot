'use client';

import {
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
  type Variants,
} from 'motion/react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import katex from 'katex';
import { DEFAULT_STEP_COLORS, hexToSoftBg } from '../lib/subjectColors';
import { cn } from '../lib/utils';

export type StreamingResponseStatus = 'streaming' | 'done' | 'stopped';
export type StreamingResponseFeedback = 'up' | 'down' | null;

const SPEED = 8;
const MAX_CHUNK = 3;
// a backlog this many words long doubles the pace, so a burst drains fast but never jumps
const CATCH_UP = 16;
const SENTENCE_PAUSE_MS = 240;
const CLAUSE_PAUSE_MS = 90;
const SHARPEN_MS = 260;
const DEVELOP_MS = 520;
const GLIDE_MS = 180;
const STAGGER_MS = 16;
const MAX_STAGGER_MS = 60;
const COPIED_MS = 1600;

const POP: Transition = { type: 'spring', duration: 0.4, bounce: 0.45 };
const SWAP: Transition = { type: 'spring', duration: 0.35, bounce: 0.2 };
const INSTANT: Transition = { duration: 0 };

const rowVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 4, filter: 'blur(4px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: SWAP },
};

type Inline =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: Inline[] }
  | { type: 'em'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href?: string; children: Inline[] }
  | { type: 'math'; latex: string; displayMode: boolean };

type Block =
  | { type: 'p'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'h'; level: number; text: string }
  | { type: 'ul'; start: number; items: string[] }
  | { type: 'ol'; start: number; items: string[] }
  | { type: 'code'; lang: string; text: string }
  | { type: 'mathBlock'; latex: string };

const FENCE = /^\s*```(.*)$/;
const MATH_BLOCK = /^\s*\$\$(.*)\$\$\s*$/;
const MATH_BLOCK_START = /^\s*\$\$(.*)$/;
const HEADING = /^(#{1,3})\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const ORDERED = /^\s*(\d+)[.)]\s+(.*)$/;
const SAFE_HREF = /^(https?:|mailto:|\/|#)/i;

const startsBlock = (line: string) =>
  FENCE.test(line) ||
  MATH_BLOCK_START.test(line) ||
  HEADING.test(line) ||
  QUOTE.test(line) ||
  BULLET.test(line) ||
  ORDERED.test(line);

function parseBlocks(src: string): Block[] {
  const lines = src.split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Code fence
    const fence = line.match(FENCE);
    if (fence) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({
        type: 'code',
        lang: fence[1].trim(),
        text: body.join('\n'),
      });
      continue;
    }

    // Display math block $$ ... $$
    const singleLineMath = line.match(MATH_BLOCK);
    if (singleLineMath) {
      blocks.push({ type: 'mathBlock', latex: singleLineMath[1].trim() });
      i += 1;
      continue;
    }
    const multiLineMathStart = line.match(MATH_BLOCK_START);
    if (multiLineMathStart) {
      const mathBody: string[] = [multiLineMathStart[1].trim()];
      i += 1;
      while (i < lines.length && !lines[i].includes('$$')) {
        mathBody.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const endLine = lines[i].replace(/\$\$.*$/, '').trim();
        if (endLine) mathBody.push(endLine);
        i += 1;
      }
      blocks.push({ type: 'mathBlock', latex: mathBody.filter(Boolean).join('\n') });
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: 'h', level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }

    const list = BULLET.test(line)
      ? BULLET
      : ORDERED.test(line)
        ? ORDERED
        : QUOTE.test(line)
          ? QUOTE
          : null;

    if (list) {
      const items: string[] = [];
      const start = Number.parseInt(line.match(ORDERED)?.[1] ?? '1', 10);
      while (i < lines.length && list.test(lines[i])) {
        const match = lines[i].match(list)!;
        items.push(match[match.length - 1]);
        i += 1;
      }
      if (list === QUOTE) {
        blocks.push({ type: 'quote', text: items.join('\n') });
      } else {
        blocks.push({ type: list === BULLET ? 'ul' : 'ol', start, items });
      }
      continue;
    }

    const body = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) {
      body.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: 'p', text: body.join('\n') });
  }
  return blocks;
}

// urls like wikipedia's carry their own parentheses
function closingParen(src: string, from: number) {
  let depth = 0;
  for (let i = from; i < src.length; i += 1) {
    if (src[i] === '(') {
      depth += 1;
    } else if (src[i] === ')') {
      if (!depth) {
        return i;
      }
      depth -= 1;
    }
  }
  return -1;
}

// while streaming, an unclosed marker counts as closed so text never flashes raw asterisks and then reflows
function parseInline(src: string, final: boolean): Inline[] {
  const out: Inline[] = [];
  let text = '';
  let i = 0;
  const flush = () => {
    if (text) {
      out.push({ type: 'text', text });
      text = '';
    }
  };
  const close = (marker: string, from: number) => {
    const end = src.indexOf(marker, from);
    return end < 0 && final ? -2 : end;
  };

  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1] ?? '';

    // Display math inline $$...$$
    if (c === '$' && next === '$') {
      const end = close('$$', i + 2);
      if (end !== -2) {
        flush();
        out.push({
          type: 'math',
          latex: src.slice(i + 2, end < 0 ? undefined : end),
          displayMode: true,
        });
        i = end < 0 ? src.length : end + 2;
        continue;
      }
    }

    // Inline math $...$
    if (c === '$' && next !== '$' && next !== ' ' && !/\d/.test(src[i - 1] ?? '')) {
      const end = close('$', i + 1);
      if (end !== -2 && end > i + 1) {
        flush();
        out.push({
          type: 'math',
          latex: src.slice(i + 1, end < 0 ? undefined : end),
          displayMode: false,
        });
        i = end < 0 ? src.length : end + 1;
        continue;
      }
    }

    if (c === '`') {
      const end = close('`', i + 1);
      if (end !== -2) {
        flush();
        out.push({
          type: 'code',
          text: src.slice(i + 1, end < 0 ? undefined : end),
        });
        i = end < 0 ? src.length : end + 1;
        continue;
      }
    } else if (
      c === '*' &&
      next === '*' &&
      src[i + 2] &&
      !/\s/.test(src[i + 2])
    ) {
      const end = close('**', i + 2);
      if (end !== -2) {
        flush();
        out.push({
          type: 'strong',
          children: parseInline(
            src.slice(i + 2, end < 0 ? undefined : end),
            final
          ),
        });
        i = end < 0 ? src.length : end + 2;
        continue;
      }
    } else if (
      (c === '*' || (c === '_' && !/\w/.test(src[i - 1] ?? ''))) &&
      next &&
      !/\s/.test(next)
    ) {
      const end = close(c, i + 1);
      if (end !== -2) {
        flush();
        out.push({
          type: 'em',
          children: parseInline(
            src.slice(i + 1, end < 0 ? undefined : end),
            final
          ),
        });
        i = end < 0 ? src.length : end + 1;
        continue;
      }
    } else if (c === '[') {
      const bracket = src.indexOf(']', i + 1);
      const after = src[bracket + 1];
      const pending = bracket < 0 || after === undefined;
      if ((pending && !final) || after === '(') {
        const paren = after === '(' ? closingParen(src, bracket + 2) : -1;
        if (!(final && after === '(' && paren < 0)) {
          const href = paren >= 0 ? src.slice(bracket + 2, paren) : undefined;
          flush();
          out.push({
            type: 'link',
            href: href && SAFE_HREF.test(href) ? href : undefined,
            children: parseInline(
              src.slice(i + 1, bracket < 0 ? undefined : bracket),
              final
            ),
          });
          i =
            paren >= 0
              ? paren + 1
              : after === '(' || bracket < 0
                ? src.length
                : bracket + 1;
          continue;
        }
      }
    }
    text += c;
    i += 1;
  }
  flush();
  return out;
}

// only whole words show while streaming, so a word never appears half-typed
function wordEnds(text: string, final: boolean) {
  const ends: number[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    const end = match.index + match[0].length;
    if (end < text.length || final) {
      ends.push(end);
    }
  }
  return ends;
}

const fresh = { at: 0, n: 0 };

function Word({
  animate,
  ink,
  children,
}: {
  animate: boolean;
  ink?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !animate) {
      return;
    }
    // words that mount in the same frame stagger in reading order
    const now = performance.now();
    if (now - fresh.at > 8) {
      fresh.at = now;
      fresh.n = 0;
    }
    const delay = Math.min(fresh.n * STAGGER_MS, MAX_STAGGER_MS);
    fresh.n += 1;
    el.animate(
      [{ filter: 'blur(5px)' }, { filter: 'blur(0px)' }],
      {
        duration: SHARPEN_MS,
        delay,
        easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
        fill: 'backwards',
      }
    );
    el.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      {
        duration: DEVELOP_MS,
        delay,
        easing: 'cubic-bezier(0.25, 0.6, 0.35, 1)',
        fill: 'backwards',
      }
    );
    if (ink) {
      const settled = getComputedStyle(el).color;
      el.animate(
        [{ color: ink }, { color: settled }],
        {
          duration: DEVELOP_MS,
          delay,
          easing: 'ease-out',
          fill: 'backwards',
        }
      );
    }
  }, [animate, ink]);

  return <span ref={ref}>{children}</span>;
}

type Ctx = { i: number; from: number; ink?: string; caret: React.ReactNode };

function renderInline(nodes: Inline[], ctx: Ctx): React.ReactNode[] {
  return nodes.flatMap((node): React.ReactNode[] => {
    const key = ctx.i;
    if (node.type === 'text') {
      return node.text.split(/(\s+)/).map((token, t) => {
        if (!token) {
          return null;
        }
        if (/^\s+$/.test(token)) {
          return token.includes('\n') ? <br key={`b${key}-${t}`} /> : token;
        }
        ctx.i += 1;
        return (
          <Word key={`w${ctx.i}`} animate={ctx.i > ctx.from} ink={ctx.ink}>
            {token}
          </Word>
        );
      });
    }
    if (node.type === 'math') {
      ctx.i += 1;
      let html = node.latex;
      try {
        html = katex.renderToString(node.latex, {
          displayMode: node.displayMode,
          throwOnError: false,
        });
      } catch {
        html = node.latex;
      }
      return [
        <Word key={`m${ctx.i}`} animate={ctx.i > ctx.from} ink={ctx.ink}>
          <span
            className={cn(
              'inline-block px-1 text-[var(--foreground)]',
              node.displayMode && 'my-1 block overflow-x-auto text-center'
            )}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </Word>,
      ];
    }
    if (node.type === 'code') {
      ctx.i += 1;
      return [
        <Word key={`w${ctx.i}`} animate={ctx.i > ctx.from} ink={ctx.ink}>
          <code className="rounded-md bg-black/[0.05] px-1.5 py-0.5 font-mono text-[0.85em] dark:bg-white/[0.08]">
            {node.text}
          </code>
        </Word>,
      ];
    }
    const children = renderInline(node.children, ctx);
    if (node.type === 'strong') {
      return [
        <strong key={`s${key}`} className="font-semibold text-[var(--foreground)]">
          {children}
        </strong>,
      ];
    }
    if (node.type === 'em') {
      return [<em key={`e${key}`}>{children}</em>];
    }
    return [
      node.href ? (
        <a
          key={`a${key}`}
          href={node.href}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-[1.5px] underline-offset-4 text-[var(--primary)] hover:opacity-90"
          style={{
            textDecorationColor: `color-mix(in srgb, ${ctx.ink ?? 'currentColor'} 40%, transparent)`,
          }}
        >
          {children}
        </a>
      ) : (
        <span
          key={`a${key}`}
          className="underline decoration-[1.5px] underline-offset-4 opacity-80"
        >
          {children}
        </span>
      ),
    ];
  });
}

type CaretTrack = { x: number; y: number; glide?: Animation } | null;

function Caret({
  ink,
  reduced,
  trackRef,
}: {
  ink?: string;
  reduced: boolean;
  trackRef: React.RefObject<CaretTrack>;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  // the dot slides to each new word, starting from wherever it visibly is so a slide cut short never snaps back
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const last = trackRef.current;
    const offset =
      (last?.glide?.effect as KeyframeEffect | null | undefined)?.target === el
        ? Number.parseFloat(getComputedStyle(el).translate) || 0
        : 0;
    const rect = el.getBoundingClientRect();
    const x = rect.left - offset;
    if (last && last.x === x && last.y === rect.top) {
      return;
    }
    last?.glide?.cancel();
    const from = last ? last.x + offset - x : 0;
    const sameLine = last && Math.abs(last.y - rect.top) <= 2;
    trackRef.current = {
      x,
      y: rect.top,
      glide:
        sameLine && from < 0 && !reduced
          ? el.animate(
              [{ translate: `${from}px 0` }, { translate: '0 0' }],
              {
                duration: GLIDE_MS,
                easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)',
              }
            )
          : undefined,
    };
  });

  return (
    <span
      ref={ref}
      aria-hidden
      data-slot="streaming-response-caret"
      className="ml-1.5 inline-block size-[0.45em] rounded-full bg-[var(--primary)] align-[0.05em] opacity-80 motion-safe:animate-pulse"
      style={ink ? { backgroundColor: ink } : undefined}
    />
  );
}

function CodeBlock({
  lang,
  text,
  children,
}: {
  lang: string;
  text: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = () => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]/80 shadow-xs">
      <div className="flex h-9 items-center justify-between pr-1.5 pl-4 text-[12px] text-[var(--muted-foreground)] border-b border-[var(--border)] bg-[var(--muted)]/40">
        <span className="font-mono">{lang || 'code'}</span>
        <IconButton
          label={copied ? 'Copié' : 'Copier le code'}
          onClick={copy}
          className="size-7"
        >
          <SwapIcon
            on={copied}
            off={<Copy className="size-3.5" />}
            onIcon={<Check className="size-3.5" />}
          />
        </IconButton>
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[13px] leading-6 text-[var(--foreground)]">
        <code>{children}</code>
      </pre>
    </div>
  );
}

function IconButton({
  label,
  pressed,
  className,
  ...props
}: React.ComponentProps<'button'> & { label: string; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        'relative flex size-8 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/30',
        className
      )}
      {...props}
    />
  );
}

function SwapIcon({
  on,
  off,
  onIcon,
}: {
  on: boolean;
  off: React.ReactNode;
  onIcon: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <span className="grid">
      <AnimatePresence initial={false}>
        <motion.span
          key={on ? 'on' : 'off'}
          className="col-start-1 row-start-1 grid place-items-center"
          initial={{ scale: 0.5, opacity: 0, filter: 'blur(3px)' }}
          animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
          exit={{ scale: 0.5, opacity: 0, filter: 'blur(3px)' }}
          transition={reduced ? INSTANT : SWAP}
        >
          {on ? onIcon : off}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export type StreamingResponseProps = Omit<
  React.ComponentProps<'div'>,
  'children' | 'onCopy'
> & {
  text: string;
  status?: StreamingResponseStatus;
  speed?: number;
  ink?: string;
  actions?: boolean;
  defaultFeedback?: StreamingResponseFeedback;
  onFeedback?: (feedback: StreamingResponseFeedback) => void;
  onRetry?: () => void;
  onCopy?: (text: string) => void;
  onArchive?: () => void;
  isArchived?: boolean;
  onSpeak?: () => void;
  isSpeaking?: boolean;
  isLoadingAudio?: boolean;
  stepColors?: string[];
};

function StreamingResponse({
  text,
  status = 'done',
  speed = SPEED,
  ink,
  actions = true,
  defaultFeedback = null,
  onFeedback,
  onRetry,
  onCopy,
  onArchive,
  isArchived = false,
  onSpeak,
  isSpeaking = false,
  isLoadingAudio = false,
  stepColors = DEFAULT_STEP_COLORS,
  className,
  ...props
}: StreamingResponseProps) {
  const reduced = !!useReducedMotion();
  const streaming = status === 'streaming';

  // text that is already there on mount, like history, shows at once without animating
  const [initial] = useState(() => (status === 'streaming' ? 0 : text.length));
  const [shown, setShown] = useState(initial);
  const [initialWords] = useState(() => {
    const ctx: Ctx = { i: 0, from: Infinity, ink, caret: null };
    parseBlocks(text.slice(0, initial)).forEach((block) =>
      renderBlock(block, ctx, false)
    );
    return ctx.i;
  });
  const count = useRef(wordEnds(text.slice(0, initial), true).length);
  const wait = useRef(0);
  const [run, setRun] = useState(0);
  const seen = useRef(text.slice(0, initial));

  useEffect(() => {
    if (status === 'stopped') {
      return;
    }
    const ends = wordEnds(text, !streaming);
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      wait.current -= Math.min(now - last, 100);
      last = now;
      // anything but an append, like a regenerated answer, starts over
      if (!text.startsWith(seen.current)) {
        count.current = 0;
        wait.current = 0;
        setRun((n) => n + 1);
      }
      if (reduced) {
        count.current = ends.length;
      }
      // words land in uneven chunks after uneven gaps, like tokens off a real model
      while (wait.current <= 0 && count.current < ends.length) {
        const backlog = ends.length - count.current;
        const chunk =
          1 +
          Math.floor(Math.random() * MAX_CHUNK) +
          Math.floor(backlog / CATCH_UP);
        count.current = Math.min(ends.length, count.current + chunk);
        const tail = text[ends[count.current - 1] - 1];
        const pause = /[.!?]/.test(tail)
          ? SENTENCE_PAUSE_MS
          : /[,;:]/.test(tail)
            ? CLAUSE_PAUSE_MS
            : 0;
        const gap =
          ((chunk * 1000) / Math.max(speed, 1)) * (0.5 + Math.random());
        wait.current += (gap + pause) / (1 + backlog / CATCH_UP);
      }
      // a finished answer ending in whitespace still counts as fully shown
      const end =
        !streaming && count.current >= ends.length
          ? text.length
          : (ends[count.current - 1] ?? 0);
      seen.current = text.slice(0, end);
      setShown(end);
      if (count.current < ends.length) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, status, streaming, speed, reduced]);

  const visible = text.slice(0, shown);
  const settled = status === 'stopped' || (!streaming && shown >= text.length);
  const caretTrack = useRef<CaretTrack>(null);
  const caret = !settled ? (
    <Caret key="caret" ink={ink} reduced={reduced} trackRef={caretTrack} />
  ) : null;

  const ctx: Ctx = {
    i: 0,
    from: reduced ? Infinity : run ? 0 : initialWords,
    ink,
    caret,
  };
  const blocks = parseBlocks(visible);
  const content = blocks.map((block, n) => (
    <React.Fragment key={`b${run}-${n}`}>
      {renderBlock(block, ctx, n === blocks.length - 1 && !!caret, !streaming, stepColors)}
    </React.Fragment>
  ));

  const [feedback, setFeedback] =
    useState<StreamingResponseFeedback>(defaultFeedback);
  const [copied, setCopied] = useState(false);
  const [spins, setSpins] = useState(0);
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const copy = () => {
    // after a stop, copy what the reader actually saw
    const value = status === 'stopped' ? visible : text;
    navigator.clipboard?.writeText(value).catch(() => {});
    onCopy?.(value);
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  };

  const vote = (value: 'up' | 'down') => {
    const next = feedback === value ? null : value;
    setFeedback(next);
    onFeedback?.(next);
  };

  return (
    <div
      data-slot="streaming-response"
      data-status={status}
      aria-busy={!settled}
      className={cn('flex flex-col text-[15px] leading-7 text-[var(--foreground)]', className)}
      {...props}
    >
      <div className="flex flex-col gap-3.5 break-words">
        {content.length ? content : caret && <p>{caret}</p>}
      </div>

      <AnimatePresence>
        {actions && settled && (
          <motion.div
            key="actions"
            data-slot="streaming-response-actions"
            variants={rowVariants}
            initial={reduced ? false : 'hidden'}
            animate="show"
            exit="hidden"
            className="-ml-1 mt-2.5 flex flex-wrap items-center gap-0.5 text-[var(--muted-foreground)]"
          >
            {onSpeak && (
              <motion.span variants={itemVariants}>
                <IconButton
                  label={
                    isLoadingAudio
                      ? 'Synthèse vocale en cours...'
                      : isSpeaking
                        ? 'Arrêter la lecture'
                        : 'Écouter la réponse'
                  }
                  onClick={onSpeak}
                  className={cn(isSpeaking && 'text-[var(--primary)]')}
                >
                  <Volume2 className={cn('size-4', isSpeaking && 'animate-pulse text-[var(--primary)]')} />
                </IconButton>
              </motion.span>
            )}

            <motion.span variants={itemVariants}>
              <IconButton label={copied ? 'Copié' : 'Copier le texte'} onClick={copy}>
                <SwapIcon
                  on={copied}
                  off={<Copy className="size-4" />}
                  onIcon={<Check className="size-4 text-[var(--primary)]" />}
                />
              </IconButton>
            </motion.span>

            {onRetry && (
              <motion.span variants={itemVariants}>
                <IconButton
                  label="Régénérer"
                  onClick={() => {
                    setSpins((n) => n + 1);
                    onRetry();
                  }}
                >
                  <motion.span
                    key={spins}
                    className="grid place-items-center"
                    initial={spins && !reduced ? { rotate: 0 } : false}
                    animate={{ rotate: -360 }}
                    transition={{ type: 'spring', duration: 0.7, bounce: 0.2 }}
                  >
                    <RotateCcw className="size-4" />
                  </motion.span>
                </IconButton>
              </motion.span>
            )}

            {(['up', 'down'] as const).map((value) => {
              const active = feedback === value;
              const Icon = value === 'up' ? ThumbsUp : ThumbsDown;
              return (
                <motion.span key={value} variants={itemVariants}>
                  <IconButton
                    label={value === 'up' ? 'Réponse utile' : 'À améliorer'}
                    pressed={active}
                    onClick={() => vote(value)}
                    className={
                      active
                        ? value === 'up'
                          ? 'text-[var(--primary)]'
                          : 'text-[var(--destructive)]'
                        : undefined
                    }
                    style={active && ink ? { color: ink } : undefined}
                  >
                    <motion.span
                      key={String(active)}
                      className="grid place-items-center"
                      initial={
                        active && !reduced
                          ? { scale: 0.6, rotate: value === 'up' ? -14 : 14 }
                          : false
                      }
                      animate={{ scale: 1, rotate: 0 }}
                      transition={POP}
                    >
                      <Icon
                        className="size-4"
                        fill={active ? 'currentColor' : 'none'}
                        fillOpacity={0.2}
                      />
                    </motion.span>
                  </IconButton>
                </motion.span>
              );
            })}

            {onArchive && (
              <motion.span variants={itemVariants}>
                <IconButton
                  label={isArchived ? 'Désarchiver le message' : 'Archiver ce message'}
                  onClick={onArchive}
                  className={isArchived ? 'text-amber-600 dark:text-amber-400' : undefined}
                >
                  {isArchived ? (
                    <ArchiveRestore className="size-4" />
                  ) : (
                    <Archive className="size-4" />
                  )}
                </IconButton>
              </motion.span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const STEP_HEADING_RE = /^(?:[ée]tape|step)\s*(\d+)\s*[:.)-]\s*(.+)$/i;
const NUM_HEADING_RE = /^(\d+)[.)]\s+(.+)$/;

function renderBlock(
  block: Block,
  ctx: Ctx,
  caret: boolean,
  final = true,
  stepColors: string[] = DEFAULT_STEP_COLORS
): React.ReactNode {
  const inline = (src: string, withCaret: boolean) => {
    const nodes = renderInline(parseInline(src, final), ctx);
    return withCaret ? [...nodes, ctx.caret] : nodes;
  };

  if (block.type === 'mathBlock') {
    ctx.i += 1;
    let html = block.latex;
    try {
      html = katex.renderToString(block.latex, {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      html = block.latex;
    }
    return (
      <Word key={`mb${ctx.i}`} animate={ctx.i > ctx.from} ink={ctx.ink}>
        <div
          className="my-3 overflow-x-auto rounded-xl bg-black/[0.03] dark:bg-white/[0.03] p-3 text-center text-[var(--foreground)]"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </Word>
    );
  }

  if (block.type === 'code') {
    // each line fades in as a unit, since code reads by line rather than by word
    const lines = block.text.split('\n').map((line, n) => {
      ctx.i += 1;
      return (
        <React.Fragment key={`l${ctx.i}`}>
          {n > 0 && '\n'}
          <Word animate={ctx.i > ctx.from} ink={ctx.ink}>
            {line}
          </Word>
        </React.Fragment>
      );
    });
    return (
      <CodeBlock lang={block.lang} text={block.text}>
        {lines}
        {caret && ctx.caret}
      </CodeBlock>
    );
  }

  if (block.type === 'h') {
    const stepMatch = block.text.match(STEP_HEADING_RE) || block.text.match(NUM_HEADING_RE);
    if (stepMatch) {
      const stepNum = Math.max(1, Number(stepMatch[1]) || 1);
      const color = stepColors[(stepNum - 1) % stepColors.length] || '#2563eb';
      return (
        <div
          className="mt-3 first:mt-0 flex items-center gap-2.5 rounded-xl px-3 py-2"
          style={{
            backgroundColor: hexToSoftBg(color, 0.08),
            border: `1px solid ${hexToSoftBg(color, 0.25)}`,
          }}
        >
          <span
            className="flex size-6 shrink-0 items-center justify-center rounded-lg font-mono text-[12px] font-bold text-white tabular-nums"
            style={{ backgroundColor: color }}
          >
            {stepNum}
          </span>
          <span className="font-semibold tracking-tight text-[15px] text-[var(--foreground)]">
            {inline(stepMatch[2], caret)}
          </span>
        </div>
      );
    }

    const Tag = (['h3', 'h4', 'h5'] as const)[Math.min(block.level - 1, 2)];
    return (
      <Tag
        className={cn(
          'font-semibold tracking-tight text-[var(--foreground)] mt-3 first:mt-0',
          block.level === 1
            ? 'text-xl'
            : block.level === 2
              ? 'text-lg'
              : 'text-base'
        )}
      >
        {inline(block.text, caret)}
      </Tag>
    );
  }

  if (block.type === 'quote') {
    return (
      <blockquote className="my-2 border-l-2 border-[var(--primary)]/60 pl-3.5 italic text-[var(--muted-foreground)]">
        {inline(block.text, caret)}
      </blockquote>
    );
  }

  if (block.type === 'ol') {
    const looksLikeSteps =
      block.items.length >= 2 &&
      block.items.some((item) => /^(?:\*\*)?(?:[ée]tape|step|méthode|donnée|résolution|vérification)/i.test(item.trim()));
    if (looksLikeSteps) {
      return (
        <ol className="my-2 flex flex-col gap-2 list-none pl-0">
          {block.items.map((item, n) => {
            const stepNum = block.start + n;
            const color = stepColors[(stepNum - 1) % stepColors.length] || '#2563eb';
            return (
              <li
                key={n}
                className="flex items-start gap-2.5 rounded-xl px-3 py-2 text-[var(--foreground)]"
                style={{
                  backgroundColor: hexToSoftBg(color, 0.06),
                  border: `1px solid ${hexToSoftBg(color, 0.2)}`,
                }}
              >
                <span
                  className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold text-white tabular-nums"
                  style={{ backgroundColor: color }}
                >
                  {stepNum}
                </span>
                <div className="min-w-0 flex-1">
                  {inline(item, caret && n === block.items.length - 1)}
                </div>
              </li>
            );
          })}
        </ol>
      );
    }

    return (
      <ol
        start={block.start !== 1 ? block.start : undefined}
        className="my-1.5 flex flex-col gap-1.5 pl-1 list-none text-[var(--foreground)]"
      >
        {block.items.map((item, n) => {
          const stepNum = block.start + n;
          const color = stepColors[(stepNum - 1) % stepColors.length] || '#2563eb';
          return (
            <li key={n} className="flex items-start gap-2">
              <span
                className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: hexToSoftBg(color, 0.14),
                  color,
                }}
              >
                {stepNum}
              </span>
              <span className="min-w-0 flex-1">
                {inline(item, caret && n === block.items.length - 1)}
              </span>
            </li>
          );
        })}
      </ol>
    );
  }

  if (block.type === 'ul') {
    return (
      <ul className="my-1.5 flex flex-col gap-1 pl-5 list-disc marker:text-[var(--primary)]/60 text-[var(--foreground)]">
        {block.items.map((item, n) => (
          <li key={n} className="pl-0.5">
            {inline(item, caret && n === block.items.length - 1)}
          </li>
        ))}
      </ul>
    );
  }

  return <p className="my-1 text-[var(--foreground)] leading-relaxed">{inline(block.text, caret)}</p>;
}

export { StreamingResponse };
export default StreamingResponse;
