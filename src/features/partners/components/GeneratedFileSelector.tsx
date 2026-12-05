import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, FileCode2, Search, Check } from 'lucide-react';
import { countCodeLines, getGeneratedFileMeta, type GeneratedFileLike } from '../utils/codeComparison';

export interface GeneratedFileSelectorProps {
  files: GeneratedFileLike[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export const GeneratedFileSelector: React.FC<GeneratedFileSelectorProps> = ({
  files,
  selectedIndex,
  onSelect,
  disabled = false,
  ariaLabel = 'Select generated file',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedPos, setHighlightedPos] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const safeIndex = selectedIndex >= 0 && selectedIndex < files.length ? selectedIndex : 0;
  const selectedFile = files[safeIndex];
  const selectedMeta = selectedFile ? getGeneratedFileMeta(selectedFile.relativePath) : null;

  const indexedFiles = useMemo(
    () =>
      files.map((file, index) => ({
        file,
        index,
        meta: getGeneratedFileMeta(file.relativePath),
        lines: countCodeLines(file.content),
      })),
    [files],
  );

  const filteredFiles = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return indexedFiles;
    return indexedFiles.filter(
      ({ file, meta }) =>
        file.relativePath.toLowerCase().includes(trimmed) ||
        meta.fileName.toLowerCase().includes(trimmed) ||
        meta.badge.toLowerCase().includes(trimmed),
    );
  }, [indexedFiles, query]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedFilteredIdx = filteredFiles.findIndex((item) => item.index === safeIndex);
    setHighlightedPos(selectedFilteredIdx >= 0 ? selectedFilteredIdx : 0);
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, safeIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  const handleChoose = (fileIndex: number) => {
    onSelect(fileIndex);
    setIsOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return;
    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      setQuery('');
      triggerRef.current?.focus();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedPos((prev) => (filteredFiles.length > 0 ? (prev + 1) % filteredFiles.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedPos((prev) =>
        filteredFiles.length > 0 ? (prev - 1 + filteredFiles.length) % filteredFiles.length : 0,
      );
    } else if (event.key === 'Home') {
      event.preventDefault();
      setHighlightedPos(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setHighlightedPos(Math.max(0, filteredFiles.length - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredFiles[highlightedPos];
      if (target) handleChoose(target.index);
    }
  };

  if (!selectedFile || !selectedMeta) {
    return (
      <div className="h-8 flex items-center text-xs text-slate-400 font-mono truncate">
        No generated files
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative w-full min-w-0" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        title={selectedFile.relativePath}
        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#244A70]/25 focus:border-[#244A70] flex items-center justify-between gap-2 text-xs transition-colors min-w-0 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0 flex-1 text-left">
          <FileCode2 className="w-3.5 h-3.5 text-[#244A70] shrink-0" aria-hidden="true" />
          <span className="font-mono font-semibold text-slate-800 truncate">
            {selectedMeta.fileName}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold font-sans shrink-0 leading-none ${selectedMeta.badgeClassName}`}
          >
            {selectedMeta.badge}
          </span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0 text-[11px] text-slate-500 font-mono">
          <span>
            {safeIndex + 1}/{files.length}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </span>
      </button>

      {/* Keep listbox in DOM with hidden attribute so collapsed height stays zero while preserving accessibility & tests */}
      <div
        hidden={!isOpen}
        aria-hidden={!isOpen}
        className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
      >
        <div className="p-2 border-b border-slate-100 bg-slate-50/70">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedPos(0);
              }}
              placeholder="Filter generated files..."
              aria-label="Filter generated files"
              className="w-full h-7 pl-8 pr-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#244A70] font-sans text-slate-800 placeholder-slate-400"
            />
          </div>
        </div>

        <ul
          role="listbox"
          aria-label={ariaLabel}
          className="max-h-64 overflow-y-auto divide-y divide-slate-100 py-1"
        >
          {filteredFiles.length === 0 ? (
            <li className="px-3 py-3 text-xs text-slate-500 text-center">
              No matching files found.
            </li>
          ) : (
            filteredFiles.map(({ file, index, meta, lines }, pos) => {
              const isSelected = index === safeIndex;
              const isHighlighted = pos === highlightedPos;
              return (
                <li
                  key={file.relativePath}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedPos(pos)}
                  onClick={() => handleChoose(index)}
                  title={file.relativePath}
                  className={`px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#EEF4FC] text-[#173A64]'
                      : isHighlighted
                        ? 'bg-slate-50 text-slate-900'
                        : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-semibold truncate">{meta.fileName}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 leading-none ${meta.badgeClassName}`}
                      >
                        {meta.badge}
                      </span>
                    </div>
                    {meta.directory && (
                      <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        {meta.directory}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-slate-400">{lines}L</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#0652CC]" aria-hidden="true" />}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};
