import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PartnerListPage } from '../pages/staff/PartnerListPage';
import { apiClient } from '@/services/api/apiClient';
import { mockServer, serverPartner } from './serverFixture';

// Never hit a real backend from tests: the mocked client answers like a server holding fixed data.
vi.mock('@/services/api/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const createWrapper = (permissions: string[] = ['partner.view', 'partner.create', 'partner_project.create']) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  queryClient.setQueryData(['currentUser'], {
    id: 'user-staff',
    email: 'staff@alsm.io',
    isPlatformAdmin: false,
    effectivePermissions: permissions,
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe('PartnerListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    mockServer({
      partners: [
        serverPartner,
        { ...serverPartner, id: '6650cc00cc00cc00cc00cc02', name: 'Pacific Heritage Life & Annuity', contactEmail: 'a@pacificheritage.com', primaryDomain: 'pacificheritage.com' },
      ],
      projects: [],
    });
    vi.mocked(apiClient.post).mockRejectedValue(new Error('offline'));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders KPI metric cards and partner organization list', async () => {
    render(<PartnerListPage />, { wrapper: createWrapper() });

    expect(await screen.findByText('Fintech Nexus International')).toBeInTheDocument();
    expect(screen.getByText('Pacific Heritage Life & Annuity')).toBeInTheDocument();
    expect(screen.getByText('Total Partners')).toBeInTheDocument();
    expect(screen.getByText('Completed Exports')).toBeInTheDocument();
  });

  it('filters partner organizations by search term', async () => {
    render(<PartnerListPage />, { wrapper: createWrapper() });

    await screen.findByText('Fintech Nexus International');
    const searchInput = screen.getByPlaceholderText(/Search by name, domain, email.../i);
    fireEvent.change(searchInput, { target: { value: 'Pacific' } });

    expect(screen.getByText('Pacific Heritage Life & Annuity')).toBeInTheDocument();
    expect(screen.queryByText('Fintech Nexus International')).not.toBeInTheDocument();
  });

  it('respects action permissions by hiding Add Partner and New Project buttons when unpermitted', async () => {
    // Only has partner.view permission
    render(<PartnerListPage />, { wrapper: createWrapper(['partner.view']) });

    expect(await screen.findByText('Fintech Nexus International')).toBeInTheDocument();
    expect(screen.queryByText('Add Partner')).not.toBeInTheDocument();
    expect(screen.queryByText('New Project')).not.toBeInTheDocument();
  });

  it('displays Add Partner and View Details buttons when user has permissions', async () => {
    render(<PartnerListPage />, {
      wrapper: createWrapper(['partner.view', 'partner.create', 'partner_project.create']),
    });

    expect(await screen.findByText('Fintech Nexus International')).toBeInTheDocument();
    expect(screen.getByText('Add Partner')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /View Details/i }).length).toBeGreaterThan(0);
  });

  it('opens centered Register Partner modal when clicking Add Partner', async () => {
    render(<PartnerListPage />, {
      wrapper: createWrapper(['partner.view', 'partner.create', 'partner_project.create']),
    });

    expect(await screen.findByText('Fintech Nexus International')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const addBtn = screen.getByRole('button', { name: /Add Partner/i });
    fireEvent.click(addBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Register Partner Organization')).toBeInTheDocument();
  });

  it('shows a success notice and the new partner after creating one through the modal', async () => {
    const created = {
      id: '6650aa00aa00aa00aa00aa09',
      name: 'Horizon Banking Cloud',
      contactEmail: 'alex@horizoncloud.io',
      contactName: 'Alex Morgan',
      primaryDomain: 'horizoncloud.io',
      status: 'ACTIVE',
      createdAt: '2026-10-22T03:00:00.000Z',
      updatedAt: '2026-10-22T03:00:00.000Z',
    };
    vi.mocked(apiClient.post).mockResolvedValue(created);
    render(<PartnerListPage />, { wrapper: createWrapper() });
    await screen.findByText('Fintech Nexus International');

    // The backend now returns the new partner on the refresh that follows a create.
    mockServer({ partners: [created], projects: [] });
    fireEvent.click(screen.getByRole('button', { name: /Add Partner/i }));
    fireEvent.change(screen.getByLabelText(/Organization \/ Company Name/i), {
      target: { value: 'Horizon Banking Cloud' },
    });
    fireEvent.change(screen.getByLabelText(/Primary Web Domain/i), {
      target: { value: 'horizoncloud.io' },
    });
    fireEvent.change(screen.getByLabelText(/Contact Representative Name/i), {
      target: { value: 'Alex Morgan' },
    });
    fireEvent.change(screen.getByLabelText(/Contact Email Address/i), {
      target: { value: 'alex@horizoncloud.io' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Register & Setup Partner/i }));

    expect(
      await screen.findByText('Partner "Horizon Banking Cloud" was created successfully.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Horizon Banking Cloud')).toBeInTheDocument();
  });

  it('shows an empty directory, not sample partners, when the server has none', async () => {
    mockServer({ partners: [], projects: [] });
    render(<PartnerListPage />, { wrapper: createWrapper() });

    expect(await screen.findByText('Total Partners')).toBeInTheDocument();
    expect(screen.queryByText('Fintech Nexus International')).not.toBeInTheDocument();
    expect(screen.queryByText('Pacific Heritage Life & Annuity')).not.toBeInTheDocument();
  });

  it('shows an error instead of sample data when the partner list cannot be loaded', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error('offline'));
    render(<PartnerListPage />, { wrapper: createWrapper() });

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i);
    expect(screen.queryByText('Fintech Nexus International')).not.toBeInTheDocument();
  });

  it('displays ONLY organizations with Contract Type 2 (MANAGED MODERNIZATION SERVICES)', async () => {
    vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
      if (url === '/partners') return [];
      if (url === '/projects') return [];
      if (url === '/crm/contracts?limit=100') {
        return {
          items: [
            {
              contractNumber: 'CTR-MNG-001',
              serviceMode: 'WE_CONVERT_FOR_YOU',
              contractType: 'MANAGED_CONVERSION_SOW',
              organizationId: 'org-mng-01',
            },
          ],
        };
      }
      if (url === '/admin/organizations') {
        return [
          {
            id: 'org-mng-01',
            name: 'Managed Enterprise Corp',
            domain: 'managedcorp.com',
            contactEmail: 'contact@managedcorp.com',
            serviceMode: 'WE_CONVERT_FOR_YOU',
            engagementType: 'Managed Modernization',
            status: 'ACTIVE',
          },
          {
            id: 'org-self-02',
            name: 'Self Service Organization',
            domain: 'selfservice.com',
            contactEmail: 'contact@selfservice.com',
            serviceMode: 'CUSTOMER_SELF_SERVICE',
            engagementType: 'Trial',
            status: 'ACTIVE',
          },
          {
            id: 'org-personal-03',
            name: 'Personal Workspace',
            domain: 'personal.com',
            contactEmail: 'contact@personal.com',
            serviceMode: 'CUSTOMER_SELF_SERVICE',
            engagementType: 'Trial',
            status: 'ACTIVE',
          },
        ];
      }
      return [];
    });

    render(<PartnerListPage />, { wrapper: createWrapper() });

    // Managed organization must be displayed
    expect(await screen.findByText('Managed Enterprise Corp')).toBeInTheDocument();

    // Self-service organization and Personal Workspace must NOT be displayed
    expect(screen.queryByText('Self Service Organization')).not.toBeInTheDocument();
    expect(screen.queryByText('Personal Workspace')).not.toBeInTheDocument();
  });
});
