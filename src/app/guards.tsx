import React, { useEffect, useRef } from 'react';
import { Navigate, Outlet, useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { consumeHandoff, staffDestination, staffLoginUrl } from './handoffUrl';
import { tokenStore } from '@/services/api/tokenStore';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AccessDeniedPage } from '@/shared/pages/AccessDeniedPage';

const userPortalOrigin = () => import.meta.env.VITE_USER_PORTAL_URL || 'http://localhost:5173';

export const AuthCallbackPage = () => {
  const navigate = useNavigate();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    // Older FE1 releases may still send a query pair during the rollout.
    const { accessToken, refreshToken, next } = consumeHandoff();
    const destination = staffDestination(next);
    const login = () => window.location.replace(destination
      ? staffLoginUrl(userPortalOrigin(), window.location.origin, destination)
      : new URL('/login', userPortalOrigin()).href);
    if (!accessToken || !refreshToken) {
      login();
      return;
    }
    void tokenStore.acceptTokens({ accessToken, refreshToken })
      .then(() => navigate(destination ?? '/dashboard', { replace: true, state: { fromAuthCallback: true } }))
      .catch(login);
  }, [navigate]);

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#F6F8FB]">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#244A70] border-t-transparent" role="status" aria-label="Loading" />
    </div>
  );
};

export const ProtectedRoute = ({ children }: { children?: React.ReactNode }) => {
  const { user, isLoading, error } = useAuth();
  const { pathname, search, hash } = useLocation();
  const status = (error as { response?: { status?: number }; status?: number } | null)?.response?.status
    ?? (error as { status?: number } | null)?.status;
  const hasToken = Boolean(tokenStore.getRefreshToken() || tokenStore.getAccessToken());
  const shouldRedirectToLogin = !hasToken || status === 401;

  useEffect(() => {
    if (!isLoading && !user && !tokenStore.isLogoutPending?.() && shouldRedirectToLogin) {
      window.location.replace(staffLoginUrl(userPortalOrigin(), window.location.origin, pathname + search + hash));
    }
  }, [user, isLoading, shouldRedirectToLogin, pathname, search, hash]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F6F8FB]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#244A70] border-t-transparent" role="status" aria-label="Loading" />
      </div>
    );
  }
  if (!user) {
    if (!shouldRedirectToLogin && error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#F6F8FB] p-6 text-center">
          <p className="text-sm font-medium text-slate-700">Unable to verify your session right now. Please try again.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-[#244A70] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1c3a58]"
          >
            Retry
          </button>
        </div>
      );
    }
    return null;
  }
  return children ? <>{children}</> : <Outlet />;
};

type PermissionGuardProps = {
  permission?: string;
  anyPermissions?: string[];
  children?: React.ReactNode;
  platformAdminOnly?: boolean;
};

const PermissionGuardContent = ({
  permission,
  anyPermissions,
  children,
  platformAdminOnly = false,
  onGoDashboard,
}: PermissionGuardProps & { onGoDashboard: () => void }) => {
  const { user, hasPermission } = useAuth();

  const hasSingle = permission ? hasPermission(permission) : true;
  const hasAny =
    anyPermissions && anyPermissions.length > 0
      ? anyPermissions.some((p) => hasPermission(p))
      : true;

  // Presentation only: the backend independently checks persisted authority.
  if ((platformAdminOnly && user?.isPlatformAdmin !== true) || !hasSingle || !hasAny) {
    return <AccessDeniedPage onGoDashboard={onGoDashboard} />;
  }

  return children ? <>{children}</> : <Outlet />;
};

const RouterPermissionGuard = (props: PermissionGuardProps) => {
  const { user, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const hasSingle = props.permission ? hasPermission(props.permission) : true;
  const hasAny =
    props.anyPermissions && props.anyPermissions.length > 0
      ? props.anyPermissions.some((p) => hasPermission(p))
      : true;
  const denied = (props.platformAdminOnly && user?.isPlatformAdmin !== true) || !hasSingle || !hasAny;

  if (denied && (location.state as { fromAuthCallback?: boolean } | null)?.fromAuthCallback && location.pathname !== '/dashboard') {
    return <Navigate to="/dashboard" replace />;
  }

  return <PermissionGuardContent {...props} onGoDashboard={() => navigate('/dashboard', { replace: true })} />;
};

export const PermissionGuard = (props: PermissionGuardProps) => {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RouterPermissionGuard {...props} />;
  }
  return <PermissionGuardContent {...props} onGoDashboard={() => window.location.assign('/dashboard')} />;
};
