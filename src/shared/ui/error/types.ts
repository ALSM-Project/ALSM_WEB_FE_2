import type { ReactNode } from 'react';

export type ErrorType =
  | 'access-denied'
  | 'not-found'
  | 'server-error'
  | 'service-unavailable'
  | 'session-expired'
  | 'network-error'
  | 'render-error'
  | 'generic';

export type ErrorIllustrationVariant =
  | 'access-denied'
  | 'not-found'
  | 'server-error'
  | 'service-unavailable'
  | 'session-expired'
  | 'network-error'
  | 'generic';

export interface ErrorActionConfig {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
  isLoading?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export interface ErrorAssistanceConfig {
  title: string;
  description: string;
  action?: ErrorActionConfig;
}

export interface ErrorPageProps {
  type?: ErrorType;
  statusCode?: number;
  category?: string;
  title: string;
  description: string;
  illustration?: ErrorIllustrationVariant | ReactNode;
  primaryAction?: ErrorActionConfig;
  secondaryAction?: ErrorActionConfig;
  assistance?: ErrorAssistanceConfig;
  referenceId?: string;
  /** Use true for full-viewport states outside AppLayout (no sidebar). Default false centers inside workspace main area. */
  fullPage?: boolean;
  className?: string;
  children?: ReactNode;
}
