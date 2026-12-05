import React from 'react';
import { AlertCircle, AlertTriangle, Info, RefreshCw, X } from 'lucide-react';

export interface InlineFieldErrorProps {
  id?: string;
  message?: string | null;
  className?: string;
}

export const InlineFieldError: React.FC<InlineFieldErrorProps> = ({ id, message, className = '' }) => {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={`mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-700 ${className}`}
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
};

export interface BannerProps {
  title?: string;
  message: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export const ErrorBanner: React.FC<BannerProps> = ({
  title,
  message,
  onRetry,
  retryLabel = 'Try again',
  onDismiss,
  className = '',
}) => (
  <div
    role="alert"
    className={`flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 ${className}`}
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <AlertCircle className="w-4 h-4 shrink-0 text-rose-700 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold text-rose-950">{title}</p>}
        <div className="text-xs sm:text-sm text-rose-800 leading-relaxed">{message}</div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 hover:text-rose-950 underline cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{retryLabel}</span>
          </button>
        )}
      </div>
    </div>
    {onDismiss && (
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="p-1 rounded-md text-rose-600 hover:text-rose-900 hover:bg-rose-100 transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    )}
  </div>
);

export const WarningBanner: React.FC<BannerProps> = ({
  title,
  message,
  onDismiss,
  className = '',
}) => (
  <div
    role="status"
    className={`flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 ${className}`}
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-800 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold text-amber-950">{title}</p>}
        <div className="text-xs sm:text-sm text-amber-900 leading-relaxed">{message}</div>
      </div>
    </div>
    {onDismiss && (
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss warning"
        className="p-1 rounded-md text-amber-700 hover:text-amber-950 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    )}
  </div>
);

export const InfoBanner: React.FC<BannerProps> = ({
  title,
  message,
  onDismiss,
  className = '',
}) => (
  <div
    role="status"
    className={`flex items-start justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-slate-900 ${className}`}
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <Info className="w-4 h-4 shrink-0 text-[#244A70] mt-0.5" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold text-[#17263A]">{title}</p>}
        <div className="text-xs sm:text-sm text-slate-700 leading-relaxed">{message}</div>
      </div>
    </div>
    {onDismiss && (
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-blue-100 transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    )}
  </div>
);
