import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LeadListPage } from '../pages/LeadListPage';
import { crmApi, LeadDto } from '../api/crm.api';

vi.mock('../api/crm.api', () => ({
  crmApi: {
    getLeads: vi.fn(),
  },
}));

vi.mock('../components/AddLeadModal', () => ({
  AddLeadModal: () => null,
}));

describe('LeadListPage Pagination Suite', () => {
  const mockLeads: LeadDto[] = Array.from({ length: 25 }, (_, i) => ({
    id: `lead-${i + 1}`,
    contactName: `Contact Person ${i + 1}`,
    company: `Company ${i + 1}`,
    email: `contact${i + 1}@example.com`,
    phone: `+849880000${String(i + 1).padStart(2, '0')}`,
    score: 80 - i,
    dealValue: 10000000 * (i + 1),
    stage: i % 2 === 0 ? 'NEW' : 'QUALIFIED',
    assignedToName: `Sales Rep ${i + 1}`,
    lastContactAt: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-10-01T00:00:00.000Z',
    source: 'WEBSITE',
  })) as unknown as LeadDto[];

  beforeEach(() => {
    vi.clearAllMocks();
    (crmApi.getLeads as any).mockResolvedValue(mockLeads);
  });

  const renderWithQuery = (ui: React.ReactElement) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it('renders paginated leads table and supports page navigation & page size change', async () => {
    renderWithQuery(<LeadListPage />);

    await waitFor(() => {
      expect(screen.getByText('Contact Person 1')).toBeInTheDocument();
    });

    // Verify pagination bar
    expect(document.body.textContent).toMatch(/Showing 1–10 of 25 leads/i);
    expect(screen.getByDisplayValue('1')).toBeInTheDocument();
    expect(screen.getByDisplayValue('10')).toBeInTheDocument();

    // Lead 1 is on page 1, Lead 11 is not
    expect(screen.getByText('Contact Person 1')).toBeInTheDocument();
    expect(screen.queryByText('Contact Person 11')).not.toBeInTheDocument();

    // Click Next
    const nextBtn = screen.getByRole('button', { name: /Next page/i });
    expect(nextBtn).not.toBeDisabled();
    fireEvent.click(nextBtn);

    // Page 2 should have Lead 11, but not Lead 1
    await waitFor(() => {
      expect(screen.getByText('Contact Person 11')).toBeInTheDocument();
      expect(screen.queryByText('Contact Person 1')).not.toBeInTheDocument();
    });

    // Change page size to 25
    const pageSizeSelect = screen.getByDisplayValue('10');
    fireEvent.change(pageSizeSelect, { target: { value: '25' } });

    // Resets to Page 1 with 25 items
    await waitFor(() => {
      expect(screen.getByText('Contact Person 1')).toBeInTheDocument();
      expect(screen.getByText('Contact Person 25')).toBeInTheDocument();
      expect(document.body.textContent).toMatch(/Showing 1–25 of 25 leads/i);
    });
  });

  it('sorts leads from newest to oldest by default and toggles sort order', async () => {
    const datedLeads: LeadDto[] = [
      {
        id: 'lead-newest',
        contactName: 'Newest Contract',
        company: 'Newest Co',
        email: 'newest@example.com',
        score: 90,
        dealValue: 50000,
        stage: 'WON',
        createdAt: '2026-11-20T10:00:00.000Z',
        source: 'CONTRACT',
      },
      {
        id: 'lead-oldest',
        contactName: 'Oldest Contract',
        company: 'Oldest Co',
        email: 'oldest@example.com',
        score: 65,
        dealValue: 10000,
        stage: 'WON',
        createdAt: '2026-11-18T10:00:00.000Z',
        source: 'CONTRACT',
      },
    ] as unknown as LeadDto[];

    (crmApi.getLeads as any).mockResolvedValue(datedLeads);

    renderWithQuery(<LeadListPage />);

    await waitFor(() => {
      expect(screen.getByText('Newest Contract')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row');
    // Row 0 is header; Row 1 should be newest, Row 2 should be oldest
    expect(rows[1]).toHaveTextContent('Newest Contract');
    expect(rows[2]).toHaveTextContent('Oldest Contract');

    const sortBtn = screen.getByRole('button', { name: /Newest to Oldest/i });
    fireEvent.click(sortBtn);
    expect(screen.getByRole('button', { name: /Score: High-to-Low/i })).toBeInTheDocument();
  });
});
