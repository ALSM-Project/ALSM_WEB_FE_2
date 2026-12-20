import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { meetingRequestsApi } from '../api/meeting-requests.api';
import { MeetingRequestsPage } from './MeetingRequestsPage';
import type { MeetingRequest } from '../types/meeting-request';

vi.mock('../api/meeting-requests.api', () => ({
  meetingRequestsApi: {
    listMeetingRequests: vi.fn(),
    getConsultationTypes: vi.fn(),
    getCalendarStatus: vi.fn(),
    createMeetingRequest: vi.fn(),
    assignSales: vi.fn(),
    proposeMeetingSlots: vi.fn(),
    confirmMeeting: vi.fn(),
    rescheduleMeeting: vi.fn(),
    cancelMeeting: vi.fn(),
    recordOutcome: vi.fn(),
    convertToOpportunity: vi.fn(),
    createEnterpriseQuote: vi.fn(),
    addInternalNote: vi.fn(),
  },
}));

const mockMeeting: MeetingRequest = {
  id: 'req-001',
  requestId: 'MTR-2026-0001',
  customer: {
    fullName: 'Nguyen Van A',
    companyName: 'Vietcombank Enterprise',
    email: 'a.nguyen@vietcombank.com.vn',
    phone: '+84901234567',
    customerType: 'PROSPECT',
  },
  topic: 'Core Banking BMS to React 19 Modernization',
  consultationType: 'SALES_SERVICE',
  priority: 'HIGH',
  status: 'NEW_REQUEST',
  requirements: {
    serviceMode: 'ALSM_MANAGED',
    legacySystemType: 'IBM 3270 BMS',
    estimatedScreens: 120,
    estimatedPrograms: 45,
    estimatedProjectScale: 'LARGE',
    businessRequirements: 'Migrate core banking screen maps deterministically.',
  },
  scheduling: {
    timezone: 'Asia/Ho_Chi_Minh',
    durationMinutes: 45,
    format: 'GOOGLE_MEET',
    calendarIntegrationStatus: 'CONNECTED',
    proposedSlots: [],
  },
  assignment: {},
  internalNotes: [],
  communicationHistory: [],
  meetingHistory: [
    {
      action: 'REQUEST_SUBMITTED',
      performedBy: 'a.nguyen@vietcombank.com.vn',
      timestamp: '2026-11-05T08:00:00.000Z',
    },
  ],
  createdAt: '2026-11-05T08:00:00.000Z',
  updatedAt: '2026-11-05T08:00:00.000Z',
};

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <MeetingRequestsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('MeetingRequestsPage (Enterprise Consultation Management)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(meetingRequestsApi.listMeetingRequests).mockResolvedValue({
      items: [mockMeeting],
      limit: 10,
      pagination: {
        nextCursor: null,
        previousCursor: null,
        hasNextPage: false,
        hasPreviousPage: false,
      },
      statusCounts: { NEW_REQUEST: 1 },
      calendarIntegration: { isEnabled: true },
    });
    vi.mocked(meetingRequestsApi.getConsultationTypes).mockResolvedValue([
      {
        key: 'SALES_SERVICE',
        label: 'Sales & Service Consultation',
        description: 'Overview',
        recommendedDurationMinutes: 45,
      },
    ]);
  });

  it('renders page header and customer consultation requests', async () => {
    renderPage();

    expect(await screen.findByText('Meeting Requests')).toBeInTheDocument();
    expect(await screen.findByText('Vietcombank Enterprise')).toBeInTheDocument();
    expect(screen.getByText('MTR-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Core Banking BMS to React 19 Modernization')).toBeInTheDocument();
    const row = within(screen.getByRole('row', { name: /MTR-2026-0001/ }));
    expect(row.getByText('New Request')).toBeInTheDocument();
    expect(row.getByText('High')).toBeInTheDocument();
  });

  it('filters consultation requests by status tabs', async () => {
    renderPage();

    const pendingTab = await screen.findByRole('button', { name: /Pending Scheduling/ });
    fireEvent.click(pendingTab);

    expect(meetingRequestsApi.listMeetingRequests).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING_SCHEDULING' })
    );
  });

  it('opens a compact details dialog and can schedule from the details', async () => {
    renderPage();

    const row = await screen.findByText('Vietcombank Enterprise');
    fireEvent.click(row);

    const details = await screen.findByRole('dialog', { name: 'Meeting request details' });
    expect(details.parentElement?.parentElement).toBe(document.body);
    expect(details.style.maxWidth).toBe('min(1024px, calc(100dvw - 32px))');
    expect(within(details).getByRole('heading', { name: 'Legacy scope' })).toBeInTheDocument();
    expect(within(details).getByText('IBM 3270 BMS')).toBeInTheDocument();
    expect(within(details).getByText('120')).toBeInTheDocument();
    expect(within(details).queryByText('Meeting progress')).not.toBeInTheDocument();
    fireEvent.click(within(details).getByRole('button', { name: /^Schedule$/ }));
    const progress = within(details).getByText('Meeting progress').closest('summary')!;
    expect(progress.parentElement).not.toHaveAttribute('open');
    fireEvent.click(progress);
    expect(progress.parentElement).toHaveAttribute('open');
    fireEvent.click(within(details).getByRole('button', { name: 'Schedule meeting' }));
    expect(screen.queryByRole('dialog', { name: 'Meeting request details' })).not.toBeInTheDocument();
    const confirmation = screen.getByRole('dialog', { name: 'Confirm meeting' });
    expect(confirmation.parentElement?.parentElement).toBe(document.body);
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('dialog', { name: 'Meeting request details' })).toBeInTheDocument();
  });

  it('keeps the requested date and default priority in Schedule for a confirmed meeting', async () => {
    const result = await vi.mocked(meetingRequestsApi.listMeetingRequests).getMockImplementation()!();
    vi.mocked(meetingRequestsApi.listMeetingRequests).mockResolvedValue({
      ...result,
      items: [{
        ...mockMeeting, status: 'CONFIRMED', priority: 'MEDIUM',
        scheduling: { ...mockMeeting.scheduling, requestedDate: '2026-11-06', scheduledStartTime: '2026-11-07T03:00:00Z' },
      }],
    });
    renderPage();
    fireEvent.click(await screen.findByText('Vietcombank Enterprise'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Meeting request details' }));
    expect(dialog.getByText('Confirmed')).toBeInTheDocument();
    expect(dialog.queryByText(/medium priority/i)).not.toBeInTheDocument();
    expect(dialog.queryByText('Requested date')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Record outcome' })).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Cancel meeting' })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: /^Schedule$/ }));
    expect(dialog.getByText('2026-11-06')).toBeInTheDocument();
    expect(dialog.getByText('Medium')).toBeInTheDocument();
  });

  it('keeps a manual link on failure and closes confirmation only after a successful retry', async () => {
    const list = await vi.mocked(meetingRequestsApi.listMeetingRequests).getMockImplementation()!();
    vi.mocked(meetingRequestsApi.listMeetingRequests).mockResolvedValue({
      ...list, calendarIntegration: { isEnabled: false },
    });
    vi.mocked(meetingRequestsApi.confirmMeeting)
      .mockRejectedValueOnce(new Error('Could not save the schedule.'))
      .mockResolvedValueOnce({ ...mockMeeting, status: 'CONFIRMED' });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View Details' }));
    const details = screen.getByRole('dialog');
    fireEvent.click(within(details).getByRole('button', { name: /^Schedule$/ }));
    fireEvent.click(within(details).getByRole('button', { name: 'Schedule meeting' }));
    const dialog = screen.getByRole('dialog', { name: 'Confirm meeting' });
    const link = within(dialog).getByLabelText(/meeting link/i);
    fireEvent.change(link, { target: { value: 'https://meet.google.com/test-meet-url' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm meeting' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Could not save the schedule.');
    expect(link).toHaveValue('https://meet.google.com/test-meet-url');
    expect(meetingRequestsApi.confirmMeeting).toHaveBeenCalledWith('req-001', expect.objectContaining({
      customMeetingUrl: 'https://meet.google.com/test-meet-url', createGoogleMeet: false,
    }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm meeting' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Confirm meeting' })).not.toBeInTheDocument());
    expect(await screen.findByText('Meeting MTR-2026-0001 confirmed.')).toBeInTheDocument();
  });
});
