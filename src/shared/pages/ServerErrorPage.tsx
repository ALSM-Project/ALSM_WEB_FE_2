import React from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { LayoutDashboard, RefreshCw } from 'lucide-react';
import { ErrorPage } from '@/shared/ui/error';

export interface ServerErrorPageProps {
  onRetry?: () => void;
  isRetrying?: boolean;
  onGoDashboard?: () => void;
  referenceId?: string;
  fullPage?: boolean;
}

const ServerErrorContent: React.FC<ServerErrorPageProps> = ({
  onRetry,
  isRetrying = false,
  onGoDashboard,
  referenceId,
  fullPage = false,
}) => {
  const handleRetry = onRetry ?? (() => window.location.reload());
  const handleGoDashboard =
    onGoDashboard ?? (() => window.location.assign('/dashboard'));

  return (
    <ErrorPage
      type="server-error"
      statusCode={500}
      category="ERROR 500 · SYSTEM ERROR"
      title="Something Went Wrong"
      description="An unexpected error occurred while processing your request. Please try again."
      illustration="server-error"
      referenceId={referenceId}
      fullPage={fullPage}
      primaryAction={{
        label: 'Try Again',
        onClick: handleRetry,
        isLoading: isRetrying,
        icon: <RefreshCw className="w-4 h-4" />,
      }}
      secondaryAction={{
        label: 'Back to Dashboard',
        onClick: handleGoDashboard,
        icon: <LayoutDashboard className="w-4 h-4" />,
      }}
    />
  );
};

const RouterServerErrorPage: React.FC<ServerErrorPageProps> = ({
  onGoDashboard,
  ...rest
}) => {
  const navigate = useNavigate();
  const handleGoDashboard =
    onGoDashboard ?? (() => navigate('/dashboard', { replace: true }));

  return <ServerErrorContent {...rest} onGoDashboard={handleGoDashboard} />;
};

export const ServerErrorPage: React.FC<ServerErrorPageProps> = (props) => {
  const inRouter = useInRouterContext();
  return inRouter ? (
    <RouterServerErrorPage {...props} />
  ) : (
    <ServerErrorContent {...props} />
  );
};

export default ServerErrorPage;
