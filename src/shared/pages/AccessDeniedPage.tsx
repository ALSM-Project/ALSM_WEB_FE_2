import React from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import { canSafelyGoBack, ErrorPage } from '@/shared/ui/error';

export interface AccessDeniedPageProps {
  onGoBack?: () => void;
  onGoDashboard?: () => void;
  fullPage?: boolean;
}

const AccessDeniedContent: React.FC<AccessDeniedPageProps> = ({
  onGoBack,
  onGoDashboard,
  fullPage = false,
}) => {
  const handleGoDashboard = () => {
    if (onGoDashboard) {
      onGoDashboard();
      return;
    }
    window.location.assign('/dashboard');
  };

  const handleGoBack = () => {
    if (onGoBack) {
      onGoBack();
      return;
    }
    if (canSafelyGoBack()) {
      window.history.back();
      return;
    }
    handleGoDashboard();
  };

  return (
    <ErrorPage
      type="access-denied"
      statusCode={403}
      category="ERROR 403 · RESTRICTED ACCESS"
      title="Access Restricted"
      description="You don't have the required permissions to access this page. If you believe this is incorrect, please contact your system administrator."
      illustration="access-denied"
      fullPage={fullPage}
      primaryAction={{
        label: 'Back to Dashboard',
        onClick: handleGoDashboard,
        icon: <LayoutDashboard className="w-4 h-4" />,
      }}
      secondaryAction={{
        label: 'Go Back',
        onClick: handleGoBack,
        icon: <ArrowLeft className="w-4 h-4" />,
      }}
      assistance={{
        title: 'Need additional access?',
        description:
          'Contact your administrator to review your assigned role and permissions.',
      }}
    />
  );
};

const RouterAccessDeniedPage: React.FC<AccessDeniedPageProps> = ({
  onGoBack,
  onGoDashboard,
  fullPage = false,
}) => {
  const navigate = useNavigate();

  const handleGoDashboard =
    onGoDashboard ?? (() => navigate('/dashboard', { replace: true }));

  const handleGoBack =
    onGoBack ??
    (() => {
      if (canSafelyGoBack()) {
        navigate(-1);
      } else {
        handleGoDashboard();
      }
    });

  return (
    <AccessDeniedContent
      onGoBack={handleGoBack}
      onGoDashboard={handleGoDashboard}
      fullPage={fullPage}
    />
  );
};

export const AccessDeniedPage: React.FC<AccessDeniedPageProps> = (props) => {
  const inRouter = useInRouterContext();
  return inRouter ? (
    <RouterAccessDeniedPage {...props} />
  ) : (
    <AccessDeniedContent {...props} />
  );
};

export default AccessDeniedPage;
