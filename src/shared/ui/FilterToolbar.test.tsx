import { useState } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FilterToolbar, ResponsiveOptionFilter } from './FilterToolbar';

type ResizeCallback = (entries: Array<{ contentRect: { width: number } }>) => void;

const STAGE_OPTIONS = [
  { value: 'ALL', label: 'All', dropdownLabel: 'All stages' },
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUALIFIED', label: 'Qualified' },
  { value: 'PROPOSAL', label: 'Proposal' },
  { value: 'NEGOTIATION', label: 'Negotiation' },
  { value: 'WON', label: 'Won' },
  { value: 'LOST', label: 'Lost' },
];

describe('FilterToolbar & ResponsiveOptionFilter', () => {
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

  it('switches between segmented buttons and dropdown while preserving selected stage', () => {
    const Harness = () => {
      const [stage, setStage] = useState('ALL');
      return (
        <FilterToolbar
          compactBelow={1120}
          hasActiveFilters={stage !== 'ALL'}
          onResetFilters={() => setStage('ALL')}
        >
          <ResponsiveOptionFilter
            label="Stage"
            ariaLabel="Stage filter"
            collapseBelow={1120}
            options={STAGE_OPTIONS}
            value={stage}
            onChange={setStage}
          />
        </FilterToolbar>
      );
    };

    render(<Harness />);

    // Desktop wide container: segmented buttons rendered
    triggerWidth(1240);
    const qualifiedBtn = screen.getByRole('button', { name: 'Qualified' });
    fireEvent.click(qualifiedBtn);
    expect(qualifiedBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('combobox', { name: 'Stage filter' })).not.toBeInTheDocument();

    // Laptop narrow container: collapses to dropdown, preserving QUALIFIED
    triggerWidth(760);
    const select = screen.getByRole('combobox', { name: 'Stage filter' }) as HTMLSelectElement;
    expect(select.value).toBe('QUALIFIED');

    // Change to WON in dropdown, then resize back to desktop: WON stays pressed
    fireEvent.change(select, { target: { value: 'WON' } });
    triggerWidth(1240);
    expect(screen.getByRole('button', { name: 'Won' })).toHaveAttribute('aria-pressed', 'true');

    // Reset button appears only when filter is active, and resets to ALL
    const resetBtn = screen.getByRole('button', { name: 'Reset' });
    fireEvent.click(resetBtn);
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();
  });

  it('shows active advanced filter count and toggles advanced filter popover', () => {
    const onReset = vi.fn();
    render(
      <FilterToolbar
        activeAdvancedCount={2}
        hasActiveFilters={true}
        onResetFilters={onReset}
        advancedFilters={<div>Advanced Date Filter</div>}
      >
        <input aria-label="Search" />
      </FilterToolbar>,
    );

    const filtersBtn = screen.getByRole('button', { name: /Filters \(2\)/i });
    expect(screen.queryByText('Advanced Date Filter')).not.toBeInTheDocument();
    fireEvent.click(filtersBtn);
    expect(screen.getByText('Advanced Date Filter')).toBeInTheDocument();
  });
});
