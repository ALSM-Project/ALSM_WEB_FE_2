import { tokenStore } from '@/services/api/tokenStore';
import { apiClient } from '@/services/api/apiClient';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  roles: string[];
  effectivePermissions: string[];
  isActive: boolean;
}

function isJwtExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return Date.now() >= (payload.exp - 30) * 1000;
  } catch {
    return false;
  }
}

export const authApi = {
  getMe: async (): Promise<UserProfile> => {
    if (tokenStore.requiresPasswordChange()) {
      apiClient.routePasswordChange();
      return new Promise(() => {}); // Navigation completes the remediation handoff.
    }
    if (tokenStore.getRefreshToken() && isJwtExpired(tokenStore.getAccessToken())) {
      await apiClient.refreshSession().catch(() => null);
    }
    return apiClient.get<UserProfile>('/auth/me');
  },
  logout: async (): Promise<void> => {
    return apiClient.logout();
  },
};
