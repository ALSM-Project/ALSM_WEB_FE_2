import React, { useEffect, useRef, useState } from 'react';

export interface AdaptiveKpiGridProps {
  children: React.ReactNode;
  /** Maximum columns on wide containers. Default: 4. */
  maxColumns?: 2 | 3 | 4;
  /** Minimum usable width (px) per KPI card. Default: 230. */
  minCardWidth?: number;
  className?: string;
}

/**
 * Container-aware KPI Grid.
 * Measures actual available container width via ResizeObserver and chooses:
 * - maxColumns (e.g. 4) when containerWidth >= maxColumns * minCardWidth
 * - 2 columns on medium/laptop containers (e.g. 1024px with expanded sidebar)
 * - 1 column on narrow mobile containers
 */
export const AdaptiveKpiGrid: React.FC<AdaptiveKpiGridProps> = ({
  children,
  maxColumns = 4,
  minCardWidth = 230,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cols, setCols] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      if (window.innerWidth >= 1280) return maxColumns;
      if (window.innerWidth >= 640) return Math.min(2, maxColumns);
      return 1;
    }
    return maxColumns;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const computeCols = (width: number) => {
      if (width <= 0) return;
      let next = 1;
      if (width >= maxColumns * minCardWidth + (maxColumns - 1) * 16) {
        next = maxColumns;
      } else if (maxColumns === 3 && width >= 2 * minCardWidth + 16) {
        next = 2;
      } else if (width >= 2 * 210 + 16) {
        next = Math.min(2, maxColumns);
      }
      setCols((prev) => (prev !== next ? next : prev));
    };

    computeCols(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      const handleResize = () => computeCols(el.getBoundingClientRect().width);
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) computeCols(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [maxColumns, minCardWidth]);

  return (
    <div
      ref={containerRef}
      className={`grid gap-4 w-full min-w-0 ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {children}
    </div>
  );
};

export default AdaptiveKpiGrid;
