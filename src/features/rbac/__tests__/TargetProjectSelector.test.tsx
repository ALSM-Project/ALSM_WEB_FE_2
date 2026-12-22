import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TargetProjectSelector, ProjectOption } from '../components/TargetProjectSelector';
import { GrantTemporaryRoleView } from '../components/GrantTemporaryRoleView';
import { RequestTemporaryRoleView } from '../components/RequestTemporaryRoleView';
import { temporaryRolesApi } from '../api/temporary-roles.api';

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'staff-01',
      fullName: 'Conversion Staff 2',
      email: 'staff2@gmail.com',
      roles: ['CONVERSION_STAFF'],
    },
    hasPermission: () => true,
    isLoading: false,
  }),
}));

vi.mock('../api/temporary-roles.api', () => ({
  temporaryRolesApi: {
    getEligibleStaff: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'staff-01',
          fullName: 'Conversion Staff 2',
          email: 'staff2@gmail.com',
          employeeId: 'EMP-7C6617',
          department: 'Modernization Operations',
          assignedTeam: 'Operations',
          currentRoles: ['CONVERSION_STAFF'],
          accountStatus: 'ACTIVE',
          isEligible: true,
          hasActiveTemporaryRole: false,
          hasPendingRequest: false,
        },
      ],
      limit: 6,
      pagination: {
        nextCursor: null,
        previousCursor: null,
        hasNextPage: false,
        hasPreviousPage: false,
      },
      departmentOptions: ['Modernization Operations'],
      roleOptions: ['CONVERSION_STAFF'],
    }),
    getElevationCatalog: vi.fn().mockResolvedValue([]),
    grantRole: vi.fn().mockResolvedValue({ id: 'tr-1' }),
    requestRole: vi.fn().mockResolvedValue({ id: 'req-1' }),
  },
}));

const sampleProjects: ProjectOption[] = [
  {
    id: '6745aaaa1111222233330001',
    name: 'BMS',
    partnerName: 'Acme Financial Corp',
    conversionType: 'BMS_DSPF_TO_FRONTEND',
    targetFramework: 'React 19 + Tailwind CSS',
    status: 'IN_PROGRESS',
    assignedStaffId: 'staff-01',
    assignedStaffName: 'Conversion Staff 2',
    assignedTeamLeadName: 'Hoang Lead',
    screensTotal: 12,
    screensCompleted: 6,
  },
  {
    id: '6745bbbb1111222233330002',
    name: 'BMS',
    partnerName: 'Văn Tiến Organization',
    conversionType: 'COBOL_TO_JAVA',
    targetFramework: 'Spring Boot 3.3 / Java 21',
    status: 'NOT_STARTED',
    assignedStaffId: 'staff-02',
    assignedStaffName: 'Alice Staff',
    programsTotal: 8,
    programsCompleted: 0,
  },
  {
    id: '6745cccc1111222233330003',
    name: 'cobolconvert',
    partnerName: 'Legacy Core Bank',
    conversionType: 'COBOL_TO_JAVA',
    targetFramework: 'Spring Boot 3.3 / Java 17',
    status: 'COMPLETED',
    assignedStaffId: 'staff-03',
    assignedStaffName: 'Bob Engineer',
    programsTotal: 20,
    programsCompleted: 20,
  },
];

