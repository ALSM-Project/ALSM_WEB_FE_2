import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ArrowRightLeft,
  Code2,
  FileCode,
  Link2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import {
  countCodeLines,
  inferCodeLanguage,
  type DivisionKey,
  type GeneratedFileLike,
  type LineRange,
  type MethodMappingEntry,
} from '../utils/codeComparison';
import { CodeViewer } from './CodeViewer';
import { CodeEditor } from './CodeEditor';
import { GeneratedFileSelector } from './GeneratedFileSelector';

const SPLIT_STORAGE_KEY = 'alsm.comparison.splitRatio';
const MIN_SPLIT_PERCENT = 30;
const MAX_SPLIT_PERCENT = 70;
const COMPACT_CONTAINER_BREAKPOINT = 880;
const OVERFLOW_ACTIONS_BREAKPOINT = 1160;

function readInitialSplitRatio(): number {
  if (typeof window === 'undefined') return 50;
  try {
    const raw = window.localStorage.getItem(SPLIT_STORAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= MIN_SPLIT_PERCENT && parsed <= MAX_SPLIT_PERCENT) {
      return Math.round(parsed);
    }
  } catch {
    // ignore storage errors
  }
  return 50;
}

function detectInitialCompact(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth > 0 ? window.innerWidth < 900 : false;
}

export interface CodeComparisonWorkspaceProps {
  /** Left panel source code & metadata */
  sourceCode: string;
  sourceFilename: string;
  sourceLanguage?: string;
  sourceLoading?: boolean;
  leftTitle?: string;
  leftBadgeLabel?: string;
  sourceHighlightRange?: LineRange;

  /** Right panel generated files */
  files: GeneratedFileLike[];
  selectedFileIndex: number;
  onSelectFile: (index: number) => void;
  rightTitle?: string;
  targetHighlightRange?: LineRange;

  /** Division mapping bar (optional) */
  showDivisionMapping?: boolean;
  activeDivision?: DivisionKey;
  onSelectDivision?: (division: DivisionKey) => void;
  hasJobFile?: boolean;
  hasModelFile?: boolean;
  hasTaskletFile?: boolean;
  methodMappings?: MethodMappingEntry[];

  /** Optional edit / replace controls for generated target file */
  allowEdit?: boolean;
  isReadOnly?: boolean;
  isEditing?: boolean;
  editedCode?: string;
  isSavingCode?: boolean;
  onStartEdit?: () => void;
  onCancelEdit?: () => void;
  onSaveEdit?: () => void;
  onChangeEditedCode?: (next: string) => void;
  onResetEditedCode?: () => void;
  onTriggerUploadReplace?: () => void;

  /** Feedback alerts rendered above both columns so panel tops never shift */
  feedbackBanner?: React.ReactNode;

  /** Optional custom body override on right pane (e.g., Live 3270 Terminal Preview in BMS split view) */
  customRightBody?: React.ReactNode;
  customRightFileBar?: React.ReactNode;
  customRightLineCountLabel?: string;
  hideFileSelector?: boolean;
  testId?: string;
}

