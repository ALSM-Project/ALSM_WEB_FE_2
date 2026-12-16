import React from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home, LayoutDashboard } from 'lucide-react';
import { canSafelyGoBack, ErrorPage } from '@/shared/ui/error';
import { useAuth } from '@/features/auth/hooks/useAuth';

export interface NotFoundPageProps {
  fullPage?: boolean;
  onGoHome?: () => void;
  onGoBack?: () => void;
}

const NotFoundContent: React.FC<NotFoundPageProps & { isAuthenticated: boolean }> = ({
  fullPage = false,
  onGoHome,
  onGoBack,
  isAuthenticated,
}) => {
  const homePath = isAuthenticated ? '/dashboard' : '/';

  const handleGoHome = () => {
    if (onGoHome) {
      onGoHome();
      return;
    }
    window.location.assign(homePath);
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
    handleGoHome();
  };

  return (
    <ErrorPage
      type="not-found"
      statusCode={404}
      category="ERROR 404 · PAGE NOT FOUND"
      title="Page Not Found"
      description="The page you're looking for may have been moved, removed, or is no longer available."
      illustration="not-found"
      fullPage={fullPage}
      primaryAction={{
        label: isAuthenticated ? 'Back to Dashboard' : 'Back to Home',
        onClick: handleGoHome,
        icon: isAuthenticated ? (
          <LayoutDashboard className="w-4 h-4" />
        ) : (
          <Home className="w-4 h-4" />
        ),
      }}
      secondaryAction={{
        label: 'Go Back',
        onClick: handleGoBack,
        icon: <ArrowLeft className="w-4 h-4" />,
      }}
    />
  );
};

const RouterNotFoundPage: React.FC<NotFoundPageProps> = ({
  fullPage = false,
  onGoHome,
  onGoBack,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAuthenticated = Boolean(user);
  const homePath = isAuthenticated ? '/dashboard' : '/';

  const handleGoHome =
    onGoHome ?? (() => navigate(homePath, { replace: true }));

  const handleGoBack =
    onGoBack ??
    (() => {
      if (canSafelyGoBack()) {
        navigate(-1);
      } else {
        handleGoHome();
      }
    });

  return (
    <NotFoundContent
      fullPage={fullPage}
      onGoHome={handleGoHome}
      onGoBack={handleGoBack}
      isAuthenticated={isAuthenticated}
    />
  );
};

export const NotFoundPage: React.FC<NotFoundPageProps> = (props) => {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RouterNotFoundPage {...props} />;
  }
  return <NotFoundContent {...props} isAuthenticated={false} />;
};

export default NotFoundPage;
