import { describe, it, expect, vi, afterEach } from 'vitest';

describe('STG-02 env configuration (Web 2)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('uses configured staging portal and API URLs and normalizes /api/v1', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api-staging.alsm.local/');
    vi.stubEnv('VITE_USER_PORTAL_URL', 'https://staging.alsm.local');
    vi.stubEnv('VITE_CONVERSION_WORKSPACE_URL', 'https://partner-staging.alsm.local');

    const { env } = await import('./env');
    expect(env.apiBaseUrl).toBe('https://api-staging.alsm.local/api/v1');
    expect(env.apiOrigin).toBe('https://api-staging.alsm.local');
    expect(env.userPortalUrl).toBe('https://staging.alsm.local');
    expect(env.conversionWorkspaceUrl).toBe('https://partner-staging.alsm.local');
  });
});