export const CodeComparisonWorkspace: React.FC<CodeComparisonWorkspaceProps> = ({
  sourceCode,
  sourceFilename,
  sourceLanguage = 'cobol',
  sourceLoading = false,
  leftTitle = 'Original COBOL',
  leftBadgeLabel = 'COBOL',
  sourceHighlightRange,

  files,
  selectedFileIndex,
  onSelectFile,
  rightTitle = 'Generated Java',
  targetHighlightRange,

  showDivisionMapping = false,
  activeDivision = 'ALL',
  onSelectDivision,
  hasJobFile = false,
  hasModelFile = false,
  hasTaskletFile = false,

  allowEdit = false,
  isReadOnly = false,
  isEditing = false,
  editedCode = '',
  isSavingCode = false,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onChangeEditedCode,
  onResetEditedCode,
  onTriggerUploadReplace,

  feedbackBanner,
  customRightBody,
  customRightFileBar,
  customRightLineCountLabel,
  hideFileSelector = false,
  testId = 'code-comparison-workspace',
}) => {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const splitGridRef = useRef<HTMLDivElement | null>(null);
  const expandButtonRef = useRef<HTMLButtonElement | null>(null);
  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightViewerScrollRef = useRef<HTMLDivElement | null>(null);
  const rightEditorScrollRef = useRef<HTMLTextAreaElement | null>(null);
  const isSyncingRef = useRef(false);
  const overflowMenuRef = useRef<HTMLDivElement | null>(null);
  const preservedScrollRef = useRef<{ leftTop: number; rightTop: number }>({ leftTop: 0, rightTop: 0 });
  const wasExpandedRef = useRef(false);

  const [splitRatio, setSplitRatio] = useState<number>(readInitialSplitRatio);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [isCompactMode, setIsCompactMode] = useState<boolean>(detectInitialCompact);
  const [mobileActivePane, setMobileActivePane] = useState<'source' | 'target'>('target');
  const [syncScroll, setSyncScroll] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [overflowOpen, setOverflowOpen] = useState<boolean>(false);

  const safeFileIndex = selectedFileIndex >= 0 && selectedFileIndex < files.length ? selectedFileIndex : 0;
  const selectedFile = files[safeFileIndex] ?? null;
  const sourceLoc = useMemo(() => countCodeLines(sourceCode), [sourceCode]);
  const targetLoc = useMemo(
    () => countCodeLines(isEditing ? editedCode : (selectedFile?.content ?? '')),
    [isEditing, editedCode, selectedFile?.content],
  );
  const targetLanguage = inferCodeLanguage(selectedFile?.relativePath, selectedFile?.language);

  // Measure actual workspace container width so sidebar collapse/expand updates layout seamlessly
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;

    const updateWidth = (measuredWidth: number) => {
      if (measuredWidth <= 0) return;
      setContainerWidth(measuredWidth);
      setIsCompactMode(measuredWidth < COMPACT_CONTAINER_BREAKPOINT);
    };

    if (el.clientWidth > 0) {
      updateWidth(el.clientWidth);
    }

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          updateWidth(entry.contentRect.width);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const onResize = () => {
      if (el.clientWidth > 0) updateWidth(el.clientWidth);
      else if (window.innerWidth > 0) setIsCompactMode(window.innerWidth < 900);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Close overflow action menu on outside click
  useEffect(() => {
    if (!overflowOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (overflowMenuRef.current && !overflowMenuRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [overflowOpen]);

  // Persist split ratio locally when changed
  useEffect(() => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(splitRatio));
    } catch {
      // ignore storage errors
    }
  }, [splitRatio]);

  // Restore scroll positions and focus when entering/exiting Expand View
  useEffect(() => {
    if (wasExpandedRef.current !== isExpanded) {
      wasExpandedRef.current = isExpanded;
      requestAnimationFrame(() => {
        if (leftScrollRef.current) {
          leftScrollRef.current.scrollTop = preservedScrollRef.current.leftTop;
        }
        const rightTarget = isEditing ? rightEditorScrollRef.current : rightViewerScrollRef.current;
        if (rightTarget) {
          rightTarget.scrollTop = preservedScrollRef.current.rightTop;
        }
        if (!isExpanded) {
          expandButtonRef.current?.focus();
        }
      });
    }
  }, [isExpanded, isEditing]);

  // Support Escape key to exit Expanded View
  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        toggleExpandedView(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const captureScrollPositions = useCallback(() => {
    const rightEl = isEditing ? rightEditorScrollRef.current : rightViewerScrollRef.current;
    preservedScrollRef.current = {
      leftTop: leftScrollRef.current?.scrollTop ?? 0,
      rightTop: rightEl?.scrollTop ?? 0,
    };
  }, [isEditing]);

  const toggleExpandedView = (nextExpanded?: boolean) => {
    captureScrollPositions();
    setIsExpanded((prev) => (nextExpanded !== undefined ? nextExpanded : !prev));
  };

  const resetLayout = () => {
    setSplitRatio(50);
  };

  // Proportional scroll synchronization across unequal-length COBOL and Java files
  const syncScrollToPeer = useCallback(
    (source: HTMLElement, target: HTMLElement | null) => {
      if (!syncScroll || isSyncingRef.current || !target) return;
      const sourceMax = source.scrollHeight - source.clientHeight;
      const targetMax = target.scrollHeight - target.clientHeight;
      if (sourceMax <= 0 || targetMax <= 0) return;

      isSyncingRef.current = true;
      const ratio = source.scrollTop / sourceMax;
      target.scrollTop = Math.round(ratio * targetMax);
      requestAnimationFrame(() => {
        isSyncingRef.current = false;
      });
    },
    [syncScroll],
  );

  const handleLeftBodyScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const target = isEditing ? rightEditorScrollRef.current : rightViewerScrollRef.current;
      syncScrollToPeer(e.currentTarget, target);
    },
    [isEditing, syncScrollToPeer],
  );

  const handleRightBodyScroll = useCallback(
    (e: React.UIEvent<HTMLElement>) => {
      syncScrollToPeer(e.currentTarget, leftScrollRef.current);
    },
    [syncScrollToPeer],
  );

  // Draggable split divider (mouse/pointer + keyboard)
  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCompactMode) return;
    e.preventDefault();
    setIsDragging(true);
    const grid = splitGridRef.current;
    if (!grid) return;

    const handleMove = (moveEvent: PointerEvent) => {
      const rect = grid.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(MIN_SPLIT_PERCENT, Math.min(MAX_SPLIT_PERCENT, Math.round(rawPercent)));
      setSplitRatio(clamped);
    };

    const handleUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleDividerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 2;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitRatio((prev) => Math.max(MIN_SPLIT_PERCENT, prev - step));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitRatio((prev) => Math.min(MAX_SPLIT_PERCENT, prev + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSplitRatio(MIN_SPLIT_PERCENT);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSplitRatio(MAX_SPLIT_PERCENT);
    } else if (e.key === 'Enter' || e.key === '0') {
      e.preventDefault();
      setSplitRatio(50);
    }
  };

  const useOverflowMenu = containerWidth > 0 && containerWidth < OVERFLOW_ACTIONS_BREAKPOINT;

  const renderRightHeaderActions = () => {
    if (!allowEdit) return null;
    if (isReadOnly) {
      return (
        <span
          className="px-2 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-600 text-[11px] font-medium shrink-0"
          title="Editing is disabled for read-only contracts"
        >
          Read-only
        </span>
      );
    }

    if (isEditing) {
      return (
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={onCancelEdit}
            disabled={isSavingCode}
            className="text-xs space-x-1 border-slate-300 hover:bg-slate-100 text-slate-700 h-7 px-2.5"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </Button>
          <Button
            size="sm"
            onClick={onSaveEdit}
            disabled={isSavingCode}
            className="text-xs space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-7 px-2.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingCode ? 'Saving...' : 'Save & Update'}</span>
          </Button>
        </div>
      );
    }

    if (useOverflowMenu) {
      return (
        <div className="flex items-center gap-1.5 shrink-0 relative" ref={overflowMenuRef}>
          <Button
            size="sm"
            variant="outline"
            onClick={onStartEdit}
            className="text-xs space-x-1 border-[#0652CC] text-[#0652CC] hover:bg-blue-50 h-7 px-2.5 font-semibold"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit File</span>
          </Button>
          {onTriggerUploadReplace && (
            <>
              <button
                type="button"
                aria-label="More file actions"
                aria-expanded={overflowOpen}
                onClick={() => setOverflowOpen((prev) => !prev)}
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {overflowOpen && (
                <div className="absolute right-0 top-full mt-1 z-40 w-44 bg-white border border-slate-200 rounded-xl shadow-lg py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOverflowOpen(false);
                      onTriggerUploadReplace();
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>Upload &amp; Replace</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {onTriggerUploadReplace && (
          <Button
            size="sm"
            variant="outline"
            onClick={onTriggerUploadReplace}
            className="text-xs space-x-1 border-slate-300 hover:bg-slate-50 text-slate-700 h-7 px-2.5"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>Upload &amp; Replace</span>
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={onStartEdit}
          className="text-xs space-x-1 border-[#0652CC] text-[#0652CC] hover:bg-blue-50 h-7 px-2.5 font-semibold"
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>Edit File</span>
        </Button>
      </div>
    );
  };

  const leftPanelNode = (
    <section
      aria-label={leftTitle}
      data-testid="comparison-left-panel"
      className="flex flex-col min-w-0 min-h-0 h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs"
    >
      {/* Standardized Panel Header (locked 44px height) */}
      <div className="h-11 min-h-[44px] shrink-0 px-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode className="w-4 h-4 text-[#0652CC] shrink-0" aria-hidden="true" />
          <h3 className="text-xs font-bold text-slate-900 truncate">{leftTitle}</h3>
        </div>
        <span className="text-[11px] font-mono font-medium text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
          {sourceLoading ? 'Loading...' : `${sourceLoc} lines`}
        </span>
      </div>

      {/* Standardized Single-Row Source File Bar (locked 44px height, aligns 1:1 with right File Selector) */}
      <div className="h-11 min-h-[44px] shrink-0 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 min-w-0">
        <div
          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2 w-full min-w-0"
          title={sourceFilename}
        >
          <span className="font-mono text-xs font-semibold text-slate-800 truncate">
            {sourceFilename}
          </span>
          <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-semibold font-sans shrink-0 leading-none">
            {leftBadgeLabel}
          </span>
        </div>
      </div>

      {/* Code Body Viewport */}
      <div className="flex-1 min-h-0 p-2 bg-slate-50/40 flex flex-col">
        <CodeViewer
          code={sourceCode}
          filename={sourceFilename}
          language={sourceLanguage}
          fillHeight
          highlightStartLine={sourceHighlightRange?.start}
          highlightEndLine={sourceHighlightRange?.end}
          scrollContainerRef={leftScrollRef}
          onBodyScroll={handleLeftBodyScroll}
        />
      </div>
    </section>
  );

  const rightPanelNode = (
    <section
      aria-label={rightTitle}
      data-testid="comparison-right-panel"
      className="flex flex-col min-w-0 min-h-0 h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs"
    >
      {/* Standardized Panel Header (locked 44px height) */}
      <div className="h-11 min-h-[44px] shrink-0 px-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <h3 className="text-xs font-bold text-slate-900 truncate">{rightTitle}</h3>
          {isEditing && (
            <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-300 shrink-0 leading-none">
              Editing
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <span className="text-[11px] font-mono font-medium text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
            {customRightLineCountLabel ?? `${targetLoc} lines`}
          </span>
          {renderRightHeaderActions()}
        </div>
      </div>

      {/* Standardized Single-Row File Selector Bar (locked 44px height) */}
      <div className="h-11 min-h-[44px] shrink-0 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 min-w-0">
        {customRightFileBar ? (
          customRightFileBar
        ) : !hideFileSelector ? (
          <GeneratedFileSelector
            files={files}
            selectedIndex={safeFileIndex}
            onSelect={onSelectFile}
          />
        ) : (
          <div className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50/80 flex items-center w-full min-w-0">
            <span className="font-mono text-xs font-semibold text-slate-800 truncate">
              {selectedFile?.relativePath ?? 'Generated Output'}
            </span>
          </div>
        )}
      </div>

      {/* Code Body Viewport */}
      <div className="flex-1 min-h-0 p-2 bg-slate-50/40 flex flex-col">
        {customRightBody ? (
          customRightBody
        ) : isEditing && selectedFile ? (
          <CodeEditor
            code={editedCode}
            onChange={(next) => onChangeEditedCode?.(next)}
            onSave={onSaveEdit}
            onReset={onResetEditedCode}
            isModified={editedCode !== selectedFile.content}
            filename={selectedFile.relativePath}
            language={targetLanguage}
            fillHeight
            readOnly={isReadOnly}
            scrollContainerRef={rightEditorScrollRef}
            onBodyScroll={handleRightBodyScroll}
          />
        ) : (
          <CodeViewer
            code={selectedFile?.content ?? ''}
            filename={selectedFile?.relativePath}
            language={targetLanguage}
            fillHeight
            highlightStartLine={targetHighlightRange?.start}
            highlightEndLine={targetHighlightRange?.end}
            scrollContainerRef={rightViewerScrollRef}
            onBodyScroll={handleRightBodyScroll}
          />
        )}
      </div>
    </section>
  );

  const workspaceBody = (
    <div
      ref={workspaceRef}
      data-testid={testId}
      className={
        isExpanded
          ? 'fixed inset-0 z-[70] bg-slate-100 p-3 sm:p-5 flex flex-col gap-3 min-w-0 min-h-0'
          : 'space-y-3 min-w-0'
      }
      role={isExpanded ? 'dialog' : undefined}
      aria-modal={isExpanded ? true : undefined}
      aria-label={isExpanded ? 'Expanded code comparison workspace' : undefined}
    >
      {/* Optional Division-to-Component Mapping Bar */}
      {showDivisionMapping && onSelectDivision && (
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-2xs shrink-0">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-slate-800 flex items-center gap-1.5 shrink-0">
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#0652CC]" />
                <span>Division-to-Component Mapping</span>
              </span>
              <span className="text-slate-500 hidden sm:inline truncate">
                Select a division to jump both views to the mapped location
              </span>
            </div>
            <div className="flex items-center flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSelectDivision('ALL')}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  activeDivision === 'ALL'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                View All
              </button>
              <button
                type="button"
                onClick={() => onSelectDivision('IDENTIFICATION')}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  activeDivision === 'IDENTIFICATION'
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                }`}
              >
                <span>IDENTIFICATION</span>
                {hasJobFile && (
                  <>
                    <ArrowRight className="w-3 h-3 opacity-75" />
                    <span className="font-mono">Job.java</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSelectDivision('DATA')}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  activeDivision === 'DATA'
                    ? 'bg-purple-600 border-purple-600 text-white'
                    : 'bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100'
                }`}
              >
                <span>WORKING-STORAGE</span>
                {hasModelFile && (
                  <>
                    <ArrowRight className="w-3 h-3 opacity-75" />
                    <span className="font-mono">Model.java</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSelectDivision('PROCEDURE')}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  activeDivision === 'PROCEDURE'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <span>PROCEDURE DIVISION</span>
                {hasTaskletFile && (
                  <>
                    <ArrowRight className="w-3 h-3 opacity-75" />
                    <span className="font-mono">Tasklet.java</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shared Compact Comparison Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
          <span className="font-semibold text-slate-800 whitespace-nowrap">Comparison Workspace</span>
          {!isCompactMode && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[11px]">
              {splitRatio}% / {100 - splitRatio}%
            </span>
          )}
          {syncScroll && (
            <span className="hidden md:inline text-[11px] text-slate-500 truncate">
              Proportional scroll sync active (COBOL &amp; Java line counts differ)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!customRightBody && !isCompactMode && (
            <Button
              size="sm"
              variant={syncScroll ? 'primary' : 'outline'}
              onClick={() => setSyncScroll((prev) => !prev)}
              aria-pressed={syncScroll}
              title="Proportional scroll sync across source and generated panels (COBOL and Java line counts differ)"
              className={`h-7 px-2.5 text-xs gap-1.5 ${
                syncScroll
                  ? 'bg-[#244A70] text-white border-[#244A70] hover:bg-[#1B3856]'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Sync Scroll</span>
            </Button>
          )}

          {!isCompactMode && (
            <Button
              size="sm"
              variant="outline"
              onClick={resetLayout}
              disabled={splitRatio === 50}
              title="Reset comparison split to 50:50"
              className="h-7 px-2.5 text-xs gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Layout</span>
            </Button>
          )}

          <button
            ref={expandButtonRef}
            type="button"
            onClick={() => toggleExpandedView()}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 h-7 px-2.5 text-xs gap-1.5 font-semibold transition-colors cursor-pointer"
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Expanded View</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Expand View</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback alerts sit above the split grid so panel heights and starting positions stay aligned */}
      {feedbackBanner && <div className="shrink-0">{feedbackBanner}</div>}

      {/* Main Comparison Area: Side-by-side Split Grid OR Responsive Tabbed Mode */}
      {isCompactMode ? (
        <div className={isExpanded ? 'flex flex-col flex-1 min-h-0 gap-2.5' : 'flex flex-col gap-2.5'}>
          <div
            role="tablist"
            aria-label="Source and generated comparison tabs"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-200/75 rounded-xl shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileActivePane === 'source'}
              onClick={() => setMobileActivePane('source')}
              className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer truncate px-2 ${
                mobileActivePane === 'source'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Original Source ({sourceLoc}L)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileActivePane === 'target'}
              onClick={() => setMobileActivePane('target')}
              className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer truncate px-2 ${
                mobileActivePane === 'target'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Generated Source ({targetLoc}L)
            </button>
          </div>

          <div className={isExpanded ? 'flex-1 min-h-0' : 'h-[540px]'}>
            {mobileActivePane === 'source' ? leftPanelNode : rightPanelNode}
          </div>
        </div>
      ) : (
        <div
          ref={splitGridRef}
          data-testid="comparison-split-grid"
          className={`grid items-stretch min-w-0 min-h-0 ${
            isExpanded ? 'flex-1 h-full' : 'h-[600px]'
          } ${isDragging ? 'select-none cursor-col-resize' : ''}`}
          style={{
            gridTemplateColumns: `minmax(0, ${splitRatio}fr) 10px minmax(0, ${100 - splitRatio}fr)`,
          }}
        >
          {leftPanelNode}

          {/* Resizable Vertical Divider */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize comparison panels"
            aria-valuemin={MIN_SPLIT_PERCENT}
            aria-valuemax={MAX_SPLIT_PERCENT}
            aria-valuenow={splitRatio}
            tabIndex={0}
            onPointerDown={handleDividerPointerDown}
            onKeyDown={handleDividerKeyDown}
            onDoubleClick={resetLayout}
            title="Drag or use Left/Right arrows to resize panels (double-click to reset)"
            className="group flex items-center justify-center cursor-col-resize focus:outline-none touch-none"
          >
            <div
              className={`w-1 h-16 rounded-full transition-colors ${
                isDragging
                  ? 'bg-[#0652CC]'
                  : 'bg-slate-300 group-hover:bg-[#0652CC] group-focus-visible:bg-[#0652CC]'
              }`}
            />
          </div>

          {rightPanelNode}
        </div>
      )}
    </div>
  );

  if (isExpanded && typeof document !== 'undefined') {
    return createPortal(workspaceBody, document.body);
  }

  return workspaceBody;
};
