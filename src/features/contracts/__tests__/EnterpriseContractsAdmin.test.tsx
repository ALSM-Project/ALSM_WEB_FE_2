import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CreateContractWizardPage } from '../pages/CreateContractWizardPage';
import { ContractDetailPage } from '../pages/ContractDetailPage';
import { contractsApi } from '../api/contracts.api';

vi.mock('../api/contracts.api', () => ({
  contractsApi: {
    getSelectableCustomers: vi.fn(),
    getTemplatesAndClauses: vi.fn(),
    createContract: vi.fn(),
    submitForReview: vi.fn(),
    getContractById: vi.fn(),
    signContract: vi.fn(),
    reviewContract: vi.fn(),
    activateContract: vi.fn(),
    amendContract: vi.fn(),
    sendToCustomer: vi.fn(),
    getPdf: vi.fn(async () => new Blob([], { type: 'application/pdf' })),
  },
}));

const auth = vi.hoisted(() => ({ isPlatformAdmin: false }));
vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'staff-1', isPlatformAdmin: auth.isPlatformAdmin }, isLoading: false }),
}));

describe('ALSM Web 2 Enterprise Contract Management (CRM & Sales)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.clearAllMocks();
    auth.isPlatformAdmin = false;
    vi.mocked(contractsApi.getSelectableCustomers).mockImplementation(async ({ leadId } = {}) => ({
      recommendedOrganizationId: leadId === 'lead-fpt-01' ? 'org-fpt-01' : undefined,
      organizations: [
        {
          id: 'org-fpt-01',
          name: 'FPT Software Corp',
          taxId: '0101234567',
          businessAddress: 'Duy Tan, Cau Giay, Hanoi',
          representativeName: 'Nguyen Van A',
          representativeTitle: 'Technology Director',
          contactEmail: 'contact@fpt.com',
        },
      ],
      leads: [
        {
          id: 'lead-fpt-01',
          company: 'fpt software',
          organizationId: 'crm-scoped-tenant',
          taxId: '0101234567',
          address: 'Duy Tan, Cau Giay, Hanoi',
          contactName: 'Cuong Nguyen',
          contactTitle: 'Technology Director',
          email: 'cuong@fpt.com',
          phone: '+8498888888',
          estimatedValue: 85000000,
        },
      ],
    }));

    (contractsApi.getTemplatesAndClauses as any).mockResolvedValue({
      templates: [{ id: 'tmpl-1', name: 'Standard SOW' }],
      clauses: [
        {
          category: 'IP_OWNERSHIP',
          title: 'Customer Intellectual Property Retention',
          description: 'Customer retains 100% intellectual property ownership of legacy source and converted code.',
        },
      ],
    });
  });

  it('renders the CreateContractWizardPage and continues after the lead fills the customer fields', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?leadId=lead-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Step 1: Select Enterprise Customer & Legal Entity/i)).toBeInTheDocument();
    });

    expect(screen.getByText('Select Customer')).toBeInTheDocument();
    expect(screen.getByText('Contract Type')).toBeInTheDocument();
    expect(screen.getByText('Configure Services')).toBeInTheDocument();
    expect(screen.getByText('Commercial Terms')).toBeInTheDocument();
    expect(screen.getByText('Legal Clauses')).toBeInTheDocument();
    expect(screen.getByText('Generate Draft')).toBeInTheDocument();

    await screen.findByDisplayValue('fpt software');
    expect(screen.getByRole('combobox', { name: /organization tenant/i })).toHaveValue('org-fpt-01');
    expect(screen.getByRole('combobox', { name: /prefill from crm sales lead/i })).toHaveValue('lead-fpt-01');
    expect(contractsApi.getSelectableCustomers).toHaveBeenCalledWith(expect.objectContaining({ leadId: 'lead-fpt-01' }));
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    await waitFor(() => {
      expect(screen.getByText(/Step 2: Choose Service Track & Contract Category/i)).toBeInTheDocument();
    });
  });

  it('returns to Step 1 when the selected organization becomes unavailable during submission', async () => {
    vi.mocked(contractsApi.createContract).mockRejectedValueOnce({
      response: { data: { code: 'CONTRACT_ORGANIZATION_NOT_FOUND', message: 'A scheduled contract requires an existing organization.' } },
    });
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?orgId=org-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByDisplayValue('FPT Software Corp');
    for (let step = 1; step < 7; step += 1) fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as Draft' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The selected organization is unavailable.');
    expect(screen.getByRole('combobox', { name: /organization tenant/i })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: /^legal representative/i })).toHaveValue('Nguyen Van A');
  });

  it('stays on Step 1 until an organization and required legal information are supplied', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?orgId=org-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByDisplayValue('FPT Software Corp');
    const organization = screen.getByRole('combobox', { name: /organization tenant/i });
    const representative = screen.getByRole('textbox', { name: /^legal representative/i });
    const email = screen.getByRole('textbox', { name: /signatory email/i });
    const next = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    fireEvent.change(organization, { target: { value: '' } });
    next();
    expect(organization).toHaveAccessibleDescription('Select an existing organization.');
    fireEvent.change(organization, { target: { value: 'org-fpt-01' } });
    fireEvent.change(representative, { target: { value: '  ' } });
    fireEvent.change(email, { target: { value: 'invalid' } });
    next();
    expect(screen.getByRole('heading', { name: /Step 1:/i })).toBeInTheDocument();
    expect(representative).toHaveAccessibleDescription('Enter the full legal representative name.');
    expect(email).toHaveAccessibleDescription('Enter a valid signatory email.');

    fireEvent.change(representative, { target: { value: 'Nguyen Van A' } });
    fireEvent.change(email, { target: { value: 'contact@fpt.com' } });
    next();
    expect(screen.getByRole('heading', { name: /Step 2:/i })).toBeInTheDocument();
  });

  it.each([
    ['SELF_SERVICE_CONVERSION', 'SELF_SERVICE_SUBSCRIPTION', 'Platform-Based Modernization'],
    ['WE_CONVERT_FOR_YOU', 'MANAGED_CONVERSION_SOW', 'Managed Modernization Services'],
  ])('keeps both contract selectors in sync and saves the correct type for %s', async (mode, type, trackLabel) => {
    (contractsApi.createContract as any).mockResolvedValue({ id: 'contract-type-test' });
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?orgId=org-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
          <Route path="/sales/contracts/:id" element={<p>Draft created</p>} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByDisplayValue('FPT Software Corp');
    const next = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    next();

    const dropdown = screen.getByRole('combobox', { name: 'Contract Type' });
    expect(within(dropdown).getAllByRole('option').map(option => option.textContent)).toEqual([
      'Platform-Based Modernization Agreement', 'Managed Conversion SOW',
    ]);
    fireEvent.click(screen.getByText('Platform-Based Modernization', { exact: true }));
    expect(dropdown).toHaveValue('SELF_SERVICE_CONVERSION');
    fireEvent.click(screen.getByText('Managed Modernization Services', { exact: true }));
    expect(dropdown).toHaveValue('WE_CONVERT_FOR_YOU');
    fireEvent.change(dropdown, { target: { value: mode } });
    expect(within(screen.getByText(trackLabel, { exact: true }).parentElement!).getByText('Selected')).toBeInTheDocument();

    for (let index = 0; index < 5; index += 1) next();
    fireEvent.click(screen.getByRole('button', { name: 'Save as Draft' }));
    await screen.findByText('Draft created');
    expect(contractsApi.createContract).toHaveBeenCalledWith(expect.objectContaining({ serviceMode: mode, contractType: type }));
  });

  it('limits fixed payment dates to the current contract term and accepts both boundaries', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?leadId=lead-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByText(/Step 1: Select Enterprise Customer & Legal Entity/i);
    await screen.findByDisplayValue('fpt software');
    const next = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    next();
    fireEvent.change(screen.getByLabelText(/effective start date/i), { target: { value: '2026-12-12' } });
    fireEvent.change(screen.getByLabelText(/expiration.*end date/i), { target: { value: '2027-01-12' } });
    next();
    next();
    fireEvent.change(screen.getByLabelText(/payment mode/i), { target: { value: 'INSTALLMENT' } });
    fireEvent.click(screen.getByRole('button', { name: /add payment stage/i }));
    const stageNames = screen.getAllByRole('textbox', { name: 'Stage name' });
    fireEvent.change(stageNames[1], { target: { value: 'Second payment' } });
    fireEvent.change(stageNames[2], { target: { value: 'Final payment' } });
    const percentages = screen.getAllByLabelText(/^percentage \(%\)$/i);
    ['40', '30', '30'].forEach((value, index) => fireEvent.change(percentages[index], { target: { value } }));
    const [secondDueDate, finalDueDate] = screen.getAllByLabelText(/^due date$/i);
    for (const dueDate of [secondDueDate, finalDueDate]) {
      expect(dueDate).toHaveAttribute('min', '2026-12-12');
      expect(dueDate).toHaveAttribute('max', '2027-01-12');
      expect(dueDate).toHaveAccessibleDescription(/Due date range.*12 Dec 2026.*12 Jan 2027/);
    }

    fireEvent.change(secondDueDate, { target: { value: '2026-12-11' } });
    fireEvent.change(finalDueDate, { target: { value: '2027-01-13' } });
    next();
    expect(screen.getByText(/Stage 2: choose a due date between/i)).toBeInTheDocument();
    expect(secondDueDate).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(secondDueDate, { target: { value: '2026-12-12' } });
    next();
    expect(screen.getByText(/Stage 3: choose a due date between/i)).toBeInTheDocument();
    fireEvent.change(finalDueDate, { target: { value: '2027-01-12' } });
    next();
    expect(screen.getByText(/Step 5: Approved Legal Clauses/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Contract Type', { exact: true }));
    fireEvent.change(screen.getByLabelText(/expiration.*end date/i), { target: { value: '2027-01-11' } });
    next();
    next();
    expect(screen.getAllByLabelText(/^due date$/i)[1]).toHaveAttribute('max', '2027-01-11');
    next();
    expect(screen.getByText(/Stage 3: choose a due date between 2026-12-12 and 2027-01-11/i)).toBeInTheDocument();
  });

  it('flags blank stage names on Step 4 before continuing', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?orgId=org-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByDisplayValue('FPT Software Corp');
    const next = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    next();
    next();
    next();
    fireEvent.change(screen.getByLabelText(/payment mode/i), { target: { value: 'INSTALLMENT' } });
    fireEvent.click(screen.getByRole('button', { name: /add payment stage/i }));
    const percentages = screen.getAllByLabelText(/^percentage \(%\)$/i);
    ['40', '30', '30'].forEach((value, index) => fireEvent.change(percentages[index], { target: { value } }));
    const dueDates = screen.getAllByLabelText(/^due date$/i);
    fireEvent.change(dueDates[0], { target: { value: dueDates[0].getAttribute('min') } });
    fireEvent.change(dueDates[1], { target: { value: dueDates[1].getAttribute('max') } });

    const [initialName, secondName, finalName] = screen.getAllByRole('textbox', { name: 'Stage name' });
    fireEvent.change(secondName, { target: { value: '   ' } });
    fireEvent.blur(secondName);
    expect(secondName).toHaveAccessibleDescription('Enter a stage name.');
    expect(finalName).toHaveAttribute('aria-invalid', 'false');
    next();
    expect(screen.getByText('Stage 2: Enter a stage name.')).toBeInTheDocument();
    expect(initialName).toHaveAttribute('aria-invalid', 'false');
    expect(finalName).toHaveAccessibleDescription('Enter a stage name.');
    expect(contractsApi.createContract).not.toHaveBeenCalled();

    fireEvent.change(secondName, { target: { value: 'Second payment' } });
    next();
    expect(screen.getByText('Stage 3: Enter a stage name.')).toBeInTheDocument();
    fireEvent.change(finalName, { target: { value: 'Final payment' } });
    next();
    expect(screen.getByText(/Step 5: Approved Legal Clauses/i)).toBeInTheDocument();
  });

  it('renders 14-section ContractDetailPage with tabs and action buttons', async () => {
    (contractsApi.getContractById as any).mockResolvedValue({
      id: 'ctr-123',
      contractNumber: 'ALSM-CTR-2026-0001',
      title: 'Enterprise Modernization Agreement - FPT',
      serviceMode: 'WE_CONVERT_FOR_YOU',
      contractType: 'MANAGED_CONVERSION_SOW',
      status: 'SIGNED',
      lifecycleStatus: 'SIGNED',
      totalValue: 750000000,
      currency: 'VND',
      effectiveDate: '2026-11-05',
      endDate: '2027-11-05',
      customer: {
        companyName: 'FPT Software Corp',
        taxId: '0101234567',
        businessAddress: 'Duy Tan, Cau Giay, Hanoi',
        representativeName: 'Nguyen Van A',
        representativeTitle: 'Technology Director',
        contactEmail: 'contact@fpt.com',
      },
      commercialTerms: {
        subtotal: 750000000,
        discountPercent: 0,
        discountAmount: 0,
        vatRate: 10,
        vatAmount: 75000000,
        totalValue: 825000000,
        currency: 'VND',
        paymentStructure: 'MILESTONE_BASED',
      },
      signingProcess: {
        providerSigningStatus: 'SIGNED',
        customerSigningStatus: 'SIGNED',
        alsmSigner: {
          name: 'ALSM CEO',
          title: 'CEO',
          email: 'ceo@alsm.io',
          signedAt: '2026-11-05T00:00:00Z',
          signatureHash: 'hash-123',
        },
        customerSigner: {
          name: 'Nguyen Van A',
          title: 'Director',
          email: 'contact@fpt.com',
          signedAt: '2026-11-05T00:00:00Z',
          signatureHash: 'hash-456',
        },
      },
      clauses: [],
      milestones: [],
      paymentSchedule: [],
      amendments: [],
      auditTrail: [],
      createdAt: '2026-11-05T00:00:00Z',
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/sales/contracts/ctr-123']}>
          <Routes>
            <Route path="/sales/contracts/:id" element={<ContractDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('ALSM-CTR-2026-0001').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Overview & Parties')).toBeInTheDocument();
    expect(screen.getByText('Service Scope & SLA')).toBeInTheDocument();
    expect(screen.getByText('Commercial & Payment')).toBeInTheDocument();
    expect(screen.getByText('Legal Clauses')).toBeInTheDocument();
    expect(screen.getByText('Document Preview')).toBeInTheDocument();
    expect(screen.getByText('E-Signing & Evidence')).toBeInTheDocument();
    expect(screen.getByText('Milestones & Handover')).toBeInTheDocument();
    expect(screen.getByText('Amendments & Audit')).toBeInTheDocument();

    const createObjectURL = vi.fn(() => 'blob:fixture-contract');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: /pdf contract/i }));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    expect(contractsApi.getPdf).toHaveBeenCalledWith('ctr-123', true);
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:fixture-contract'), { timeout: 2500 });
  });

  it('lets a Platform Admin approve and send a contract still in review', async () => {
    auth.isPlatformAdmin = true;
    const inReview = {
      id: 'ctr-9',
      contractNumber: 'ALSM-CTR-2026-0009',
      title: 'Agreement',
      status: 'DRAFT',
      lifecycleStatus: 'INTERNAL_REVIEW',
      totalValue: 110000,
      currency: 'VND',
      customer: { companyName: 'Hoang Workspace', contactEmail: 'buyer@customer.vn' },
      signingProcess: { providerSigningStatus: 'SIGNED', customerSigningStatus: 'PENDING' },
      clauses: [],
      milestones: [],
      paymentSchedule: [],
      amendments: [],
      auditTrail: [],
      createdAt: '2026-12-12T00:00:00Z',
    };
    (contractsApi.getContractById as any)
      .mockResolvedValueOnce(inReview)
      .mockResolvedValue({ ...inReview, lifecycleStatus: 'SENT_TO_CUSTOMER' });
    (contractsApi.reviewContract as any).mockResolvedValue({ ...inReview, lifecycleStatus: 'READY_FOR_SIGNATURE' });
    (contractsApi.sendToCustomer as any).mockResolvedValue({ success: true, signingLink: '/contracts/ctr-9' });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/sales/contracts/ctr-9']}>
          <Routes>
            <Route path="/sales/contracts/:id" element={<ContractDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /approve & send to customer/i }));

    await waitFor(() => expect(contractsApi.sendToCustomer).toHaveBeenCalledWith('ctr-9'));
    expect(contractsApi.reviewContract).toHaveBeenCalledWith('ctr-9', 'APPROVE', expect.any(String));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /approve & send to customer/i })).not.toBeInTheDocument(),
    );
  });

  it('keeps only Contract signed and Fixed due date options and syncs Required for activation', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?orgId=org-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByDisplayValue('FPT Software Corp');
    const next = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    next();
    next();
    next();
    fireEvent.change(screen.getByLabelText(/payment mode/i), { target: { value: 'INSTALLMENT' } });

    const conditions = screen.getAllByLabelText(/payment condition/i);
    expect(within(conditions[1]).getAllByRole('option').map(o => o.textContent)).toEqual([
      'Contract signed',
      'Fixed due date',
    ]);

    const activationBoxes = screen.getAllByLabelText(/required for activation/i);
    expect(activationBoxes[0]).toBeChecked();
    expect(activationBoxes[1]).not.toBeChecked();

    fireEvent.change(conditions[1], { target: { value: 'SIGNED' } });
    expect(activationBoxes[1]).toBeChecked();

    fireEvent.change(conditions[1], { target: { value: 'FIXED_DATE' } });
    expect(activationBoxes[1]).not.toBeChecked();
  });

  it('locks customer legal profile fields as read-only when the organization has a saved legal profile', async () => {
    vi.mocked(contractsApi.getSelectableCustomers).mockResolvedValueOnce({
      recommendedOrganizationId: 'org-locked-01',
      organizations: [
        {
          id: 'org-locked-01',
          name: "Cuong's Workspace",
          legalCompanyName: 'Cong ty TNHH Mot Thanh Vien',
          hasSavedLegalProfile: true,
          taxId: '1234567890',
          businessAddress: 'Cty TNHH 1TV',
          representativeName: 'Nguyen Xuan Cuong',
          representativeTitle: 'Authorized Signatory / Director',
          contactEmail: 'cuong@fpt.edu.vn',
          contactPhone: '0336810459',
        },
      ],
      leads: [
        {
          id: 'lead-locked-01',
          company: 'Client Workspace',
          contactName: 'cuongnxde180042',
          contactEmail: 'cuong@fpt.edu.vn',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?leadId=lead-locked-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByDisplayValue('Cong ty TNHH Mot Thanh Vien');
    expect(screen.getByText('Locked from Customer Legal Profile')).toBeInTheDocument();

    const companyInput = screen.getByRole('textbox', { name: /customer legal name/i });
    const taxInput = screen.getByRole('textbox', { name: /enterprise tax code/i });
    const repInput = screen.getByRole('textbox', { name: /^legal representative/i });

    expect(companyInput).toHaveAttribute('readonly');
    expect(taxInput).toHaveAttribute('readonly');
    expect(taxInput).toHaveValue('1234567890');
    expect(repInput).toHaveAttribute('readonly');

    fireEvent.change(companyInput, { target: { value: 'Edited Name' } });
    fireEvent.change(taxInput, { target: { value: '9999999999' } });
    expect(companyInput).toHaveValue('Cong ty TNHH Mot Thanh Vien');
    expect(taxInput).toHaveValue('1234567890');
  });

  it('validates reminder days before due date on Step 4', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/contracts/new?orgId=org-fpt-01']}>
        <Routes>
          <Route path="/sales/contracts/new" element={<CreateContractWizardPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByDisplayValue('FPT Software Corp');
    const next = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    next();
    next();
    next();

    const reminderInput = screen.getByLabelText(/reminder days before due date/i);
    fireEvent.change(reminderInput, { target: { value: '7, abc' } });
    next();
    expect(screen.getByText(/Reminder days before due date must be whole numbers between 0 and 365\./i)).toBeInTheDocument();

    fireEvent.change(reminderInput, { target: { value: '7, 3, 0' } });
    next();
    expect(screen.getByText(/Step 5: Approved Legal Clauses/i)).toBeInTheDocument();
  });
});
