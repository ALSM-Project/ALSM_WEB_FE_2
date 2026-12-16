import React from 'react';
import { RefreshCw } from 'lucide-react';
import { ErrorPage } from './ErrorPage';
import { ErrorState } from './ErrorState';

export type NetworkErrorReason = 'offline' | 'connection' | 'timeout' | 'unavailable';

export interface NetworkErrorStateProps {
  reason?: NetworkErrorReason;
  title?: string;
  description?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  layout?: 'full' | 'embedded';
  fullPage?: boolean;
  className?: string;
}

const REASON_COPY: Record<
  NetworkErrorReason,
  { category: string; title: string; description: string }
> = {
  offline: {
    category: 'NETWORK · OFFLINE',
    title: 'Connection Lost',
    description:
      'Your device appears to be offline. Please check your network connection and try again.',
  },
  connection: {
    category: 'NETWORK · CONNECTION ERROR',
    title: 'Connection Lost',
    description:
      'Unable to connect to the service. Please check your connection and try again.',
  },
  timeout: {
    category: 'NETWORK · REQUEST TIMEOUT',
    title: 'Request Timed Out',
    description:
      'The server took too long to respond. Please try again in a moment.',
  },
  unavailable: {
    category: 'NETWORK · SERVICE UNAVAILABLE',
    title: 'Service Temporarily Unavailable',
    description:
      'The service is temporarily unreachable. Please try again shortly.',
  },
};

export const NetworkErrorState: React.FC<NetworkErrorStateProps> = ({
  reason = 'connection',
  title,
  description,
  onRetry,
  isRetrying = false,
  layout = 'embedded',
  fullPage = false,
  className = '',
}) => {
  const defaults = REASON_COPY[reason];
  const resolvedTitle = title ?? defaults.title;
  const resolvedDescription = description ?? defaults.description;

  if (layout === 'full') {
    return (
      <ErrorPage
        type="network-error"
        category={defaults.category}
        title={resolvedTitle}
        description={resolvedDescription}
        illustration="network-error"
        fullPage={fullPage}
        className={className}
        primaryAction={
          onRetry
            ? {
                label: 'Try Again',
                onClick: onRetry,
                isLoading: isRetrying,
                icon: <RefreshCw className="w-4 h-4" />,
              }
            : undefined
        }
      />
    );
  }

  const embeddedVariant =
    reason === 'timeout'
      ? 'timeout'
      : reason === 'unavailable'
        ? 'unavailable'
        : 'network';

  return (
    <ErrorState
      variant={embeddedVariant}
      title={resolvedTitle}
      message={resolvedDescription}
      onRetry={onRetry}
      isRetrying={isRetrying}
      className={className}
    />
  );
};

export default NetworkErrorState;
