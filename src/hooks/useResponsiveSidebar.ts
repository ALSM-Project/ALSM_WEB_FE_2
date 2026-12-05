import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const LAPTOP_MIN = 1024;
const DESKTOP_MIN = 1280;
const SIDEBAR_STORAGE_KEY = 'alsm_sidebar_collapsed';

const readPersistedDesktopCollapsed = (): boolean => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

const getInitialCollapsed = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth >= LAPTOP_MIN && window.innerWidth < DESKTOP_MIN) {
    return true;
  }
  return readPersistedDesktopCollapsed();
};

export function useResponsiveSidebar() {
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(getInitialCollapsed);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const manualOverrideRef = useRef(false);
  const prevPathnameRef = useRef(location.pathname);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const prevBucketRef = useRef<'mobile' | 'laptop' | 'desktop'>(
    typeof window === 'undefined'
      ? 'desktop'
      : window.innerWidth < LAPTOP_MIN
      ? 'mobile'
      : window.innerWidth < DESKTOP_MIN
      ? 'laptop'
      : 'desktop'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleResize = () => {
      const w = window.innerWidth;
      const bucket: 'mobile' | 'laptop' | 'desktop' =
        w < LAPTOP_MIN ? 'mobile' : w < DESKTOP_MIN ? 'laptop' : 'desktop';

      if (bucket !== prevBucketRef.current) {
        prevBucketRef.current = bucket;
        manualOverrideRef.current = false;

        if (bucket === 'laptop') {
          setSidebarCollapsed(true);
          setMobileNavOpen(false);
        } else if (bucket === 'desktop') {
          setSidebarCollapsed(readPersistedDesktopCollapsed());
          setMobileNavOpen(false);
        }
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close mobile drawer on route navigation
  if (prevPathnameRef.current !== location.pathname) {
    prevPathnameRef.current = location.pathname;
    if (mobileNavOpen) {
      setMobileNavOpen(false);
    }
  }

  // Body scroll lock, Escape key handling, and focus restoration for mobile drawer
  useEffect(() => {
    if (!mobileNavOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [mobileNavOpen]);

  const toggleSidebar = useCallback(() => {
    manualOverrideRef.current = true;
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.innerWidth >= DESKTOP_MIN) {
        try {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  }, []);

  const closeMobileNav = useCallback(() => {
    setMobileNavOpen(false);
  }, []);

  return {
    sidebarCollapsed,
    setSidebarCollapsed,
    toggleSidebar,
    mobileNavOpen,
    setMobileNavOpen,
    closeMobileNav,
  };
}
