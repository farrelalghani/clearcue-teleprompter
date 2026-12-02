import { ArrowLeft, Sparkles } from 'lucide-react';
import { Fragment, type ReactNode, type RefObject } from 'react';
import { useAppStore } from '../store/useAppStore';

interface PrompterViewProps {
  scrollContainerRef: RefObject<HTMLDivElement>;
  onUserScroll: () => void;
}

/**
 * Parses inline **bold** and *italic* Markdown spans without dangerouslySetInnerHTML.
 */
function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-emerald-200/95">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}

function renderMarkdownBlocks(markdown: string): ReactNode[] {
  const lines = markdown.split(/\r?\n/);
  const nodes: ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: number) => {
    if (bulletBuffer.length === 0) return;
    nodes.push(
      <ul
        key={`ul-${keyPrefix}`}
        className="my-2 list-disc space-y-1.5 pl-6 text-zinc-100/95"
      >
        {bulletBuffer.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInlineMarkdown(item)}
          </li>
        ))}
      </ul>,
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();

    if (/^[-*]\s+/.test(line)) {
      bulletBuffer.push(line.replace(/^[-*]\s+/, ''));
      return;
    }

    flushBullets(index);

    if (!line) {
      nodes.push(<div key={`sp-${index}`} className="h-3" />);
      return;
    }

    if (line === '---' || line === '***') {
      nodes.push(
        <hr key={`hr-${index}`} className="my-4 border-t border-white/15" />,
      );
      return;
    }

    if (line.startsWith('### ')) {
      nodes.push(
        <h3
          key={`h3-${index}`}
          className="mt-3 mb-1.5 text-[1.08em] font-semibold tracking-tight text-emerald-300"
        >
          {renderInlineMarkdown(line.slice(4))}
        </h3>,
      );
      return;
    }

    if (line.startsWith('## ')) {
      nodes.push(
        <h2
          key={`h2-${index}`}
          className="mt-3 mb-1.5 text-[1.18em] font-semibold tracking-tight text-emerald-300"
        >
          {renderInlineMarkdown(line.slice(3))}
        </h2>,
      );
      return;
    }

    if (line.startsWith('# ')) {
      nodes.push(
        <h1
          key={`h1-${index}`}
          className="mt-2 mb-2 text-[1.3em] font-bold tracking-tight text-white"
        >
          {renderInlineMarkdown(line.slice(2))}
        </h1>,
      );
      return;
    }

    nodes.push(
      <p key={`p-${index}`} className="mb-2.5 leading-relaxed text-zinc-100">
        {renderInlineMarkdown(line)}
      </p>,
    );
  });

  flushBullets(lines.length);
  return nodes;
}

export function PrompterView({
  scrollContainerRef,
  onUserScroll,
}: PrompterViewProps) {
  const fontSize = useAppStore((s) => s.fontSize);
  const marginX = useAppStore((s) => s.marginX);
  const scripts = useAppStore((s) => s.scripts);
  const activeScriptId = useAppStore((s) => s.activeScriptId);
  const isLocked = useAppStore((s) => s.isLocked);

  const viewMode = useAppStore((s) => s.viewMode);
  const aiPhase = useAppStore((s) => s.aiPhase);
  const aiConfig = useAppStore((s) => s.aiConfig);
  const aiTranscript = useAppStore((s) => s.aiTranscript);
  const aiAnswer = useAppStore((s) => s.aiAnswer);
  const aiError = useAppStore((s) => s.aiError);
  const setViewMode = useAppStore((s) => s.setViewMode);

  const activeScript =
    scripts.find((s) => s.id === activeScriptId) ?? scripts[0];

  return (
    <div className="relative flex-1 overflow-hidden">
      {/* Subtle top reading guide line aligned near webcam eye-line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-10 z-10 flex items-center"
      >
        <div className="h-px w-full bg-gradient-to-r from-transparent via-emerald-400/35 to-transparent" />
      </div>

      {/* Top & bottom soft gradient fades */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-zinc-950/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-8 bg-gradient-to-t from-zinc-950/70 to-transparent"
      />

      <div
        ref={scrollContainerRef}
        onScroll={onUserScroll}
        style={{
          fontSize: `${fontSize}px`,
          paddingLeft: `${marginX}px`,
          paddingRight: `${marginX}px`,
        }}
        className="no-scrollbar h-full overflow-y-auto pt-4 pb-24 text-zinc-100"
      >
        {viewMode === 'qa' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span className="font-medium text-emerald-300">
                  Live AI Q&amp;A
                </span>
                {aiPhase === 'listening' && (
                  <span className="text-rose-300">
                    • Listening ({aiConfig.audioSource === 'system' ? 'System Audio' : 'Mic'})…
                    press Ctrl/Cmd+Shift+A when done
                  </span>
                )}
                {aiPhase === 'transcribing' && (
                  <span className="text-sky-300">• Transcribing question…</span>
                )}
              </div>

              {!isLocked && (
                <button
                  type="button"
                  onClick={() => setViewMode('script')}
                  className="no-drag inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[11px] text-zinc-200 transition hover:bg-white/20"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Script
                </button>
              )}
            </div>

            {aiTranscript && (
              <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm leading-snug text-zinc-300">
                <span className="font-semibold text-zinc-100">Q: </span>
                {aiTranscript}
              </div>
            )}

            {aiError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-sm leading-snug text-rose-200">
                {aiError}
              </div>
            )}

            {aiAnswer ? (
              <div>{renderMarkdownBlocks(aiAnswer)}</div>
            ) : aiPhase === 'streaming' ? (
              <p className="text-sm text-zinc-400">Generating bullet points…</p>
            ) : null}
          </div>
        ) : activeScript ? (
          renderMarkdownBlocks(activeScript.content)
        ) : null}
      </div>
    </div>
  );
}
