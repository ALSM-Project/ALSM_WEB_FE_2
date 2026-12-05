import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '@/services/api/tokenStore';
import { AuthCallbackPage, PermissionGuard, ProtectedRoute } from './guards';
import { consumeHandoff, staffDestination, staffLoginUrl } from './handoffUrl';

const auth = vi.hoisted(() => ({
  user: { id: 'staff', isPlatformAdmin: false } as { id: string; isPlatformAdmin?: boolean } | null,
  isLoading: false,
  hasPermission: () => false,
}));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => auth }));

afterEach(() => {
  auth.user = { id: 'staff', isPlatformAdmin: false };
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

describe('staff email deep links', () => {
  const lead = '/crm/leads/fixture?tab=contracts#review';

  it('shows the targeted lead immediately for authenticated staff', () => {
    render(
      <MemoryRouter initialEntries={[lead]}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/crm/leads/:id" element={<h1>Staff lead</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Staff lead' })).toBeInTheDocument();
  });

  it('carries the current staff path to User Portal sign-in', () => {
    auth.user = null;
    vi.stubEnv('VITE_USER_PORTAL_URL', 'https://user.alsmplatform.id.vn');
    const replace = vi.fn();
    vi.stubGlobal('window', { location: { origin: 'https://staff.alsmplatform.id.vn', replace } });
    render(<MemoryRouter initialEntries={[lead]}><ProtectedRoute /></MemoryRouter>);
    const login = new URL(replace.mock.calls[0][0]);
    expect(login.origin).toBe('https://user.alsmplatform.id.vn');
    expect(login.pathname).toBe('/login');
    const callback = new URL(login.searchParams.get('returnTo')!);
    expect(callback.origin).toBe('https://staff.alsmplatform.id.vn');
    expect(callback.pathname).toBe('/auth/callback');
    expect(callback.searchParams.get('next')).toBe(lead);
  });

  it.each(['fragment', 'legacy query'])('resumes the lead after a %s callback and scrubs first', async (kind) => {
    const params = new URLSearchParams({ next: lead });
    const pair = 'access_token=fixture-access&refresh_token=fixture-refresh';
    window.history.replaceState(null, '', `/auth/callback?${params}${kind === 'fragment' ? '#' : '&'}${pair}`);
    const accept = vi.spyOn(tokenStore, 'acceptTokens').mockImplementation(async () => {
      expect(window.location.pathname).toBe('/auth/callback');
      expect(window.location.search).toBe('');
      expect(window.location.hash).toBe('');
    });
    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/crm/leads/:id" element={<h1>Staff lead</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Staff lead' })).toBeInTheDocument();
    expect(accept).toHaveBeenCalledWith({ accessToken: 'fixture-access', refreshToken: 'fixture-refresh' });
  });

  it('keeps the intended lead if the handoff must be retried', async () => {
    vi.stubEnv('VITE_USER_PORTAL_URL', 'https://user.alsmplatform.id.vn');
    const replace = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      history: { state: null, replaceState },
      location: {
        origin: 'https://staff.alsmplatform.id.vn',
        search: `?${new URLSearchParams({ next: lead })}`,
        hash: '#access_token=fixture-access&refresh_token=fixture-refresh',
        replace,
      },
    });
    vi.spyOn(tokenStore, 'acceptTokens').mockRejectedValue(new Error('Session unavailable'));
    render(<MemoryRouter><AuthCallbackPage /></MemoryRouter>);
    await vi.waitFor(() => expect(replace).toHaveBeenCalled());
    const login = new URL(replace.mock.calls[0][0]);
    const callback = new URL(login.searchParams.get('returnTo')!);
    expect(callback.searchParams.get('next')).toBe(lead);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/auth/callback');
  });

  it('never combines a partial fragment pair with legacy query credentials', () => {
    window.history.replaceState(null, '', '/auth/callback?refresh_token=old-refresh#access_token=fixture-access');
    expect(consumeHandoff()).toMatchObject({ accessToken: 'fixture-access', refreshToken: null });
    expect(window.location.search + window.location.hash).toBe('');
  });

  it.each(['https://external.example.invalid/', '//external.example.invalid/', '/auth/callback', '/login'])(
    'drops an unapproved staff destination %s',
    (next) => {
      expect(staffDestination(next)).toBeNull();
      const login = new URL(staffLoginUrl('https://user.alsmplatform.id.vn', 'https://staff.alsmplatform.id.vn', next));
      expect(new URL(login.searchParams.get('returnTo')!).searchParams.has('next')).toBe(false);
    },
  );

  it('redirects unauthorized post-callback destinations to /dashboard instead of Access Denied', async () => {
    const params = new URLSearchParams({ next: '/admin/projects' });
    window.history.replaceState(null, '', `/auth/callback?${params}#access_token=a&refresh_token=r`);
    vi.spyOn(tokenStore, 'acceptTokens').mockResolvedValue(undefined);
    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route
            path="/admin/projects"
            element={(
              <PermissionGuard permission="organizations.manage" platformAdminOnly>
                <h1>Admin Projects</h1>
              </PermissionGuard>
            )}
          />
          <Route path="/dashboard" element={<h1>Team Overview</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Team Overview' })).toBeInTheDocument();
  });

  it('does not attach next when logout is already pending', () => {
    auth.user = null;
    vi.spyOn(tokenStore, 'isLogoutPending').mockReturnValue(true);
    const replace = vi.fn();
    vi.stubGlobal('window', { location: { origin: 'https://staff.alsmplatform.id.vn', replace } });
    render(<MemoryRouter initialEntries={['/admin/projects']}><ProtectedRoute /></MemoryRouter>);
    expect(replace).not.toHaveBeenCalled();
  });
});
