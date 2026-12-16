import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AdaptiveMasterDetailLayout } from './AdaptiveMasterDetailLayout';

type ResizeCallback = (entries: Array<{ contentRect: { width: number } }>) => void;

describe('AdaptiveMasterDetailLayout', () => {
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

  it('renders Master and Detail side-by-side when container width >= stackBelow', () => {
    render(
      <AdaptiveMasterDetailLayout
        stackBelow={960}
        master={({ isStacked }) => <div>Master ({isStacked ? 'stacked' : 'split'})</div>}
        detail={<div>Inline Detail Panel</div>}
      />,
    );

    triggerWidth(1120);

    expect(screen.getByText('Master (split)')).toBeInTheDocument();
    expect(screen.getByText('Inline Detail Panel')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches to single-column full-width Master without inline empty Detail when container width < stackBelow', () => {
    render(
      <AdaptiveMasterDetailLayout
        stackBelow={960}
        detailTitle="Selected Staff Profile"
        detailOpen={false}
        master={({ isStacked }) => <div>Master ({isStacked ? 'stacked' : 'split'})</div>}
        detail={<div>Detail Panel Content</div>}
      />,
    );

    triggerWidth(744);

    expect(screen.getByText('Master (stacked)')).toBeInTheDocument();
    expect(screen.queryByText('Detail Panel Content')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders Detail inside an accessible Drawer when stacked and detailOpen=true, closing on Escape and Close button', () => {
    const onClose = vi.fn();
    render(
      <AdaptiveMasterDetailLayout
        stackBelow={960}
        detailTitle="Selected Staff Profile"
        detailOpen={true}
        onDetailClose={onClose}
        master={<div>Master Table</div>}
        detail={<div>Drawer Profile Content</div>}
      />,
    );

    triggerWidth(744);

    const dialog = screen.getByRole('dialog', { name: 'Selected Staff Profile' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Drawer Profile Content')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close Selected Staff Profile' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
