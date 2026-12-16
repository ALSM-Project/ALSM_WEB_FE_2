import { render, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AdaptiveKpiGrid } from './AdaptiveKpiGrid';

type ResizeCallback = (entries: Array<{ contentRect: { width: number } }>) => void;

describe('AdaptiveKpiGrid', () => {
  let resizeCallbacks: ResizeCallback[] = [];
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    resizeCallbacks = [];
    globalThis.ResizeObserver = class MockResizeObserver {
      constructor(cb: ResizeCallback) {
        resizeCallbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
  });

  const triggerWidth = (width: number) => {
    act(() => {
      for (const cb of resizeCallbacks) {
        cb([{ contentRect: { width } }]);
      }
    });
  };

  it('switches grid columns based on container width (4 on wide, 2 on laptop, 1 on mobile)', () => {
    const { container } = render(
      <AdaptiveKpiGrid maxColumns={4} minCardWidth={210}>
        <div>Card 1</div>
        <div>Card 2</div>
        <div>Card 3</div>
        <div>Card 4</div>
      </AdaptiveKpiGrid>,
    );

    const grid = container.firstElementChild as HTMLElement;

    triggerWidth(1120);
    expect(grid.style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');

    triggerWidth(744);
    expect(grid.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');

    triggerWidth(360);
    expect(grid.style.gridTemplateColumns).toBe('repeat(1, minmax(0, 1fr))');
  });
});
