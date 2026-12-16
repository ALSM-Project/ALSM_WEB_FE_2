import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConversionQueuePage from './ConversionQueuePage';
import { apiClient } from '@/services/api/apiClient';
import type {
  OperationalJobDetail,
  OperationalJobSummary,
  OperationalMonitoringListResponse,
  OperationalWorkerHealth,
} from '../services/conversion-queue.service';

vi.mock('@/services/api/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));

const auth = vi.hoisted(() => ({
  id: 'ops-admin',
  epoch: 'login-a',
  signedIn: true,
  loading: false,
  permissions: [] as string[],
}));

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: auth.signedIn ? { id: auth.id, effectivePermissions: auth.permissions, isPlatformAdmin: true } : null,
    isLoading: auth.loading,
    hasPermission: (permission: string) => auth.permissions.includes(permission),
  }),
}));

vi.mock('@/services/api/tokenStore', () => ({
  tokenStore: {
    subscribe: () => () => {},
    epoch: () => auth.epoch,
    getRefreshToken: () => (auth.signedIn ? 'test-refresh' : null),
    isLogoutPending: () => false,
  },
}));

const jobC1: OperationalJobSummary = {
  id: 'job-c1',
  correlationId: 'job-c1',
  organizationId: 'org-1',
  organizationName: 'Acme Bank',
  projectId: 'p1',
  projectName: 'Core Banking BMS',
  serviceMode: 'PLATFORM_BASED',
  screenId: 'ACCT01.bms',
  conversionType: 'BMS_DSPF_TO_FRONTEND',
  status: 'COMPLETED',
  priority: 'NORMAL',
  attemptCount: 1,
  maxAttempts: 3,
  createdAt: '2026-11-30T10:00:00Z',
  updatedAt: '2026-11-30T10:01:00Z',
  startedAt: '2026-11-30T10:00:05Z',
  completedAt: '2026-11-30T10:01:00Z',
  durationMs: 55000,
  failureCategory: 'UNKNOWN',
  responsibility: 'CUSTOMER_OR_STAFF',
};

const jobC2Failed: OperationalJobSummary = {
  id: 'job-c2',
  correlationId: 'job-c2',
  organizationId: 'org-2',
  organizationName: 'Global Insurance',
  projectId: 'p2',
  projectName: 'Claims COBOL',
  serviceMode: 'MANAGED_SERVICES',
  screenId: 'CLM01.cbl',
  conversionType: 'COBOL_TO_JAVA',
  status: 'FAILED',
  priority: 'HIGH',
  attemptCount: 2,
  maxAttempts: 3,
  createdAt: '2026-11-30T11:00:00Z',
  updatedAt: '2026-11-30T11:00:10Z',
  durationMs: 10000,
  errorCode: 'CONVERSION_QUEUE_UNAVAILABLE',
  errorMessage: 'Redis connection timed out',
  failureCategory: 'INFRASTRUCTURE',
  responsibility: 'ALSM_OPERATIONS',
};

let listResponse: OperationalMonitoringListResponse;
let workerHealth: OperationalWorkerHealth;
let listError: unknown;
const clients: QueryClient[] = [];

