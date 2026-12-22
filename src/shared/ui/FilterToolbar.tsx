import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';

export interface FilterToolbarContextValue {
  containerWidth: number;
  isCompact: boolean;
  isNarrow: boolean;
}

const FilterToolbarContext = createContext<FilterToolbarContextValue | null>(null);

export const useFilterToolbarContext = (): FilterToolbarContextValue | null =>
  useContext(FilterToolbarContext);

export interface FilterToolbarProps {
  children?: React.ReactNode | ((ctx: FilterToolbarContextValue) => React.ReactNode);
  actions?: React.ReactNode;
  /** Optional advanced filters rendered inside a compact popover when toggled. */
  advancedFilters?: React.ReactNode;
  /** Number of currently active advanced filters (shows badge count on Filters button). */
  activeAdvancedCount?: number;
  /** Show Reset button only when true. */
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  compactBelow?: number;
  narrowBelow?: number;
  className?: string;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  children,
  actions,
  advancedFilters,
  activeAdvancedCount = 0,
  hasActiveFilters = false,
  onResetFilters,
  compactBelow = 1120,
  narrowBelow = 720,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1280 ? compactBelow + 80 : compactBelow - 120;
    }
    return compactBelow + 80;
  });
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = (w: number) => {
      if (w > 0) {
        setContainerWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
      }
    };

    updateWidth(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      const handleResize = () => updateWidth(el.getBoundingClientRect().width);
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) updateWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ctx: FilterToolbarContextValue = {
    containerWidth,
    isCompact: containerWidth < compactBelow,
    isNarrow: containerWidth < narrowBelow,
  };

  const renderedChildren = typeof children === 'function' ? children(ctx) : children;

  return (
    <FilterToolbarContext.Provider value={ctx}>
      <div
        ref={containerRef}
        className={`bg-white border border-[#DCE3EC] rounded-2xl p-3 mb-4 shadow-2xs relative ${className}`}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            {renderedChildren}
          </div>

          {(actions || advancedFilters || (hasActiveFilters && onResetFilters)) && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 min-w-0">
              {actions}

              {advancedFilters && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((prev) => !prev)}
                    aria-expanded={advancedOpen}
                    className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      activeAdvancedCount > 0 || advancedOpen
                        ? 'border-[#244A70] bg-[#EEF1F6] text-[#244A70]'
                        : 'border-[#DCE3EC] bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>Filters{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}</span>
                  </button>

                  {advancedOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setAdvancedOpen(false)}
                      />
                      <div className="absolute right-0 mt-1.5 w-72 sm:w-80 bg-white border border-[#DCE3EC] rounded-xl shadow-lg p-3.5 z-40 space-y-3">
                        {advancedFilters}
                      </div>
                    </>
                  )}
                </div>
              )}

              {hasActiveFilters && onResetFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </FilterToolbarContext.Provider>
  );
};

export interface ResponsiveFilterOption {
  value: string;
  label: string;
  dropdownLabel?: string;
}

export interface ResponsiveOptionFilterProps {
  options: ResponsiveFilterOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** Container width (px) below which segmented buttons collapse into a select dropdown. */
  collapseBelow?: number;
  /** Optional explicit container width; falls back to FilterToolbar context or internal ResizeObserver. */
  containerWidth?: number;
  ariaLabel?: string;
  showIcon?: boolean;
  className?: string;
}

/**
 * Container-aware segmented filter:
 * - Wide container (>= collapseBelow): renders single-row segmented buttons (never wraps).
 * - Narrow container (< collapseBelow): renders a compact <select> dropdown.
 * Both modes share the exact same value/onChange state.
 */
export const ResponsiveOptionFilter: React.FC<ResponsiveOptionFilterProps> = ({
  options,
  value,
  onChange,
  label,
  collapseBelow = 1040,
  containerWidth: explicitWidth,
  ariaLabel,
  showIcon = true,
  className = '',
}) => {
  const toolbarCtx = useFilterToolbarContext();
  const selfRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1280 ? collapseBelow + 80 : collapseBelow - 120;
    }
    return collapseBelow + 80;
  });

  const hasUpstreamWidth = explicitWidth !== undefined || toolbarCtx !== null;

  useEffect(() => {
    if (hasUpstreamWidth) return;
    const el = selfRef.current;
    if (!el) return;

    const updateWidth = (w: number) => {
      if (w > 0) {
        setMeasuredWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
      }
    };

    updateWidth(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      const handleResize = () => updateWidth(el.getBoundingClientRect().width);
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) updateWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasUpstreamWidth]);

  const effectiveWidth = explicitWidth ?? toolbarCtx?.containerWidth ?? measuredWidth;
  const isDropdown = effectiveWidth < collapseBelow;

  return (
    <div ref={selfRef} className={`min-w-0 ${className}`}>
      {isDropdown ? (
        <div className="h-8 inline-flex items-center gap-1.5 pl-3 rounded-xl border border-[#DCE3EC] bg-white text-slate-700 shadow-2xs max-w-full">
          {showIcon && <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />}
          {label && <span className="text-xs font-semibold text-slate-500 shrink-0">{label}:</span>}
          <NativeSelect
            aria-label={ariaLabel || label || 'Filter options'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            wrapperClassName="max-w-[180px]"
            className="bg-transparent text-xs font-semibold text-[#17263A] focus:outline-none cursor-pointer"
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.dropdownLabel ?? opt.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <div className="flex items-center flex-nowrap gap-1.5" role="group" aria-label={ariaLabel || label || 'Filter options'}>
          {label && (
            <span className="text-xs font-bold text-slate-600 inline-flex items-center gap-1.5 mr-0.5 shrink-0">
              {showIcon && <Filter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span>{label}:</span>
            </span>
          )}
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              aria-pressed={value === opt.value}
              className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                value === opt.value
                  ? 'bg-primary text-white shadow-2xs'
                  : 'bg-[#F8FAFC] text-slate-700 hover:bg-[#DCE3EC]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default FilterToolbar;