describe('TargetProjectSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays distinguishing organization, framework, assignee, and status for projects with identical names', () => {
    const onChange = vi.fn();
    render(
      <TargetProjectSelector
        projects={sampleProjects}
        value=""
        onChange={onChange}
        highlightUserId="staff-01"
        highlightUserLabel="Conversion Staff 2"
      />,
    );

    expect(screen.getByText('Project Directory (3)')).toBeInTheDocument();
    expect(screen.getAllByText('Acme Financial Corp').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Văn Tiến Organization').length).toBeGreaterThan(0);
    expect(screen.getAllByText('React 19 + Tailwind CSS').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Spring Boot 3.3 / Java 21').length).toBeGreaterThan(0);
    expect(screen.getByText('#33330001')).toBeInTheDocument();
    expect(screen.getByText('#33330002')).toBeInTheDocument();
    expect(screen.getByText('1 Assigned Project')).toBeInTheDocument();
  });

  it('filters projects by search query (organization, framework, assignee, or ID) and dropdown filters', () => {
    const onChange = vi.fn();
    render(
      <TargetProjectSelector
        projects={sampleProjects}
        value=""
        onChange={onChange}
      />,
    );

    const searchInput = screen.getByLabelText('Search target projects');
    fireEvent.change(searchInput, { target: { value: 'Văn Tiến' } });

    expect(screen.getByText('Project Directory (1)')).toBeInTheDocument();
    expect(screen.getByText('#33330002')).toBeInTheDocument();
    expect(screen.queryByText('#33330001')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '' } });
    expect(screen.getByText('Project Directory (3)')).toBeInTheDocument();

    const pipelineSelect = screen.getByLabelText('Filter projects by pipeline');
    fireEvent.change(pipelineSelect, { target: { value: 'COBOL_TO_JAVA' } });
    expect(screen.getByText('Project Directory (2)')).toBeInTheDocument();

    const statusSelect = screen.getByLabelText('Filter projects by status');
    fireEvent.change(statusSelect, { target: { value: 'COMPLETED' } });
    expect(screen.getByText('Project Directory (1)')).toBeInTheDocument();
    expect(screen.getByText('cobolconvert')).toBeInTheDocument();
  });

  it('supports quick-selecting assigned projects and clearing back to Global scope', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TargetProjectSelector
        projects={sampleProjects}
        value=""
        onChange={onChange}
        highlightUserId="staff-01"
        highlightUserLabel="your"
      />,
    );

    const quickSelectBtn = screen.getByRole('button', { name: /BMS.*React 19.*Acme Financial Corp/i });
    fireEvent.click(quickSelectBtn);
    expect(onChange).toHaveBeenCalledWith('6745aaaa1111222233330001', sampleProjects[0]);

    rerender(
      <TargetProjectSelector
        projects={sampleProjects}
        value="6745aaaa1111222233330001"
        onChange={onChange}
        highlightUserId="staff-01"
        highlightUserLabel="your"
      />,
    );

    expect(screen.getByText(/ID: 6745aaaa1111222233330001/)).toBeInTheDocument();
    expect(screen.getByText(/6\/12 screens/)).toBeInTheDocument();

    const clearBtn = screen.getByRole('button', { name: /Clear \(Use Global Scope\)/i });
    fireEvent.click(clearBtn);
    expect(onChange).toHaveBeenCalledWith('', null);
  });

  it('integrates with GrantTemporaryRoleView and sends the chosen projectId on submit', async () => {
    const onSuccess = vi.fn();
    render(
      <MemoryRouter>
        <GrantTemporaryRoleView
          onBack={vi.fn()}
          onSuccess={onSuccess}
          projectOptions={sampleProjects}
          existingUsers={[
            {
              id: 'staff-01',
              fullName: 'Conversion Staff 2',
              email: 'staff2@gmail.com',
              roles: ['CONVERSION_STAFF'],
            },
          ]}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Project Directory (3)')).toBeInTheDocument();
    });

    // Select staff member in Section 1
    const staffSelect = screen.getByLabelText(/Target Internal Staff User/i);
    fireEvent.change(staffSelect, { target: { value: 'staff-01' } });

    // Search and pick the second BMS project (Văn Tiến Organization)
    const searchInput = screen.getByLabelText('Search target projects');
    fireEvent.change(searchInput, { target: { value: 'Văn Tiến' } });
    fireEvent.click(screen.getByRole('button', { name: /^Select$/i }));

    // Confirm and submit
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Confirm and Grant Elevation/i }));

    await waitFor(() => {
      expect(temporaryRolesApi.grantRole).toHaveBeenCalledWith(
        expect.objectContaining({
          targetUserId: 'staff-01',
          projectId: '6745bbbb1111222233330002',
        }),
      );
    });
  });

  it('integrates with RequestTemporaryRoleView and displays selected framework and organization', () => {
    render(
      <MemoryRouter>
        <RequestTemporaryRoleView
          onBack={vi.fn()}
          onSuccess={vi.fn()}
          projectOptions={sampleProjects}
        />
      </MemoryRouter>,
    );

    // Quick select user's assigned project
    const quickBtn = screen.getByRole('button', { name: /BMS.*React 19.*Acme Financial Corp/i });
    fireEvent.click(quickBtn);

    expect(screen.getByDisplayValue('BMS')).toBeInTheDocument();
    expect(
      screen.getAllByText('[React 19 + Tailwind CSS] — Acme Financial Corp').length,
    ).toBeGreaterThan(0);
  });

  it('sorts projects by newest first by default, supports switching sort orders, and displays timestamps', () => {
    const datedProjects: ProjectOption[] = [
      {
        id: 'p-old',
        name: 'Alpha Old Project',
        partnerName: 'Org A',
        createdAt: '2026-01-10T08:00:00.000Z',
        lastUpdated: '2026-01-12T08:00:00.000Z',
      },
      {
        id: 'p-new',
        name: 'Zulu New Project',
        partnerName: 'Org B',
        createdAt: '2026-12-20T08:00:00.000Z',
        lastUpdated: '2026-12-20T08:00:00.000Z',
      },
    ];

    render(
      <TargetProjectSelector
        projects={datedProjects}
        value=""
        onChange={vi.fn()}
      />,
    );

    const sortSelect = screen.getByLabelText('Sort target projects') as HTMLSelectElement;
    expect(sortSelect.value).toBe('newest');

    const getRowNames = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent || '');

    expect(getRowNames()[0]).toContain('Zulu New Project');
    expect(getRowNames()[0]).toContain('20 Dec 2026');
    expect(getRowNames()[1]).toContain('Alpha Old Project');
    expect(getRowNames()[1]).toContain('10 Jan 2026');

    fireEvent.change(sortSelect, { target: { value: 'oldest' } });
    expect(getRowNames()[0]).toContain('Alpha Old Project');

    fireEvent.change(sortSelect, { target: { value: 'name' } });
    expect(getRowNames()[0]).toContain('Alpha Old Project');
  });

  it('renders full Pagination with page input jump and page size selector', () => {
    const manyProjects: ProjectOption[] = Array.from({ length: 12 }, (_, idx) => ({
      id: `proj-${String(idx + 1).padStart(2, '0')}`,
      name: `Project ${String(idx + 1).padStart(2, '0')}`,
      partnerName: 'Org Test',
      createdAt: `2026-12-${String(idx + 1).padStart(2, '0')}T00:00:00.000Z`,
    }));

    render(
      <TargetProjectSelector
        projects={manyProjects}
        value=""
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId('pagination-summary')).toHaveTextContent('Showing 1–5 of 12 projects');

    // Jump directly to page 3 via page input
    const pageInput = screen.getByLabelText('Current page number');
    fireEvent.change(pageInput, { target: { value: '3' } });
    fireEvent.keyDown(pageInput, { key: 'Enter' });

    expect(screen.getByTestId('pagination-summary')).toHaveTextContent('Showing 11–12 of 12 projects');

    // Change rows per page to 10
    const rowsSelect = screen.getByLabelText('Rows per page:');
    fireEvent.change(rowsSelect, { target: { value: '10' } });

    expect(screen.getByTestId('pagination-summary')).toHaveTextContent('Showing 1–10 of 12 projects');
  });
});
