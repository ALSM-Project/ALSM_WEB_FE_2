import React from 'react';
import { LogIn } from 'lucide-react';
import { ErrorPage } from '@/shared/ui/error';
import { staffLoginUrl } from '@/app/handoffUrl';

export interface SessionExpiredPageProps {
  onSignIn?: () => void;
  fullPage?: boolean;
}

export const SessionExpiredPage: React.FC<SessionExpiredPageProps> = ({
  onSignIn,
  fullPage = true,
}) => {
  const handleSignIn = () => {
    if (onSignIn) {
      onSignIn();
      return;
    }
    const userPortalUrl =
      import.meta.env.VITE_USER_PORTAL_URL || 'http://localhost:5173';
    const nextPath =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}${window.location.hash}`
        : '/dashboard';
    window.location.replace(
      staffLoginUrl(userPortalUrl, window.location.origin, nextPath),
    );
  };

  return (
    <ErrorPage
      type="session-expired"
      category="SESSION EXPIRED · AUTHENTICATION REQUIRED"
      title="Your Session Has Expired"
      description="For your security, please sign in again to continue using ALSM."
      illustration="session-expired"
      fullPage={fullPage}
      primaryAction={{
        label: 'Sign In Again',
        onClick: handleSignIn,
        icon: <LogIn className="w-4 h-4" />,
      }}
    />
  );
};

export default SessionExpiredPage;
