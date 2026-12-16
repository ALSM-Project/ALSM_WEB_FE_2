import React, { useState, useRef, useCallback } from 'react';
import { Copy, Check, RotateCcw, Save } from 'lucide-react';

export interface CodeEditorProps {
  code: string;
  onChange: (newCode: string) => void;
  onReset?: () => void;
  onSave?: () => void;
  isModified?: boolean;
  filename?: string;
  language?: string;
  readOnly?: boolean;
  height?: string;
  fillHeight?: boolean;
  scrollContainerRef?: React.RefObject<HTMLTextAreaElement | null>;
  onBodyScroll?: (e: React.UIEvent<HTMLTextAreaElement>) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  onChange,
  onReset,
  onSave,
  isModified = false,
  filename,
  language = 'tsx',
  readOnly = false,
  height = '560px',
  fillHeight = false,
  scrollContainerRef,
  onBodyScroll,
}) => {
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  const assignTextareaRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      textareaRef.current = node;
      if (scrollContainerRef) {
        (scrollContainerRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
      }
    },
    [scrollContainerRef],
  );

  const lines = code.split('\n');
  const lineCount = lines.length;
  const displayName = filename || `generated-screen.${language}`;

  // Synchronize vertical scroll between textarea and line numbers gutter
  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
    onBodyScroll?.(e);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      onSave?.();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const val = textarea.value;
      const nextCode = val.substring(0, start) + '  ' + val.substring(end);
      onChange(nextCode);

      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  return (
    <div
      className={`bg-slate-950 border border-slate-800 rounded-xl overflow-hidden font-mono text-xs flex flex-col min-w-0 w-full ${
        fillHeight ? 'h-full min-h-0' : 'shadow-inner'
      }`}
    >
      {/* Editor Header Bar — locked to exact same h-10 height as CodeViewer */}
      <div className="h-10 min-h-[40px] shrink-0 bg-slate-900 px-3.5 border-b border-slate-800 flex justify-between items-center gap-3 text-slate-400 select-none min-w-0">
        <div className="flex items-center space-x-2 min-w-0 flex-1">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6] shrink-0"></span>
          <span className="font-semibold text-slate-200 truncate" title={displayName}>
            {displayName}
          </span>
          {isModified && (
            <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] px-1.5 py-0.5 rounded font-mono font-medium shrink-0 leading-none">
              Modified
            </span>
          )}
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              className="h-7 flex items-center space-x-1 px-2.5 rounded bg-[#244A70] hover:bg-primary-hover text-white font-semibold transition-colors shadow-xs cursor-pointer"
              title="Save code"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Code</span>
            </button>
          )}

          {isModified && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="h-7 flex items-center space-x-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-amber-200 border border-slate-700 transition-colors cursor-pointer"
              title="Reset code back to the initial conversion output"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="h-7 flex items-center space-x-1 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Code Editor Body */}
      <div
        className={`relative flex flex-1 min-h-0 overflow-hidden ${fillHeight ? '' : ''}`}
        style={fillHeight ? undefined : { height }}
      >
        {/* Line Numbers Gutter */}
        <div
          ref={lineNumbersRef}
          aria-hidden="true"
          className="w-12 min-w-[3rem] bg-slate-900/60 border-r border-slate-800/80 py-3 pr-3 pl-2 select-none text-right font-mono text-slate-600 text-xs overflow-hidden leading-6 shrink-0"
          style={{ lineHeight: '1.5rem' }}
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i + 1} className="h-6">
              {i + 1}
            </div>
          ))}
        </div>

        {/* Editable Textarea */}
        <textarea
          ref={assignTextareaRef}
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          readOnly={readOnly}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          className="flex-1 min-w-0 py-3 pl-3 pr-4 bg-transparent text-slate-100 font-mono text-xs resize-none focus:outline-none overflow-auto leading-6 whitespace-pre tab-size-2 select-text [scrollbar-width:thin] [scrollbar-color:#334155_transparent]"
          style={{
            lineHeight: '1.5rem',
            tabSize: 2,
          }}
          placeholder="// Paste or edit generated source code here..."
        />
      </div>

      {/* Editor Footer Bar */}
      <div className="h-8 min-h-[32px] shrink-0 bg-slate-900/80 px-4 border-t border-slate-800 flex justify-between items-center text-[11px] text-slate-500 font-mono">
        <div className="flex items-center space-x-3">
          <span>Lines: {lineCount}</span>
          <span>Chars: {code.length}</span>
        </div>
        <div className="text-slate-400">
          Press <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-[10px]">Tab</kbd> for 2 spaces
        </div>
      </div>
    </div>
  );
};

export default CodeEditor;
