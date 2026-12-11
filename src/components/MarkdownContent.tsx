import { CheckIcon, CopyIcon } from 'lucide-react';
import {
  Children,
  createContext,
  memo,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { DEFAULT_STEP_COLORS, hexToSoftBg } from '../lib/subjectColors';

const OrderedStepIndexContext = createContext<number | null>(null);

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    return extractText((node as { props?: { children?: ReactNode } }).props?.children);
  }
  return '';
}

function CodeBlock({
  language,
  code,
}: {
  language?: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--muted)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-1.5 text-[11px] text-[var(--muted-foreground)]">
        <span className="font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <CheckIcon className="size-3" />
              <span>Copié</span>
            </>
          ) : (
            <>
              <CopyIcon className="size-3" />
              <span>Copier</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-[var(--foreground)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface MarkdownContentProps {
  content: string;
  stepColors?: string[];
}

export const MarkdownContent = memo(function MarkdownContent({
  content,
  stepColors = DEFAULT_STEP_COLORS,
}: MarkdownContentProps) {
  const renderStepHeading = (
    Tag: 'h2' | 'h3' | 'h4',
    children: ReactNode
  ) => {
    const plain = extractText(children).trim();
    const match =
      plain.match(/^(?:[ée]tape|step)\s*(\d+)\s*[:.)-]\s*(.+)$/i) ||
      plain.match(/^(\d+)[.)]\s+(.+)$/);

    if (match) {
      const stepNum = Math.max(1, Number(match[1]) || 1);
      const color = stepColors[(stepNum - 1) % stepColors.length] || '#2563eb';
      return (
        <div
          className="mt-4 mb-2 flex items-center gap-2.5 rounded-xl px-3 py-2"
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
          <Tag className="!my-0 !text-[15px] font-semibold text-[var(--foreground)]">
            {match[2]}
          </Tag>
        </div>
      );
    }

    return <Tag>{children}</Tag>;
  };

  function StepListItem({ children }: { children?: ReactNode }) {
    const stepIndex = useContext(OrderedStepIndexContext);
    const plain = extractText(children).trim();
    const explicitStep = plain.match(/^(?:[ée]tape|step)\s*(\d+)\s*[:.)-]\s*(.+)$/i);
    if (explicitStep) {
      const stepNum = Math.max(1, Number(explicitStep[1]) || 1);
      const color = stepColors[(stepNum - 1) % stepColors.length] || '#2563eb';
      return (
        <li
          className="flex items-start gap-2.5 rounded-xl px-3 py-2 !list-none"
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
          <div className="min-w-0 flex-1">{children}</div>
        </li>
      );
    }
    if (stepIndex !== null) {
      const color = stepColors[(stepIndex - 1) % stepColors.length] || '#2563eb';
      return (
        <li className="flex items-start gap-2 !list-none">
          <span
            className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums"
            style={{ backgroundColor: hexToSoftBg(color, 0.14), color }}
          >
            {stepIndex}
          </span>
          <div className="min-w-0 flex-1">{children}</div>
        </li>
      );
    }
    return <li>{children}</li>;
  }

  return (
    <div className="nova-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h2({ children }) {
            return renderStepHeading('h2', children);
          },
          h3({ children }) {
            return renderStepHeading('h3', children);
          },
          h4({ children }) {
            return renderStepHeading('h4', children);
          },
          ol({ children }) {
            let idx = 0;
            const wrapped = Children.map(children, (child) => {
              if (!child || typeof child === 'string' || typeof child === 'number') {
                return child;
              }
              idx += 1;
              return (
                <OrderedStepIndexContext.Provider value={idx}>
                  {child}
                </OrderedStepIndexContext.Provider>
              );
            });
            return <ol className="my-2 flex flex-col gap-2 !list-none !pl-0">{wrapped}</ol>;
          },
          li({ children }) {
            return <StepListItem>{children}</StepListItem>;
          },
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const textContent = String(children ?? '').replace(/\n$/, '');
            const isBlock = Boolean(match) || textContent.includes('\n');

            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={textContent} />;
            }

            return (
              <code
                className="rounded-md bg-[var(--muted)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--foreground)]"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre({ children }: { children?: ReactNode }) {
            return <>{children}</>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
