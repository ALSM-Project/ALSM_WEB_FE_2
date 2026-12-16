import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface AdaptiveMasterDetailContext {
  isStacked: boolean;
  containerWidth: number;
}

export interface AdaptiveMasterDetailLayoutProps {
  /** Master content (table, list, or form). May be a ReactNode or render function receiving layout context. */
  master: React.ReactNode | ((ctx: AdaptiveMasterDetailContext) => React.ReactNode);
  /** Detail panel content (profile, preview, summary). */
  detail: React.ReactNode;
  /** Title shown in the slide-over Drawer header when stacked. */
  detailTitle?: string;
  /** Controls whether the Detail Drawer is open when in stacked mode. */
  detailOpen?: boolean;
  /** Called when the user closes the Detail Drawer in stacked mode. */
  onDetailClose?: () => void;
  /** Container width threshold (px) below which layout switches to single-column + Drawer. Default: 980. */
  stackBelow?: number;
  /** Width of the right-hand detail column in wide split mode. Default: '340px'. */
  detailWidth?: string;
  /** Optional className for the outer container. */
  className?: string;
  /** Optional className for the inline detail wrapper in wide mode. */
  detailClassName?: string;
  /** Optional callback notified whenever stacked mode changes. */
  onLayoutModeChange?: (isStacked: boolean) => void;
}

/**
 * Container-aware Master-Detail layout.
 * Measures its own rendered width via ResizeObserver (adapting to window resize,
 * sidebar expand/collapse, zoom, and nested containers) and switches between:
 * - Wide container (>= stackBelow): 2-column split (minmax(0, 1fr) + detailWidth)
 * - Narrow container (< stackBelow): full-width Master + slide-over Detail Drawer
 */
export const AdaptiveMasterDetailLayout: React.FC<AdaptiveMasterDetailLayoutProps> = ({
  master,
  detail,
  detailTitle = 'Details',
  detailOpen = false,
  onDetailClose,
  stackBelow = 980,
  detailWidth = '340px',
  className = '',
  detailClassName = '',
  onLayoutModeChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1280 ? stackBelow + 100 : stackBelow - 100;
    }
    return stackBelow + 100;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = (width: number) => {
      if (width > 0) {
        setContainerWidth((prev) => (Math.abs(prev - width) >= 1 ? width : prev));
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
      if (entry) {
        updateWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isStacked = containerWidth < stackBelow;

  useEffect(() => {
    onLayoutModeChange?.(isStacked);
  }, [isStacked, onLayoutModeChange]);

  useEffect(() => {
    if (!isStacked || !detailOpen || !onDetailClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDetailClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isStacked, detailOpen, onDetailClose]);

  const masterContent =
    typeof master === 'function' ? master({ isStacked, containerWidth }) : master;

  return (
    <div ref={containerRef} className={`w-full min-w-0 ${className}`}>
      {isStacked ? (
        <div className="w-full min-w-0">{masterContent}</div>
      ) : (
        <div
          className="grid gap-5 items-start w-full min-w-0"
          style={{ gridTemplateColumns: `minmax(0, 1fr) ${detailWidth}` }}
        >
          <div className="min-w-0">{masterContent}</div>
          <div className={`min-w-0 ${detailClassName}`}>{detail}</div>
        </div>
      )}

      {isStacked && detailOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={detailTitle}
        >
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] transition-opacity"
            onClick={onDetailClose}
          />
          <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="text-sm font-bold text-[#17263A]">{detailTitle}</h3>
              {onDetailClose && (
                <button
                  type="button"
                  onClick={onDetailClose}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors cursor-pointer"
                  aria-label={`Close ${detailTitle}`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-4">{detail}</div>
          </div>
        </div>
      )}
    </div>
  );
};
