import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  ErrorBoundary,
  ErrorBoundaryFallback,
  ErrorIllustration,
  ErrorState,
  NetworkErrorState,
} from './index';
import {
  AccessDeniedPage,
  NotFoundPage,
  ServerErrorPage,
  ServiceUnavailablePage,
  SessionExpiredPage,
} from '@/shared/pages';

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'staff@alsm.test', isPlatformAdmin: false, roles: [] },
    hasPermission: () => false,
    isLoading: false,
  }),
}));

const ThrowingChild: React.FC<{ shouldThrow: boolean }> = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error('SECRET_DB_CONNECTION_STRING_LEAK');
  }
  return <div>Recovered Content</div>;
};

describe('ALSM Enterprise Error State Design System (FE2)', () => {
  it('renders 403 AccessDeniedPage with enterprise copy, SVG illustration, and safe actions', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/admin/roles']}>
        <Routes>
          <Route path="/admin/roles" element={<AccessDeniedPage />} />
          <Route path="/dashboard" element={<h1>Staff Dashboard</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('ERROR 403 · RESTRICTED ACCESS')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Access Restricted' })).toBeInTheDocument();
    expect(
      screen.getByText(/You don't have the required permissions to access this page/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Need additional access?')).toBeInTheDocument();
    expect(container.textContent).not.toContain('🔒');

    // Decorative SVG is hidden from accessibility tree
    const svgs = container.querySelectorAll('svg[aria-hidden="true"]');
    expect(svgs.length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Back to Dashboard/i }));
    expect(screen.getByRole('heading', { name: 'Staff Dashboard' })).toBeInTheDocument();
  });

  it('renders 404 NotFoundPage with Back to Dashboard for authenticated users', () => {
    render(
      <MemoryRouter initialEntries={['/missing-route']}>
        <Routes>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('ERROR 404 · PAGE NOT FOUND')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to Dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Go Back/i })).toBeInTheDocument();
  });

  it('renders 500 ServerErrorPage with optional referenceId and retry action', () => {
    const onRetry = vi.fn();
    render(
      <MemoryRouter>
        <ServerErrorPage onRetry={onRetry} referenceId="REQ-98765" />
      </MemoryRouter>,
    );

    expect(screen.getByText('ERROR 500 · SYSTEM ERROR')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Something Went Wrong' })).toBeInTheDocument();
    expect(screen.getByText('REQ-98765')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders 503 ServiceUnavailablePage with optional estimatedRestoration', () => {
    render(
      <MemoryRouter>
        <ServiceUnavailablePage estimatedRestoration="15 minutes" />
      </MemoryRouter>,
    );

    expect(screen.getByText('ERROR 503 · SERVICE UNAVAILABLE')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Service Temporarily Unavailable' }),
    ).toBeInTheDocument();
    expect(screen.getByText('15 minutes')).toBeInTheDocument();
  });

  it('renders SessionExpiredPage with Sign In Again action', () => {
    const onSignIn = vi.fn();
    render(<SessionExpiredPage onSignIn={onSignIn} />);

    expect(screen.getByRole('heading', { name: 'Your Session Has Expired' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign In Again/i }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('ErrorBoundary catches render errors without leaking sensitive details and recovers on reset', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('APPLICATION ERROR · VIEW INTERRUPTED')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Something Went Wrong' })).toBeInTheDocument();
    expect(screen.queryByText(/SECRET_DB_CONNECTION_STRING_LEAK/)).not.toBeInTheDocument();

    rerender(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(screen.getByText('Recovered Content')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('NetworkErrorState distinguishes reasons and shows loading state when retrying', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <NetworkErrorState reason="connection" onRetry={onRetry} isRetrying={false} />,
    );

    expect(screen.getByText('Connection Lost')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<NetworkErrorState reason="timeout" onRetry={onRetry} isRetrying={true} />);
    expect(screen.getByText('Request Timed Out')).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('ErrorState renders accessible alert and invokes onRetry', () => {
    const onRetry = vi.fn();
    render(
      <ErrorState
        title="Unable to load contracts"
        message="Please retry loading the contracts list."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Unable to load contracts')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders all ErrorIllustration variants as decorative SVGs', () => {
    const variants = [
      'access-denied',
      'not-found',
      'server-error',
      'service-unavailable',
      'session-expired',
      'network-error',
      'generic',
    ] as const;

    for (const variant of variants) {
      const { container, unmount } = render(<ErrorIllustration variant={variant} />);
      expect(container.querySelector('svg')).toBeInTheDocument();
      expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
      unmount();
    }
  });

  it('ErrorBoundaryFallback renders safely without router context', () => {
    render(<ErrorBoundaryFallback />);
    expect(screen.getByRole('heading', { name: 'Something Went Wrong' })).toBeInTheDocument();
  });
});
