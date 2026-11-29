import React, { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { consumeHandoff, staffDestination, staffLoginUrl } from './handoffUrl';
import { tokenStore } from '@/services/api/tokenStore';
import { useAuth } from '@/features/auth/hooks/useAuth';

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
      .then(() => navigate(destination ?? '/dashboard', { replace: true }))
      .catch(login);
  }, [navigate]);

  return (
    <div className="flex h-screen w-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
    </div>
  );
};

export const ProtectedRoute = ({ children }: { children?: React.ReactNode }) => {
  const { user, isLoading } = useAuth();
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    if (!isLoading && !user) {
      window.location.replace(staffLoginUrl(userPortalOrigin(), window.location.origin, pathname + search + hash));
    }
  }, [user, isLoading, pathname, search, hash]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }
  if (!user) return null;
  return children ? <>{children}</> : <Outlet />;
};

export const PermissionGuard = ({
  permission,
  anyPermissions,
  children,
  platformAdminOnly = false,
}: {
  permission?: string;
  anyPermissions?: string[];
  children?: React.ReactNode;
  platformAdminOnly?: boolean;
}) => {
  const { user, hasPermission } = useAuth();

  const hasSingle = permission ? hasPermission(permission) : true;
  const hasAny =
    anyPermissions && anyPermissions.length > 0
      ? anyPermissions.some((p) => hasPermission(p))
      : true;

  // Presentation only: the backend independently checks persisted authority.
  if ((platformAdminOnly && user?.isPlatformAdmin !== true) || !hasSingle || !hasAny) {
    return (
      <div className="flex flex-col items-center justify-center h-screen space-y-4">
        <div className="text-red-500 text-6xl">🔒</div>
        <h1 className="text-2xl font-bold">Access Denied</h1>
        <p className="text-gray-500">You do not have permission to view this page.</p>
        <button 
          onClick={() => window.history.back()}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
        >
          Go Back
        </button>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
};
