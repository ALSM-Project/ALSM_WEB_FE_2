import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, Loader2, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  id?: string;
  title?: string;
  description?: string;
  duration?: number;
  action?: ToastAction;
  allowDuplicate?: boolean;
}

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration: number;
  action?: ToastAction;
  createdAt: number;
}

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3500,
  error: 7000,
  warning: 5500,
  info: 4000,
  loading: 0,
};

const MAX_VISIBLE_TOASTS = 3;
const DEDUPE_WINDOW_MS = 1500;

type ToastListener = (toasts: ToastItem[]) => void;
let toastsState: ToastItem[] = [];
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const recentFingerprints = new Map<string, { id: string; timestamp: number }>();
const listeners = new Set<ToastListener>();

const notifyListeners = () => {
  const snapshot = [...toastsState];
  listeners.forEach((listener) => listener(snapshot));
};

const clearToastTimer = (id: string) => {
  const existing = timers.get(id);
  if (existing) {
    clearTimeout(existing);
    timers.delete(id);
  }
};

const scheduleDismiss = (id: string, duration: number) => {
  clearToastTimer(id);
  if (duration > 0) {
    const timer = setTimeout(() => {
      notify.dismiss(id);
    }, duration);
    timers.set(id, timer);
  }
};

const enforceMaxVisible = (items: ToastItem[]): ToastItem[] => {
  if (items.length <= MAX_VISIBLE_TOASTS) return items;
  const copy = [...items];
  while (copy.length > MAX_VISIBLE_TOASTS) {
    const evictIdx = copy.findIndex((t) => t.type !== 'loading');
    const idx = evictIdx >= 0 ? evictIdx : 0;
    const [removed] = copy.splice(idx, 1);
    if (removed) clearToastTimer(removed.id);
  }
  return copy;
};

export interface NotifyPromiseMessages<T> {
  loading: string;
  success: string | ((data: T) => string);
  error: string | ((err: unknown) => string);
}

export const notify = {
  show: (type: ToastType, message: string, options?: ToastOptions): string => {
    const title = options?.title;
    const text = options?.description && !message ? options.description : message;
    const fingerprint = `${type}::${title ?? ''}::${text}`;
    const now = Date.now();

    if (!options?.allowDuplicate && !options?.id && type !== 'loading') {
      const recent = recentFingerprints.get(fingerprint);
      if (recent && now - recent.timestamp < DEDUPE_WINDOW_MS) {
        const existing = toastsState.find((t) => t.id === recent.id);
        if (existing) {
          scheduleDismiss(existing.id, existing.duration);
          return existing.id;
        }
      }
    }

    const id = options?.id || `toast-${now}-${Math.random().toString(36).slice(2, 7)}`;
    const duration = options?.duration ?? DEFAULT_DURATIONS[type];

    const newItem: ToastItem = {
      id,
      type,
      title,
      message: text,
      duration,
      action: options?.action,
      createdAt: now,
    };

    recentFingerprints.set(fingerprint, { id, timestamp: now });
    toastsState = enforceMaxVisible(toastsState.filter((t) => t.id !== id).concat(newItem));
    notifyListeners();
    scheduleDismiss(id, duration);

    return id;
  },

  success: (message: string, options?: ToastOptions) => notify.show('success', message, options),
  error: (message: string, options?: ToastOptions) => notify.show('error', message, options),
  warning: (message: string, options?: ToastOptions) => notify.show('warning', message, options),
  info: (message: string, options?: ToastOptions) => notify.show('info', message, options),
  loading: (message: string, options?: ToastOptions) =>
    notify.show('loading', message, { ...options, duration: 0 }),

  update: (id: string, type: ToastType, message: string, options?: Omit<ToastOptions, 'id'>): string => {
    const existing = toastsState.find((t) => t.id === id);
    if (!existing) {
      return notify.show(type, message, { ...options, id });
    }
    const duration = options?.duration ?? DEFAULT_DURATIONS[type];
    const updated: ToastItem = {
      ...existing,
      type,
      title: options?.title ?? existing.title,
      message,
      duration,
      action: options?.action,
    };
    toastsState = toastsState.map((t) => (t.id === id ? updated : t));
    notifyListeners();
    scheduleDismiss(id, duration);
    return id;
  },

  promise: async <T,>(
    promise: Promise<T>,
    messages: NotifyPromiseMessages<T>,
    options?: Omit<ToastOptions, 'duration'>,
  ): Promise<T> => {
    const id = notify.loading(messages.loading, options);
    try {
      const result = await promise;
      const successMsg = typeof messages.success === 'function' ? messages.success(result) : messages.success;
      notify.update(id, 'success', successMsg, options);
      return result;
    } catch (err) {
      const errorMsg = typeof messages.error === 'function' ? messages.error(err) : messages.error;
      notify.update(id, 'error', errorMsg, options);
      throw err;
    }
  },

  dismiss: (id?: string) => {
    if (id) {
      clearToastTimer(id);
      toastsState = toastsState.filter((t) => t.id !== id);
    } else {
      toastsState.forEach((t) => clearToastTimer(t.id));
      toastsState = [];
    }
    notifyListeners();
  },
};

export const toast = notify;

export const GlobalToaster: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const handleChange = (items: ToastItem[]) => {
      setToasts(items);
    };
    listeners.add(handleChange);
    setToasts([...toastsState]);

    return () => {
      listeners.delete(handleChange);
    };
  }, []);

  if (!mounted || typeof document === 'undefined' || toasts.length === 0) return null;

  return createPortal(
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-5 sm:right-5 z-[99999999] flex flex-col gap-2.5 sm:max-w-md w-auto sm:w-full pointer-events-none"
    >
      {toasts.map((item) => {
        const isSuccess = item.type === 'success';
        const isError = item.type === 'error';
        const isWarning = item.type === 'warning';
        const isLoading = item.type === 'loading';

        const borderClass = isSuccess
          ? 'border-emerald-200 bg-white'
          : isError
            ? 'border-rose-200 bg-white'
            : isWarning
              ? 'border-amber-200 bg-white'
              : 'border-slate-200 bg-white';

        const iconColor = isSuccess
          ? 'bg-emerald-50 text-emerald-700'
          : isError
            ? 'bg-rose-50 text-rose-700'
            : isWarning
              ? 'bg-amber-50 text-amber-800'
              : 'bg-blue-50 text-[#244A70]';

        return (
          <div
            key={item.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-lg transition-opacity duration-200 motion-reduce:transition-none ${borderClass}`}
          >
            <div className={`p-1.5 rounded-lg shrink-0 ${iconColor}`}>
              {isSuccess && <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
              {isError && <AlertCircle className="w-4 h-4" aria-hidden="true" />}
              {isWarning && <AlertTriangle className="w-4 h-4" aria-hidden="true" />}
              {isLoading && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {!isSuccess && !isError && !isWarning && !isLoading && <Info className="w-4 h-4" aria-hidden="true" />}
            </div>

            <div className="flex-1 min-w-0">
              {item.title && (
                <h4 className="text-sm font-semibold text-slate-900 leading-snug mb-0.5">
                  {item.title}
                </h4>
              )}
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {item.message}
              </p>
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.onClick();
                    notify.dismiss(item.id);
                  }}
                  className="mt-2 inline-flex items-center text-xs font-semibold text-[#244A70] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#244A70] rounded"
                >
                  {item.action.label}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => notify.dismiss(item.id)}
              className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 -mr-1 -mt-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#244A70]"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
};

export const Toaster = GlobalToaster;
