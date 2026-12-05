import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, WrapText } from 'lucide-react';
import { inferCodeLanguage, tokenizeCodeLine, type SyntaxTokenKind } from '../utils/codeComparison';

export interface CodeViewerProps {
  code: string;
  language?: string;
  filename?: string;
  maxHeight?: string;
  maxHeightClassName?: string;
  highlightStartLine?: number;
  highlightEndLine?: number;
  startLineNumber?: number;
  defaultWrapLines?: boolean;
  autoScrollToHighlight?: boolean;
  fillHeight?: boolean;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  onBodyScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
}

const SYNTAX_TOKEN_CLASSES: Record<SyntaxTokenKind, string> = {
  comment: 'text-slate-500 italic',
  string: 'text-emerald-300',
  keyword: 'text-sky-300 font-semibold',
  type: 'text-amber-200',
  annotation: 'text-violet-300',
  number: 'text-amber-300',
  plain: 'text-slate-200',
};

export const CodeViewer: React.FC<CodeViewerProps> = ({
  code,
  language = 'text',
  filename,
  maxHeight = '500px',
  maxHeightClassName,
  highlightStartLine,
  highlightEndLine,
  startLineNumber = 1,
  defaultWrapLines,
  autoScrollToHighlight = true,
  fillHeight = false,
  scrollContainerRef,
  onBodyScroll,
}) => {
  const effectiveLang = inferCodeLanguage(filename, language);
  const isMarkdown = effectiveLang === 'markdown';
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(defaultWrapLines ?? isMarkdown);
  const localScrollRef = useRef<HTMLDivElement | null>(null);

  const assignScrollRef = useCallback(
    (node: HTMLDivElement | null) => {
      localScrollRef.current = node;
      if (scrollContainerRef) {
        (scrollContainerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    },
    [scrollContainerRef],
  );

  useEffect(() => {
    setWrapLines(defaultWrapLines ?? isMarkdown);
  }, [defaultWrapLines, isMarkdown]);

  useEffect(() => {
    if (!autoScrollToHighlight || highlightStartLine === undefined) return;
    const container = localScrollRef.current;
    if (!container) return;
    const highlightedRow = container.querySelector<HTMLElement>('[data-highlighted="true"]');
    if (!highlightedRow) return;
    const targetTop =
      highlightedRow.offsetTop - container.clientHeight / 2 + highlightedRow.clientHeight / 2;
    container.scrollTop = Math.max(0, targetTop);
  }, [autoScrollToHighlight, highlightStartLine, highlightEndLine, code, filename]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const lines = useMemo(() => code.split('\n'), [code]);
  const displayName = filename || `generated-screen.${language}`;

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden font-mono text-xs flex flex-col h-full min-w-0 min-h-0 w-full">
      <div className="h-10 min-h-[40px] shrink-0 bg-slate-900 px-3.5 border-b border-slate-800 flex justify-between items-center gap-3 text-slate-400 min-w-0">
        <span className="font-semibold text-slate-300 flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6] shrink-0"></span>
          <span className="truncate" title={displayName}>{displayName}</span>
        </span>
        <div className="shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            title={wrapLines ? 'Disable line wrapping' : 'Wrap long lines'}
            aria-pressed={wrapLines}
            className={`h-7 flex items-center space-x-1 px-2 rounded transition-colors cursor-pointer ${
              wrapLines
                ? 'bg-slate-700 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Wrap</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="h-7 flex items-center space-x-1 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Copy code to clipboard"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      <div
        ref={assignScrollRef}
        onScroll={onBodyScroll}
        data-testid="code-viewer-scroll"
        className={`py-3 pr-4 pl-0 overflow-auto flex-1 min-h-0 [scrollbar-width:thin] [scrollbar-color:#334155_transparent] ${
          fillHeight ? '' : maxHeightClassName ?? ''
        }`}
        style={!fillHeight && !maxHeightClassName ? { maxHeight } : undefined}
      >
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, idx) => {
              const lineNumber = startLineNumber + idx;
              const highlighted =
                highlightStartLine !== undefined &&
                lineNumber >= highlightStartLine &&
                lineNumber <= (highlightEndLine ?? highlightStartLine);
              const tokens = tokenizeCodeLine(line, effectiveLang);
              return (
                <tr
                  key={lineNumber}
                  data-highlighted={highlighted || undefined}
                  className={`leading-6 ${
                    highlighted ? 'bg-amber-500/20' : 'hover:bg-slate-900/60'
                  }`}
                >
                  <td
                    className={`w-12 min-w-[3rem] select-none pr-3 pl-2 text-right align-top border-r border-slate-800/80 ${
                      highlighted ? 'text-amber-300 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {lineNumber}
                  </td>
                  <td
                    className={`pl-3 ${
                      wrapLines ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'whitespace-pre'
                    }`}
                  >
                    {tokens.map((token, tokenIdx) => (
                      <span key={tokenIdx} className={SYNTAX_TOKEN_CLASSES[token.kind]}>
                        {token.text}
                      </span>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
