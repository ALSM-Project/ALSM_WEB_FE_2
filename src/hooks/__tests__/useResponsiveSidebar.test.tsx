import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { useResponsiveSidebar } from '../useResponsiveSidebar';

const createWrapper = (initialEntries = ['/dashboard']) => {
  return ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
  );
};

describe('useResponsiveSidebar', () => {
  const originalInnerWidth = window.innerWidth;

  beforeEach(() => {
    document.body.style.overflow = '';
    window.localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    });
    document.body.style.overflow = '';
    window.localStorage.clear();
  });

  it('defaults to expanded on large desktop (>= 1280px)', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1440 });
    const { result } = renderHook(() => useResponsiveSidebar(), { wrapper: createWrapper() });
    expect(result.current.sidebarCollapsed).toBe(false);
    expect(result.current.mobileNavOpen).toBe(false);
  });

  it('auto-collapses on laptop viewport (1024px - 1279px)', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1024 });
    const { result } = renderHook(() => useResponsiveSidebar(), { wrapper: createWrapper() });
    expect(result.current.sidebarCollapsed).toBe(true);
  });

  it('allows manual sidebar toggle', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1024 });
    const { result } = renderHook(() => useResponsiveSidebar(), { wrapper: createWrapper() });
    expect(result.current.sidebarCollapsed).toBe(true);

    act(() => {
      result.current.toggleSidebar();
    });
    expect(result.current.sidebarCollapsed).toBe(false);
  });

  it('locks body scroll and closes on Escape when mobile drawer is open', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });
    const { result } = renderHook(() => useResponsiveSidebar(), { wrapper: createWrapper() });

    act(() => {
      result.current.setMobileNavOpen(true);
    });
    expect(result.current.mobileNavOpen).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(result.current.mobileNavOpen).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });

  it('persists desktop sidebar collapsed preference in localStorage', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1440 });
    const { result, unmount } = renderHook(() => useResponsiveSidebar(), { wrapper: createWrapper() });

    expect(result.current.sidebarCollapsed).toBe(false);
    act(() => {
      result.current.toggleSidebar();
    });
    expect(result.current.sidebarCollapsed).toBe(true);
    expect(window.localStorage.getItem('alsm_sidebar_collapsed')).toBe('true');
    unmount();

    const { result: nextMount } = renderHook(() => useResponsiveSidebar(), { wrapper: createWrapper() });
    expect(nextMount.current.sidebarCollapsed).toBe(true);
  });
});
