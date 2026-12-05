import React from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { LayoutDashboard, RefreshCw } from 'lucide-react';
import { ErrorPage } from '@/shared/ui/error';

export interface ServiceUnavailablePageProps {
  onRetry?: () => void;
  isRetrying?: boolean;
  onGoDashboard?: () => void;
  estimatedRestoration?: string;
  fullPage?: boolean;
}

const ServiceUnavailableContent: React.FC<ServiceUnavailablePageProps> = ({
  onRetry,
  isRetrying = false,
  onGoDashboard,
  estimatedRestoration,
  fullPage = false,
}) => {
  const handleRetry = onRetry ?? (() => window.location.reload());
  const handleGoDashboard =
    onGoDashboard ?? (() => window.location.assign('/dashboard'));

  return (
    <ErrorPage
      type="service-unavailable"
      statusCode={503}
      category="ERROR 503 · SERVICE UNAVAILABLE"
      title="Service Temporarily Unavailable"
      description="The service is temporarily unavailable. Please try again shortly."
      illustration="service-unavailable"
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
    >
      {estimatedRestoration && (
        <p className="text-[13px] font-medium text-[#526071] mb-4">
          Estimated restoration: <span className="text-[#17263A]">{estimatedRestoration}</span>
        </p>
      )}
    </ErrorPage>
  );
};

const RouterServiceUnavailablePage: React.FC<ServiceUnavailablePageProps> = ({
  onGoDashboard,
  ...rest
}) => {
  const navigate = useNavigate();
  const handleGoDashboard =
    onGoDashboard ?? (() => navigate('/dashboard', { replace: true }));

  return (
    <ServiceUnavailableContent {...rest} onGoDashboard={handleGoDashboard} />
  );
};

export const ServiceUnavailablePage: React.FC<ServiceUnavailablePageProps> = (props) => {
  const inRouter = useInRouterContext();
  return inRouter ? (
    <RouterServiceUnavailablePage {...props} />
  ) : (
    <ServiceUnavailableContent {...props} />
  );
};

export default ServiceUnavailablePage;
