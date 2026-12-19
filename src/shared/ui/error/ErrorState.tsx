import React from 'react';
import {
  AlertCircle,
  Clock,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { Button } from '../Button';

export type EmbeddedErrorVariant =
  | 'error'
  | 'forbidden'
  | 'network'
  | 'timeout'
  | 'unavailable';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  variant?: EmbeddedErrorVariant;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  compact?: boolean;
  className?: string;
}

const VARIANT_ICONS: Record<EmbeddedErrorVariant, React.ReactNode> = {
  error: <AlertCircle className="w-5 h-5" aria-hidden="true" />,
  forbidden: <ShieldAlert className="w-5 h-5" aria-hidden="true" />,
  network: <WifiOff className="w-5 h-5" aria-hidden="true" />,
  timeout: <Clock className="w-5 h-5" aria-hidden="true" />,
  unavailable: <ServerCrash className="w-5 h-5" aria-hidden="true" />,
};

const VARIANT_ICON_STYLES: Record<EmbeddedErrorVariant, string> = {
  error: 'bg-rose-50 border-rose-200/80 text-rose-700',
  forbidden: 'bg-slate-100 border-slate-200 text-[#244A70]',
  network: 'bg-slate-100 border-slate-200 text-[#244A70]',
  timeout: 'bg-amber-50 border-amber-200/80 text-amber-700',
  unavailable: 'bg-slate-100 border-slate-200 text-[#244A70]',
};

/**
 * Compact contextual error state for embedded widgets, tables, panels, and forms.
 * Preserves surrounding page layout when a single section fails to load.
 */
export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to load data',
  message = 'An unexpected error occurred while loading this section. Please try again.',
  variant = 'error',
  onRetry,
  retryLabel = 'Try Again',
  isRetrying = false,
  secondaryAction,
  compact = false,
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`bg-white border border-[#E2E8F0] rounded-lg ${
        compact ? 'p-4 sm:p-5' : 'p-6 sm:p-8'
      } text-center flex flex-col items-center justify-center ${className}`}
    >
      <div
        className={`w-10 h-10 rounded-lg border flex items-center justify-center mb-3 ${VARIANT_ICON_STYLES[variant]}`}
      >
        {VARIANT_ICONS[variant]}
      </div>
      <h3 className="text-sm sm:text-[15px] font-semibold text-[#17263A] tracking-tight">
        {title}
      </h3>
      <p className="text-[13px] sm:text-sm text-[#64748B] mt-1 max-w-md leading-relaxed">
        {message}
      </p>
      {(onRetry || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {secondaryAction && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
          {onRetry && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              isLoading={isRetrying}
              className="gap-1.5"
            >
              {!isRetrying && <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{retryLabel}</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default ErrorState;
