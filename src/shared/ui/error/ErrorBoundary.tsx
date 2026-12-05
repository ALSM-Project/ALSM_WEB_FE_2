import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { LayoutDashboard, RefreshCw } from 'lucide-react';
import { ErrorPage } from './ErrorPage';

export interface ErrorBoundaryFallbackProps {
  onReset?: () => void;
  onGoDashboard?: () => void;
  fullPage?: boolean;
  referenceId?: string;
}

/**
 * Enterprise fallback UI for React rendering failures.
 * Intentionally avoids exposing stack traces, raw exceptions, or internal file paths,
 * and avoids falsely labeling client-side render errors as HTTP 500 responses.
 */
export const ErrorBoundaryFallback: React.FC<ErrorBoundaryFallbackProps> = ({
  onReset,
  onGoDashboard,
  fullPage = false,
  referenceId,
}) => {
  const handleGoDashboard = () => {
    if (onGoDashboard) {
      onGoDashboard();
      return;
    }
    window.location.assign('/dashboard');
  };

  return (
    <ErrorPage
      type="render-error"
      category="APPLICATION ERROR · VIEW INTERRUPTED"
      title="Something Went Wrong"
      description="An unexpected error occurred while displaying this view. Your session and data remain secure."
      illustration="server-error"
      fullPage={fullPage}
      referenceId={referenceId}
      primaryAction={
        onReset
          ? {
              label: 'Try Again',
              onClick: onReset,
              icon: <RefreshCw className="w-4 h-4" />,
            }
          : {
              label: 'Back to Dashboard',
              onClick: handleGoDashboard,
              icon: <LayoutDashboard className="w-4 h-4" />,
            }
      }
      secondaryAction={
        onReset
          ? {
              label: 'Back to Dashboard',
              onClick: handleGoDashboard,
              icon: <LayoutDashboard className="w-4 h-4" />,
            }
          : undefined
      }
    />
  );
};

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  fullPage?: boolean;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
    this.props.onError?.(error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <ErrorBoundaryFallback
          onReset={this.handleReset}
          fullPage={this.props.fullPage}
        />
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
