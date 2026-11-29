const rawApiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const cleanApiBase = rawApiBase.replace(/\/+$/, '');

export const env = {
  apiBaseUrl: cleanApiBase.endsWith('/api/v1') ? cleanApiBase : `${cleanApiBase}/api/v1`,
  apiOrigin: cleanApiBase.replace(/\/api\/v1$/, ''),
  userPortalUrl: import.meta.env.VITE_USER_PORTAL_URL || 'http://localhost:5173',
  conversionWorkspaceUrl:
    import.meta.env.VITE_CONVERSION_WORKSPACE_URL || 'http://localhost:5173',
  isDev: import.meta.env.DEV,
};