function show(url = '/conversions/queue', reviewOnly = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <ConversionQueuePage reviewOnly={reviewOnly} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.id = 'ops-admin';
  auth.signedIn = true;
  auth.loading = false;
  auth.permissions = ['conversions.queue.view', 'quality-review.manage', 'conversions.retry', 'conversions.troubleshoot.view'];
  listError = null;
  listResponse = {
    items: [jobC1, jobC2Failed],
    total: 2,
    page: 1,
    limit: 20,
    metrics: { total: 2, queued: 0, processing: 0, completed: 1, failed: 1, dead: 0, cancelled: 0 },
    scope: 'PLATFORM',
    organizations: [
      { id: 'org-1', name: 'Acme Bank', serviceMode: 'PLATFORM_BASED' },
      { id: 'org-2', name: 'Global Insurance', serviceMode: 'MANAGED_SERVICES' },
    ],
    projects: [
      { id: 'p1', name: 'Core Banking BMS', organizationId: 'org-1', serviceMode: 'PLATFORM_BASED' },
      { id: 'p2', name: 'Claims COBOL', organizationId: 'org-2', serviceMode: 'MANAGED_SERVICES' },
    ],
  };
  workerHealth = {
    workerEnabled: true,
    queueConnected: true,
    workerAvailable: true,
    workerCount: 2,
    waiting: 1,
    active: 0,
    completed: 12,
    failed: 1,
    delayed: 0,
    checkedAt: '2026-12-01T10:00:00Z',
    lastCompletedAt: '2026-12-01T09:59:00Z',
  };

  vi.mocked(apiClient.get).mockImplementation(async (url) => {
    if (url.startsWith('/conversion-queue/jobs/')) {
      const id = url.split('/').pop();
      const match = listResponse.items.find((j) => j.id === id);
      if (!match) throw { response: { status: 404, data: { message: 'Not found' } } };
      const detail: OperationalJobDetail = {
        ...match,
        statusHistory: [{ status: match.status, timestamp: match.createdAt, note: 'Recorded status' }],
      };
      return detail;
    }
    if (url.startsWith('/conversion-queue/jobs')) {
      if (listError) throw listError;
      return listResponse;
    }
    if (url === '/conversion-queue/worker-health') {
      return workerHealth;
    }
    throw { response: { status: 404 } };
  });

  vi.mocked(apiClient.post).mockResolvedValue({ ...jobC2Failed, status: 'QUEUED', attemptCount: 0 });
});

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((c) => c.clear());
});

describe('ConversionQueuePage - Enterprise System Operations Monitoring', () => {
  it('displays Contract 1 and Contract 2 jobs immediately without requiring project selection or hardcoded Contract 1 badge', async () => {
    show();

    expect(await screen.findByText('ACCT01.bms')).toBeInTheDocument();
    expect(screen.getByText('CLM01.cbl')).toBeInTheDocument();
    expect(screen.getByText('Platform-Wide Operations')).toBeInTheDocument();
    expect(screen.queryByText('Contract 1: Platform-Based Modernization')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Total jobs')).toHaveTextContent('2');
    expect(screen.getByLabelText('Completed jobs')).toHaveTextContent('1');
    expect(screen.getByLabelText('Failed jobs')).toHaveTextContent('1');
  });

  it('loads sanitized job details including infrastructure failure classification', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'View job job-c2' }));

    expect(await screen.findByText('Job details')).toBeInTheDocument();
    expect(await screen.findByText('ALSM Operations')).toBeInTheDocument();
    expect(screen.getByText('Redis connection timed out')).toBeInTheDocument();
    expect(screen.getByText('Technical details')).toBeInTheDocument();
  });

  it('uses readable labels for the status filter and summarizes a page of matching jobs', async () => {
    listResponse = {
      ...listResponse,
      items: [jobC1, { ...jobC2Failed, status: 'COMPLETED', errorCode: undefined, errorMessage: undefined }],
    };
    show();

    expect(await screen.findByText('2 jobs on this page · Completed')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Completed' })).toHaveValue('COMPLETED');
    expect(screen.getByRole('option', { name: 'Dead-lettered' })).toHaveValue('DEAD');
    expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
  });

  it('requires confirmation and submits optional operational reason on safe retry', async () => {
    show();
    const retryBtn = await screen.findByRole('button', { name: 'Retry' });
    fireEvent.click(retryBtn);

    const reasonInput = await screen.findByLabelText('Retry reason (optional)');
    fireEvent.change(reasonInput, { target: { value: 'Redis recovered' } });
    fireEvent.click(screen.getByRole('button', { name: /Retry job/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/conversions/job-c2/retry',
        { reason: 'Redis recovered' },
        { headers: { 'x-organization-id': 'org-2' } },
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Retry accepted for job job-c2');
  });

  it('renders live Worker Health metrics from backend', async () => {
    show();
    await screen.findByText('ACCT01.bms');
    fireEvent.click(screen.getByRole('tab', { name: /Worker Health/i }));

    expect(await screen.findByText('Worker Online (2)')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
  });

  it('differentiates empty scope, empty jobs, and access denied states', async () => {
    listResponse = {
      ...listResponse,
      items: [],
      total: 0,
      metrics: { total: 0, queued: 0, processing: 0, completed: 0, failed: 0, dead: 0, cancelled: 0 },
      organizations: [],
      projects: [],
    };
    const { unmount } = show();
    expect(await screen.findByText('No organizations or projects in your monitoring scope')).toBeInTheDocument();
    unmount();

    auth.permissions = [];
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission to view this queue.');
  });
});
