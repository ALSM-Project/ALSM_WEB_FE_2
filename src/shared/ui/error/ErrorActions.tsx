import React from 'react';
import { Button } from '../Button';
import type { ErrorActionConfig } from './types';

export interface ErrorActionsProps {
  primaryAction?: ErrorActionConfig;
  secondaryAction?: ErrorActionConfig;
  className?: string;
}

/**
 * Standardized responsive action button group for ALSM error interfaces.
 * Stacks full-width on narrow mobile screens and aligns horizontally on sm+.
 */
export const ErrorActions: React.FC<ErrorActionsProps> = ({
  primaryAction,
  secondaryAction,
  className = '',
}) => {
  if (!primaryAction && !secondaryAction) return null;

  return (
    <div
      className={`flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto ${className}`}
    >
      {secondaryAction && (
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={secondaryAction.onClick}
          isLoading={secondaryAction.isLoading}
          disabled={secondaryAction.disabled}
          aria-label={secondaryAction.ariaLabel}
          className="min-h-[40px] px-4 w-full sm:w-auto justify-center"
        >
          {secondaryAction.icon && <span className="shrink-0 flex items-center" aria-hidden="true">{secondaryAction.icon}</span>}
          <span>{secondaryAction.label}</span>
        </Button>
      )}
      {primaryAction && (
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={primaryAction.onClick}
          isLoading={primaryAction.isLoading}
          disabled={primaryAction.disabled}
          aria-label={primaryAction.ariaLabel}
          className="min-h-[40px] px-5 w-full sm:w-auto justify-center"
        >
          {primaryAction.icon && <span className="shrink-0 flex items-center" aria-hidden="true">{primaryAction.icon}</span>}
          <span>{primaryAction.label}</span>
        </Button>
      )}
    </div>
  );
};

/**
 * Checks whether browser history has an internal previous entry to safely navigate back to.
 */
export function canSafelyGoBack(): boolean {
  if (typeof window === 'undefined') return false;
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  if (typeof idx === 'number') {
    return idx > 0;
  }
  return window.history.length > 1;
}

export default ErrorActions;
