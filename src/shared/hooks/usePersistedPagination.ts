import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export interface UsePersistedPaginationOptions {
  /** Unique key per list instance (e.g. `screens_${projectId}`). */
  storageKey: string;
  defaultPageSize?: number;
  validPageSizes?: readonly number[];
  pageParam?: string;
  pageSizeParam?: string;
  totalItems?: number;
  /** Only clamp page > totalPages once async list loading finishes. */
  hasLoaded?: boolean;
}

interface StoredPagination {
  page: number;
  pageSize: number;
}

function parsePositiveInt(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
}

function readStoredPagination(storageKey: string): Partial<StoredPagination> {
  if (typeof window === 'undefined' || !storageKey) return {};
  try {
    const raw = window.sessionStorage.getItem(`alsm_pagination_${storageKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<StoredPagination>;
    return {
      page: typeof parsed.page === 'number' && parsed.page >= 1 ? Math.floor(parsed.page) : undefined,
      pageSize:
        typeof parsed.pageSize === 'number' && parsed.pageSize >= 1
          ? Math.floor(parsed.pageSize)
          : undefined,
    };
  } catch {
    return {};
  }
}

function writeStoredPagination(storageKey: string, state: StoredPagination): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    window.sessionStorage.setItem(`alsm_pagination_${storageKey}`, JSON.stringify(state));
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

function resolveInitialState(
  searchParams: URLSearchParams,
  options: Pick<
    UsePersistedPaginationOptions,
    'storageKey' | 'defaultPageSize' | 'validPageSizes' | 'pageParam' | 'pageSizeParam'
  >,
): StoredPagination {
  const defaultSize = options.defaultPageSize ?? 20;
  const pageParam = options.pageParam ?? 'page';
  const pageSizeParam = options.pageSizeParam ?? 'pageSize';
  const stored = readStoredPagination(options.storageKey);

  const urlSize = parsePositiveInt(searchParams.get(pageSizeParam));
  const candidateSize = urlSize ?? stored.pageSize ?? defaultSize;
  const pageSize =
    options.validPageSizes && !options.validPageSizes.includes(candidateSize)
      ? defaultSize
      : candidateSize;

  const urlPage = parsePositiveInt(searchParams.get(pageParam));
  const page = urlPage ?? stored.page ?? 1;

  return { page, pageSize };
}

/**
 * Persists pagination (`page`, `pageSize`) in both URL search params (for browser Back/Reload)
 * and `sessionStorage` (so Breadcrumb / workflow links without `?page=` also return to the same page).
 */
export function usePersistedPagination(options: UsePersistedPaginationOptions) {
  const {
    storageKey,
    defaultPageSize = 20,
    validPageSizes,
    pageParam = 'page',
    pageSizeParam = 'pageSize',
    totalItems,
    hasLoaded = false,
  } = options;

  const [searchParams, setSearchParams] = useSearchParams();
  const [state, setState] = useState<StoredPagination>(() =>
    resolveInitialState(searchParams, {
      storageKey,
      defaultPageSize,
      validPageSizes,
      pageParam,
      pageSizeParam,
    }),
  );

  const stateRef = useRef(state);
  stateRef.current = state;
  const prevStorageKeyRef = useRef(storageKey);

  const syncUrlParams = useCallback(
    (nextPage: number, nextPageSize: number) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextPage > 1) {
            next.set(pageParam, String(nextPage));
          } else {
            next.delete(pageParam);
          }
          if (nextPageSize !== defaultPageSize) {
            next.set(pageSizeParam, String(nextPageSize));
          } else {
            next.delete(pageSizeParam);
          }
          return next;
        },
        { replace: true },
      );
    },
    [defaultPageSize, pageParam, pageSizeParam, setSearchParams],
  );

  // Re-resolve when navigating to a different project/list without full unmount, or if URL restored ?page=
  useEffect(() => {
    if (prevStorageKeyRef.current !== storageKey) {
      prevStorageKeyRef.current = storageKey;
      const resolved = resolveInitialState(searchParams, {
        storageKey,
        defaultPageSize,
        validPageSizes,
        pageParam,
        pageSizeParam,
      });
      setState(resolved);
    }
  }, [storageKey, searchParams, defaultPageSize, validPageSizes, pageParam, pageSizeParam]);

  // If page was restored from sessionStorage when URL omitted ?page=, reflect it in URL on mount.
  useEffect(() => {
    const urlPage = parsePositiveInt(searchParams.get(pageParam));
    const urlSize = parsePositiveInt(searchParams.get(pageSizeParam));
    if ((state.page > 1 && !urlPage) || (state.pageSize !== defaultPageSize && !urlSize)) {
      syncUrlParams(state.page, state.pageSize);
    }
    // Only sync missing URL params after initial mount or storageKey switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const totalPages =
    totalItems !== undefined ? Math.max(1, Math.ceil(totalItems / state.pageSize)) : undefined;

  // Clamp out-of-range page only after data finishes loading.
  useEffect(() => {
    if (!hasLoaded || totalPages === undefined) return;
    if (state.page > totalPages) {
      const clamped = totalPages;
      setState((prev) => ({ ...prev, page: clamped }));
      writeStoredPagination(storageKey, { page: clamped, pageSize: state.pageSize });
      syncUrlParams(clamped, state.pageSize);
    }
  }, [hasLoaded, totalPages, state.page, state.pageSize, storageKey, syncUrlParams]);

  const setCurrentPage = useCallback(
    (updater: number | ((prev: number) => number)) => {
      const prev = stateRef.current;
      const rawNext = typeof updater === 'function' ? updater(prev.page) : updater;
      const nextPage = Math.max(1, Math.floor(rawNext));
      const next = { page: nextPage, pageSize: prev.pageSize };
      stateRef.current = next;
      setState(next);
      writeStoredPagination(storageKey, next);
      syncUrlParams(next.page, next.pageSize);
    },
    [storageKey, syncUrlParams],
  );

  const changePageSize = useCallback(
    (nextSize: number) => {
      const safeSize =
        validPageSizes && !validPageSizes.includes(nextSize)
          ? defaultPageSize
          : Math.max(1, Math.floor(nextSize));
      const next = { page: 1, pageSize: safeSize };
      stateRef.current = next;
      setState(next);
      writeStoredPagination(storageKey, next);
      syncUrlParams(1, safeSize);
    },
    [defaultPageSize, storageKey, syncUrlParams, validPageSizes],
  );

  const resetPage = useCallback(
    (skipUrlSync = false) => {
      const prev = stateRef.current;
      if (prev.page === 1) return;
      const next = { page: 1, pageSize: prev.pageSize };
      stateRef.current = next;
      setState(next);
      writeStoredPagination(storageKey, next);
      if (!skipUrlSync) {
        syncUrlParams(1, prev.pageSize);
      }
    },
    [storageKey, syncUrlParams],
  );

  return {
    currentPage: state.page,
    pageSize: state.pageSize,
    setCurrentPage,
    changePageSize,
    resetPage,
  };
}
