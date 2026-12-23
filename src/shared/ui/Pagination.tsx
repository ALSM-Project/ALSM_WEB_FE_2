import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useEffect, useId, useState } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages?: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextPageSize: number) => void;
  pageSizeOptions?: readonly number[];
  loading?: boolean;
  itemLabel?: string;
  className?: string;
  /**
   * Cursor-based lists know neither the total nor the page count. Pass this to render the same
   * footer with Previous/Next only; `total` is then the number of items currently shown.
   */
  cursor?: {
    hasPrevious: boolean;
    hasNext: boolean;
    onPrevious: () => void;
    onNext: () => void;
  };
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pageSize,
  total,
  totalPages: totalPagesProp,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  loading = false,
  itemLabel = 'records',
  className = '',
  cursor,
}) => {
  const safeTotal = Math.max(0, Number.isFinite(total) ? Math.floor(total) : 0);
  const safePageSize = Math.max(1, Number.isFinite(pageSize) ? Math.floor(pageSize) : 10);
  const computedTotalPages =
    totalPagesProp && totalPagesProp >= 1
      ? Math.floor(totalPagesProp)
      : safeTotal > 0
        ? Math.max(1, Math.ceil(safeTotal / safePageSize))
        : 1;

  const safePage = safeTotal === 0 ? 1 : Math.min(Math.max(1, Math.floor(page || 1)), computedTotalPages);

  const [draftPage, setDraftPage] = useState<string>(String(safePage));
  const [inputError, setInputError] = useState<string | null>(null);

  const pageSizeSelectId = useId();
  const pageInputId = useId();

  useEffect(() => {
    setDraftPage(String(safePage));
    setInputError(null);
  }, [safePage, computedTotalPages, safeTotal]);

  const startRecord = safeTotal === 0 ? 0 : (safePage - 1) * safePageSize + 1;
  const endRecord = safeTotal === 0 ? 0 : Math.min(safeTotal, safePage * safePageSize);

  const hasPrevious = safeTotal > 0 && safePage > 1;
  const hasNext = safeTotal > 0 && safePage < computedTotalPages;

  const commitDraftPage = () => {
    if (loading || safeTotal === 0) return;
    const trimmed = draftPage.trim();
    if (!trimmed) {
      setInputError(`Enter a page between 1 and ${computedTotalPages}.`);
      return;
    }
    if (!/^\d+$/.test(trimmed)) {
      setInputError('Page must be a positive whole number.');
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (parsed < 1 || parsed > computedTotalPages) {
      setInputError(`Page must be between 1 and ${computedTotalPages}.`);
      return;
    }
    setInputError(null);
    if (parsed !== safePage) {
      onPageChange(parsed);
    }
  };

  const handlePageKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraftPage();
    }
  };

  const handlePageBlur = () => {
    setDraftPage(String(safePage));
    setInputError(null);
  };

  const sizeOptions = Array.from(new Set([...pageSizeOptions, safePageSize])).sort((a, b) => a - b);

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border-t border-slate-200 text-xs text-slate-600 ${className}`.trim()}
    >
      {/* Left: Rows per page + Showing X–Y of Z records */}
      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <label htmlFor={pageSizeSelectId} className="font-medium text-slate-600 whitespace-nowrap">
              Rows per page:
            </label>
            <NativeSelect
              id={pageSizeSelectId}
              value={safePageSize}
              disabled={loading}
              onChange={(e) => {
                const next = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(next) && next >= 1) {
                  onPageSizeChange(next);
                }
              }}
              variant="compact"
              wrapperClassName="w-[72px]"
              className="font-medium"
            >
              {sizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}

        <span className="text-slate-600 whitespace-nowrap" data-testid="pagination-summary">
          {cursor ? (
            <>
              Showing <strong className="font-semibold text-slate-800">{safeTotal.toLocaleString()}</strong> {itemLabel}
            </>
          ) : safeTotal === 0 ? (
            <>Showing 0 of 0 {itemLabel}</>
          ) : (
            <>
              Showing <strong className="font-semibold text-slate-800">{startRecord}–{endRecord}</strong> of{' '}
              <strong className="font-semibold text-slate-800">{safeTotal.toLocaleString()}</strong> {itemLabel}
            </>
          )}
        </span>
      </div>

      {cursor ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cursor.onPrevious}
            disabled={loading || !cursor.hasPrevious}
            title="Previous page"
            aria-label="Previous page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={cursor.onNext}
            disabled={loading || !cursor.hasNext}
            title="Next page"
            aria-label="Next page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
      <>
      {/* Right: [First] [Previous] Page [input] of N [Next] [Last] */}
      <div className="flex flex-col items-end gap-1 max-w-full">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={loading || !hasPrevious}
            title="First page"
            aria-label="First page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronFirst className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onPageChange(safePage - 1)}
            disabled={loading || !hasPrevious}
            title="Previous page"
            aria-label="Previous page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-1.5 px-1">
            <label htmlFor={pageInputId} className="text-slate-600 whitespace-nowrap">
              Page
            </label>
            <input
              id={pageInputId}
              type="text"
              inputMode="numeric"
              aria-label="Current page number"
              aria-invalid={Boolean(inputError)}
              value={draftPage}
              disabled={loading || safeTotal === 0}
              onChange={(e) => {
                setDraftPage(e.target.value);
                if (inputError) setInputError(null);
              }}
              onKeyDown={handlePageKeyDown}
              onBlur={handlePageBlur}
              className={`w-[52px] h-8 px-1.5 text-center rounded-lg border bg-white text-slate-800 font-semibold text-xs focus:outline-none focus:ring-2 disabled:opacity-50 ${
                inputError
                  ? 'border-rose-400 focus:ring-rose-500/30'
                  : 'border-slate-300 focus:ring-blue-500/30'
              }`}
            />
            <span className="text-slate-600 whitespace-nowrap">
              of <strong className="font-semibold text-slate-800">{safeTotal === 0 ? 0 : computedTotalPages}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onPageChange(safePage + 1)}
            disabled={loading || !hasNext}
            title="Next page"
            aria-label="Next page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onPageChange(computedTotalPages)}
            disabled={loading || !hasNext}
            title="Last page"
            aria-label="Last page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLast className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {inputError && (
          <p role="alert" className="text-[11px] font-medium text-rose-600">
            {inputError}
          </p>
        )}
      </div>
      </>
      )}
    </nav>
  );
};

export default Pagination;
