import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProjectScopeDirectory, ProjectDirectoryItem } from '../components/ProjectScopeDirectory';
import { GrantTemporaryRoleView } from '../components/GrantTemporaryRoleView';
import { temporaryRolesApi } from '../api/temporary-roles.api';

vi.mock('../api/temporary-roles.api', () => ({
  temporaryRolesApi: {
    getEligibleStaff: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'usr-01',
          employeeId: 'EMP-001',
          fullName: 'Conversion Staff 1',
          email: 'staff1@alsm.dev',
          department: 'Conversion Operations',
          assignedTeam: 'Batch Unit',
          currentRoles: ['CONVERSION_STAFF'],
          accountStatus: 'ACTIVE',
          isEligible: true,
          ineligibilityReason: null,
          hasActiveTemporaryRole: false,
          hasPendingRequest: false,
        },
      ],
      total: 1,
      page: 1,
      limit: 8,
      totalPages: 1,
      filterOptions: { departments: ['Conversion Operations'], roles: ['CONVERSION_STAFF'] },
    }),
    getElevationCatalog: vi.fn().mockResolvedValue([
      {
        code: 'team_lead',
        displayName: 'Team Lead',
        description: 'Supervise conversion engineers',
        riskLevel: 'MEDIUM',
        permissionsPreview: ['projects.manage'],
      },
    ]),
    grantRole: vi.fn().mockResolvedValue({
      id: 'grant-1',
      role: 'team_lead',
      expiresAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
    }),
  },
}));

const sampleProjects: ProjectDirectoryItem[] = [
  {
    id: '6b1125a91e4981eb3cc57ce2',
    name: 'cobo',
    partnerName: 'Alpha Bank',
    targetFramework: 'Spring Boot',
    status: 'IN_PROGRESS',
  },
  {
    id: '6b1125a91e4981eb3cc57cf9',
    name: 'cobo',
    partnerName: 'Beta Credit',
    targetFramework: 'Spring Boot',
    status: 'COMPLETED',
  },
  {
    id: '6b1125a91e4981eb3cc57d01',
    name: 'BMS Portal',
    partnerName: 'Gamma Retail',
    targetFramework: 'React',
    status: 'ACTIVE',
  },
  {
    id: '6b1125a91e4981eb3cc57d02',
    name: 'cobolconvert',
    partnerName: 'Delta Insurance',
    targetFramework: 'Spring Boot',
    status: 'PENDING',
  },
  {
    id: '6b1125a91e4981eb3cc57d03',
    name: 'DSPF Screens',
    partnerName: 'Epsilon Logistics',
    targetFramework: 'React',
    status: 'IN_PROGRESS',
  },
  {
    id: '6b1125a91e4981eb3cc57d04',
    name: 'Legacy Ledger',
    partnerName: 'Zeta Corp',
    targetFramework: 'Spring Boot',
    status: 'COMPLETED',
  },
];

describe('ProjectScopeDirectory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders directory table with disambiguated metadata, filters, and pagination', () => {
    const onSelect = vi.fn();
    render(
      <ProjectScopeDirectory
        projects={sampleProjects}
        selectedProjectId=""
        onSelectProject={onSelect}
        pageSize={5}
      />
    );

    expect(screen.getByText('Global / Not tied to a specific project')).toBeInTheDocument();
    expect(screen.getByText('Target Project Directory (6)')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Current page number' })).toHaveValue('1');
    // Duplicate project names are distinguishable by ID and partner
    expect(screen.getByText('Alpha Bank')).toBeInTheDocument();
    expect(screen.getByText('Beta Credit')).toBeInTheDocument();
    expect(screen.getByText(/3cc57ce2/)).toBeInTheDocument();
    expect(screen.getByText(/3cc57cf9/)).toBeInTheDocument();

    // Navigate to page 2
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('textbox', { name: 'Current page number' })).toHaveValue('2');
    expect(screen.getByText('Legacy Ledger')).toBeInTheDocument();

    // Filter by search resets page to 1 and finds Beta Credit's cobo project
    const searchInput = screen.getByLabelText('Search projects');
    fireEvent.change(searchInput, { target: { value: 'Beta Credit' } });
    expect(screen.getByText('Target Project Directory (1)')).toBeInTheDocument();
    expect(screen.queryByText('Alpha Bank')).not.toBeInTheDocument();

    // Click row to select
    fireEvent.click(screen.getByText('Beta Credit'));
    expect(onSelect).toHaveBeenCalledWith('6b1125a91e4981eb3cc57cf9');
  });

  it('supports target stack and status filtering, reset filters, and returning to Global scope', () => {
    const onSelect = vi.fn();
    render(
      <ProjectScopeDirectory
        projects={sampleProjects}
        selectedProjectId="6b1125a91e4981eb3cc57d01"
        onSelectProject={onSelect}
      />
    );

    // Filter by React stack
    fireEvent.change(screen.getByLabelText('Filter projects by target stack'), {
      target: { value: 'React' },
    });
    expect(screen.getByText('Target Project Directory (2)')).toBeInTheDocument();

    // Filter by non-matching status -> empty state with Reset Filters
    fireEvent.change(screen.getByLabelText('Filter projects by status'), {
      target: { value: 'COMPLETED' },
    });
    expect(screen.getByText('No projects match the selected criteria.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));
    expect(screen.getByText('Target Project Directory (6)')).toBeInTheDocument();

    // Switch back to Global scope via banner button
    fireEvent.click(screen.getByRole('button', { name: /Use Global Scope/i }));
    expect(onSelect).toHaveBeenCalledWith('');
  });

  it('submits selected projectId from ProjectScopeDirectory in GrantTemporaryRoleView', async () => {
    const onSuccess = vi.fn();
    render(
      <GrantTemporaryRoleView
        onBack={vi.fn()}
        onSuccess={onSuccess}
        projectOptions={sampleProjects}
        existingUsers={[
          {
            id: 'usr-01',
            fullName: 'Conversion Staff 1',
            email: 'staff1@alsm.dev',
            roles: ['CONVERSION_STAFF'],
          },
        ]}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Conversion Staff 1')).toBeInTheDocument();
    });

    // Select staff member in Section 1
    fireEvent.click(screen.getByText('Conversion Staff 1'));

    // Filter and select a specific project in Section 2 TargetProjectSelector
    fireEvent.change(screen.getByLabelText('Search target projects'), {
      target: { value: 'BMS Portal' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Select$/i }));

    // Confirm and submit
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Confirm and Grant Elevation/i }));

    await waitFor(() => {
      expect(temporaryRolesApi.grantRole).toHaveBeenCalledWith(
        expect.objectContaining({
          targetUserId: 'usr-01',
          projectId: '6b1125a91e4981eb3cc57d01',
        })
      );
    });
  });
});
