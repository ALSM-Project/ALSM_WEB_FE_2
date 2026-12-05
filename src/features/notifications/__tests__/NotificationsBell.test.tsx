import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationsBell } from '../components/NotificationsBell';
import { notificationsApi } from '../api/notifications.api';
import { notify } from '@/shared/ui/Toast';

const mockNavigate = vi.fn();
let mockPermissions = new Set<string>(['billing.invoices.view', 'conversions.queue.view']);
let mockUser = {
  id: 'staff-1',
  email: 'staff@alsm.dev',
  fullName: 'Staff User',
  isPlatformAdmin: false,
};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser,
    hasPermission: (p: string) => mockPermissions.has(p),
  }),
}));

vi.mock('../api/notifications.api', () => ({
  notificationsApi: {
    list: vi.fn(),
    getUnreadCount: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    deleteNotification: vi.fn(),
  },
}));

describe('FE2 NotificationsBell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPermissions = new Set(['conversions.queue.view']);
    vi.mocked(notificationsApi.getUnreadCount).mockResolvedValue({ unreadCount: 5 });
    vi.mocked(notificationsApi.list).mockResolvedValue({
      items: [
        {
          id: 'fe2-n1',
          type: 'CONVERSION_FAILED',
          category: 'MODERNIZATION',
          title: 'Modernization Job Failed',
          message: 'Job J-10 failed due to missing copybook.',
          resourceType: 'CONVERSION_JOB',
          resourceId: 'J-10',
          actionUrl: '/queue',
          isRead: false,
          createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        },
        {
          id: 'fe2-n2',
          type: 'INVOICE_ISSUED',
          category: 'CONTRACT_BILLING',
          title: 'Invoice Issued',
          message: 'Restricted invoice alert.',
          resourceType: 'INVOICE',
          resourceId: 'inv-9',
          actionUrl: '/billing/invoices',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
      unreadCount: 5,
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(notificationsApi.markRead).mockResolvedValue({ id: 'fe2-n1', isRead: true, unreadCount: 4 });
    vi.mocked(notificationsApi.markAllRead).mockResolvedValue({ updatedCount: 5, unreadCount: 0 });
  });

  it('renders badge, allows authorized navigation, and blocks unauthorized resource navigation', async () => {
    const warnSpy = vi.spyOn(notify, 'warning').mockImplementation(() => '');

    render(
      <MemoryRouter>
        <NotificationsBell />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('5');
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));

    // Unauthorized invoice item -> blocked with warning
    const restricted = await screen.findByText('Invoice Issued');
    fireEvent.click(restricted);
    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(expect.stringMatching(/Missing permission/i));
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    // Authorized conversion queue item -> navigates to /queue
    fireEvent.click(screen.getByText('Modernization Job Failed'));
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/queue');
    });

    warnSpy.mockRestore();
  });
});
