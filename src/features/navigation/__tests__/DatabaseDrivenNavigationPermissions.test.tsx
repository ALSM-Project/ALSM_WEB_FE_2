import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationProvider, useNavigationContext } from '@/context/NavigationContext';
import { OrganizationsPage } from '@/features/admin/pages/OrganizationsPage';
import { PartnerProjectsPage } from '@/features/partners/pages/staff/PartnerProjectsPage';
import { SupportViewProvider } from '@/features/admin/context/SupportViewContext';
import { adminApi } from '@/features/admin/api/admin.api';
import { partnersApi } from '@/features/partners/api/partners.api';
import { tokenStore } from '@/services/api/tokenStore';

// Mock admin and partner APIs
vi.mock('@/features/admin/api/admin.api', () => ({
  adminApi: {
    getOrganizations: vi.fn(),
    getEngagementTypes: vi.fn(),
  },
}));

vi.mock('@/features/partners/api/partners.api', () => ({
  partnersApi: {
    getProjects: vi.fn(),
    getPartners: vi.fn(),
  },
}));

// Test Consumer to inspect filtered sidebar items
const NavInspector: React.FC = () => {
  const { sidebarNav } = useNavigationContext();
  return (
    <div data-testid="nav-inspector">
      {sidebarNav.map((group) => (
        <div key={group.id} data-testid={`group-${group.id}`} data-route={group.path}>
          <span data-testid={`label-${group.id}`}>{group.label}</span>
          {group.children?.map((child) => (
            <div key={child.id} data-testid={`child-${child.id}`} data-route={child.path}>
              {child.label}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

const setupTestContext = (
  permissions: string[],
  isPlatformAdmin: boolean = false,
  roles: string[] = [],
  navNodes?: unknown[],
) => {
  tokenStore.setTokens({ accessToken: 'test-access-token', refreshToken: 'test-refresh-token' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  queryClient.setQueryData(['currentUser'], {
    id: 'test-user',
    email: 'user@alsm.io',
    isPlatformAdmin,
    isActive: true,
    roles,
    effectivePermissions: permissions,
  });

  // Provide mock backendNavNodes that mirror the seeded database items
  queryClient.setQueryData(['navigation', 'WEB_2'], navNodes ?? [
    {
      id: 'web2_group_dashboard',
      key: 'group.dashboard',
      label: 'Dashboard',
      icon: 'LayoutDashboard',
      order: 1,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_dashboard',
          key: 'dashboard.overview',
          label: 'Dashboard',
          icon: 'LayoutDashboard',
          route: '/',
          order: 1,
          visibility: true,
          requiredPermissions: [],
        },
      ],
    },
    {
      id: 'web2_group_commercial',
      key: 'group.commercial',
      label: 'CRM & Sales',
      icon: 'Zap',
      order: 4,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_leads',
          key: 'commercial.leads',
          label: 'Leads (CRM)',
          icon: 'Users',
          route: '/sales/leads',
          order: 1,
          visibility: true,
          requiredPermissions: ['sales.leads.view'],
        },
        {
          id: 'web2_sales_reports',
          key: 'commercial.reports',
          label: 'Sales Reports',
          icon: 'BarChart3',
          route: '/sales/reports',
          order: 3,
          visibility: true,
          requiredPermissions: ['sales.reports.view'],
        },
        {
          id: 'web2_sales_team_perf',
          key: 'commercial.team_perf',
          label: 'Team Performance',
          icon: 'TrendingUp',
          route: '/reports/team-performance',
          order: 4,
          visibility: true,
          requiredPermissions: ['sales.team-performance.view'],
        },
        {
          id: 'web2_discounts',
          key: 'commercial.discounts',
          label: 'Discount Approvals',
          icon: 'FileCheck',
          route: '/sales/discounts',
          order: 5,
          visibility: true,
          requiredPermissions: ['sales.discounts.view'],
        },
      ],
    },
    {
      id: 'web2_group_partners',
      key: 'group.partners',
      label: 'Partner Management',
      icon: 'Building2',
      order: 2,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_partner_list',
          key: 'partner.directory',
          label: 'Partner Directory',
          icon: 'Building2',
          route: '/partners',
          order: 1,
          visibility: true,
          requiredPermissions: ['partner.view'],
        },
        {
          id: 'web2_partner_projects',
          key: 'partner.projects',
          label: 'Partner Projects',
          icon: 'FolderKanban',
          route: '/partners/projects',
          order: 2,
          visibility: true,
          requiredPermissions: ['partner.view'],
        },
        {
          id: 'web2_demo_projects',
          key: 'projects.demo',
          label: 'Demo Projects',
          icon: 'Sparkles',
          route: '/partners/projects?scope=demo',
          order: 3,
          visibility: true,
          requiredPermissions: ['projects.demo.view'],
        },
      ],
    },
    {
      id: 'web2_group_operations',
      key: 'group.operations',
      label: 'Operations',
      icon: 'Activity',
      order: 3,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_conversion_queue',
          key: 'operations.queue',
          label: 'Conversion Queue',
          icon: 'Activity',
          route: '/queue',
          order: 1,
          visibility: true,
          requiredPermissions: ['conversions.queue.view'],
        },
      ],
    },
    {
      id: 'web2_group_support',
      key: 'group.support',
      label: 'Customer Support',
      icon: 'Headphones',
      order: 4,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_support_org_access',
          key: 'support.org_access',
          label: 'Organisation Access',
          icon: 'Building2',
          route: '/admin/organizations',
          order: 1,
          visibility: true,
          requiredPermissions: ['organizations.impersonate'],
        },
        {
          id: 'web2_support_troubleshooting',
          key: 'support.troubleshooting',
          label: 'Conversion Support',
          icon: 'Wrench',
          route: '/queue?tab=troubleshoot',
          order: 2,
          visibility: true,
          requiredPermissions: ['conversions.troubleshoot.view'],
        },
      ],
    },
    {
      id: 'web2_group_team_lead',
      key: 'group.team_lead',
      label: 'Team Lead',
      icon: 'Users',
      order: 6,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_tl_projects',
          key: 'team_lead.projects',
          label: 'Employee Allocation',
          icon: 'Users',
          route: '/team-lead/projects',
          order: 1,
          visibility: true,
          requiredPermissions: ['teams.manage'],
        },
      ],
    },
    {
      id: 'web2_group_administration',
      key: 'group.administration',
      label: 'Administration',
      icon: 'Settings2',
      order: 7,
      visibility: true,
      requiredPermissions: [],
      children: [
        {
          id: 'web2_admin_projects',
          key: 'admin.projects',
          label: 'Team Lead Assignment',
          icon: 'FolderKanban',
          route: '/admin/projects',
          order: 1,
          visibility: true,
          requiredPermissions: ['admin.manage'],
        },
      ],
    },
  ]);

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <NavigationProvider>
          {children}
        </NavigationProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('Database-Driven Navigation & Role-Based Permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(adminApi.getOrganizations).mockResolvedValue([
      {
        id: 'org-test',
        name: 'Test Partner Org',
        domain: 'test.io',
        contactEmail: 'partner@test.io',
        type: 'ENTERPRISE',
        status: 'ACTIVE',
        engagementType: 'ENTERPRISE_T1',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.mocked(adminApi.getEngagementTypes).mockResolvedValue([]);
    vi.mocked(partnersApi.getProjects).mockResolvedValue([]);
    vi.mocked(partnersApi.getPartners).mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Customer Support, Operations, and Demo Projects with the isolated Support route for INTERNAL_SUPPORT', () => {
    const supportPermissions = [
      'conversions.queue.view',
      'conversions.troubleshoot.view',
      'conversions.mapping.validate',
      'conversions.support_patch.apply',
      'organizations.impersonate',
      'projects.demo.view',
      'projects.demo.create',
      'partner.view',
    ];

    render(<NavInspector />, {
      wrapper: setupTestContext(supportPermissions, false, ['INTERNAL_SUPPORT']),
    });

    // Staff navigation retains the incoming group hierarchy and the isolated Support link.
    expect(screen.getByTestId('group-web2_group_support')).toBeInTheDocument();
    expect(screen.getByText('Organisation Access')).toBeInTheDocument();
    expect(screen.getByTestId('child-web2_support_org_access')).toHaveAttribute('data-route', '/support');
    expect(screen.getByText('Conversion Support')).toBeInTheDocument();

    expect(screen.getByTestId('group-web2_group_operations')).toBeInTheDocument();
    expect(screen.getByText('Conversion Queue')).toBeInTheDocument();

    // Demo Projects should be visible under Partner Management
    expect(screen.getByText('Demo Projects')).toBeInTheDocument();

    // Administration group has no allowed children for INTERNAL_SUPPORT and MUST be pruned
    expect(screen.queryByTestId('group-web2_group_administration')).not.toBeInTheDocument();
  });

  it('prunes Customer Support and Administration groups for CONVERSION_STAFF', () => {
    const staffPermissions = [
      'conversions.execute',
      'partner.view',
    ];

    render(<NavInspector />, {
      wrapper: setupTestContext(staffPermissions),
    });

    // Customer Support should be pruned because all children are unauthorized
    expect(screen.queryByTestId('group-web2_group_support')).not.toBeInTheDocument();
    expect(screen.queryByText('Customer Support')).not.toBeInTheDocument();

    // Administration should be pruned
    expect(screen.queryByTestId('group-web2_group_administration')).not.toBeInTheDocument();

    // Operations should be pruned (no conversions.queue.view)
    expect(screen.queryByTestId('group-web2_group_operations')).not.toBeInTheDocument();

    // Partner Directory & Projects should remain visible
    expect(screen.getByText('Partner Directory')).toBeInTheDocument();
    expect(screen.getByText('Partner Projects')).toBeInTheDocument();

    // Demo Projects should NOT be visible
    expect(screen.queryByText('Demo Projects')).not.toBeInTheDocument();
  });

  it('renders all groups and authorized children when user is Platform Admin', () => {
    render(<NavInspector />, {
      wrapper: setupTestContext([], true),
    });

    expect(screen.getByTestId('group-web2_group_support')).toBeInTheDocument();
    expect(screen.getByTestId('group-web2_group_operations')).toBeInTheDocument();
    expect(screen.getByTestId('group-web2_group_administration')).toBeInTheDocument();
    expect(screen.getByTestId('group-web2_group_commercial')).toBeInTheDocument();
    expect(screen.getByText('Demo Projects')).toBeInTheDocument();
    // Not in the menu data, so it must not be injected by the client
    expect(screen.queryByText('Quality Review')).not.toBeInTheDocument();
  });

  it('shows exactly the Menu Builder items: deleted ones stay gone and stored ones are not hidden', () => {
    const page = (id: string, label: string, route: string, order: number) => ({
      id, key: id, label, icon: 'Folder', route, order, visibility: true, requiredPermissions: [],
    });
    const group = (id: string, label: string, order: number, children: unknown[]) => ({
      id, key: id, label, icon: 'Folder', route: null, order, visibility: true, requiredPermissions: [], children,
    });

    render(<NavInspector />, {
      wrapper: setupTestContext([], true, [], [
        group('web2_group_team_lead', 'Team Lead', 1, [
          page('web2_tl_projects', 'Employee Allocation', '/team-lead/projects', 1),
          page('web2_tl_members', 'Team Members', '/admin/users', 2),
        ]),
        group('web2_group_administration', 'Administration', 2, [
          page('web2_admin_bank_accounts', 'Bank Accounts', '/admin/bank-accounts', 1),
        ]),
        group('web2_group_partners', 'Partner Management', 3, [
          page('web2_partner_list', 'Partner Directory', '/partners', 1),
        ]),
      ]),
    });

    const shown = Array.from(
      screen.getByTestId('nav-inspector').querySelectorAll('[data-testid^="label-"], [data-testid^="child-"]'),
    ).map((el) => el.textContent);
    expect(shown).toEqual([
      'Team Lead', 'Employee Allocation', 'Team Members',
      'Administration', 'Bank Accounts',
      'Partner Management', 'Partner Directory',
    ]);
  });

  it('does not invent default groups when the menu is empty', () => {
    render(<NavInspector />, { wrapper: setupTestContext([], true, [], []) });
    expect(screen.getByTestId('nav-inspector')).toBeEmptyDOMElement();
  });

  it('renders the CRM & Sales group for SALES_MANAGER and hides unauthorized reports', () => {
    // 1. Sales Manager with full commercial authorization
    const salesManagerPermissions = [
      'sales.leads.view',
      'sales.reports.view',
      'sales.team-performance.view',
      'sales.discounts.view',
      'sales.discounts.approve',
      'sales.discounts.reject',
      'partner.view',
    ];

    const { unmount } = render(<NavInspector />, {
      wrapper: setupTestContext(salesManagerPermissions),
    });

    expect(screen.getByTestId('group-web2_group_commercial')).toBeInTheDocument();
    expect(screen.getByText('Leads (CRM)')).toBeInTheDocument();
    expect(screen.getByText('Sales Reports')).toBeInTheDocument();
    expect(screen.getByText('Team Performance')).toBeInTheDocument();
    expect(screen.getByText('Discount Approvals')).toBeInTheDocument();
    unmount();

    // 2. Sales Rep with only sales.discounts.view (can see queue but not reports)
    const salesRepPermissions = [
      'sales.leads.view',
      'sales.discounts.view',
      'partner.view',
    ];
    const { unmount: unmountRep } = render(<NavInspector />, {
      wrapper: setupTestContext(salesRepPermissions),
    });
    expect(screen.getByTestId('group-web2_group_commercial')).toBeInTheDocument();
    expect(screen.getByText('Discount Approvals')).toBeInTheDocument();
    expect(screen.queryByText('Sales Reports')).not.toBeInTheDocument();
    expect(screen.queryByText('Team Performance')).not.toBeInTheDocument();
    unmountRep();

    // 3. Conversion staff lacking sales permissions
    render(<NavInspector />, {
      wrapper: setupTestContext(['conversions.view', 'conversions.queue.view']),
    });

    // Entire CRM & Sales group must be pruned because no commercial permissions exist
    expect(screen.queryByTestId('group-web2_group_commercial')).not.toBeInTheDocument();
    expect(screen.queryByText('CRM & Sales')).not.toBeInTheDocument();
    expect(screen.queryByText('Sales Reports')).not.toBeInTheDocument();
  });

  describe('Action-Level Permission Guards', () => {
    it('hides Support View button in OrganizationsPage when user lacks organizations.impersonate', async () => {
      tokenStore.setTokens({ accessToken: 'test-access-token', refreshToken: 'test-refresh-token' });
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      queryClient.setQueryData(['currentUser'], {
        id: 'staff-no-impersonate',
        email: 'staff@alsm.io',
        isPlatformAdmin: false,
        effectivePermissions: ['partner.view'],
      });

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <SupportViewProvider>
              <OrganizationsPage />
            </SupportViewProvider>
          </MemoryRouter>
        </QueryClientProvider>
      );

      // Wait for table to load
      expect(await screen.findByText('Test Partner Org')).toBeInTheDocument();

      // Support View button should NOT be rendered
      expect(screen.queryByRole('button', { name: /Support View/i })).not.toBeInTheDocument();

      // Details button should still be rendered
      expect(screen.getByRole('button', { name: /Details/i })).toBeInTheDocument();
    });

    it('hides Create Demo Project button in PartnerProjectsPage when user lacks projects.demo.create', async () => {
      tokenStore.setTokens({ accessToken: 'test-access-token', refreshToken: 'test-refresh-token' });
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      queryClient.setQueryData(['currentUser'], {
        id: 'user-no-demo-create',
        email: 'user@alsm.io',
        isPlatformAdmin: false,
        effectivePermissions: ['partner.view'], // lacks projects.demo.create & projects.demo.view
      });

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <SupportViewProvider>
              <PartnerProjectsPage />
            </SupportViewProvider>
          </MemoryRouter>
        </QueryClientProvider>
      );

      // Create Demo Project should NOT be rendered
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /Create Demo Project/i })).not.toBeInTheDocument();
      });

      // Demo Sandboxes scope tab should NOT be rendered
      expect(screen.queryByRole('button', { name: /Demo Sandboxes/i })).not.toBeInTheDocument();
    });

    it('hides the Administration group for non-admin roles like TEAM_LEAD even when they hold users.view or roles.temporary.view', () => {
      const page = (id: string, label: string, route: string, order: number, perms: string[]) => ({
        id, key: id, label, icon: 'Folder', route, order, visibility: true, requiredPermissions: perms,
      });
      const group = (id: string, label: string, order: number, children: unknown[]) => ({
        id, key: id, label, icon: 'Folder', route: null, order, visibility: true, requiredPermissions: [], children,
      });

      render(<NavInspector />, {
        wrapper: setupTestContext(
          ['teams.manage', 'users.view', 'roles.temporary.view'],
          false,
          ['TEAM_LEAD'],
          [
            group('web2_group_team_lead', 'Team Lead', 1, [
              page('web2_tl_projects', 'Employee Allocation', '/team-lead/projects', 1, ['teams.manage']),
              page('web2_tl_temp_roles', 'Temporary Roles', '/admin/temporary-roles', 2, ['roles.temporary.view']),
            ]),
            group('web2_group_administration', 'Administration', 2, [
              page('web2_admin_users', 'User Accounts', '/admin/users', 1, ['users.view']),
              page('web2_admin_temp_roles', 'Temporary Roles', '/admin/temporary-roles', 2, ['roles.temporary.view']),
            ]),
          ],
        ),
      });

      expect(screen.getByTestId('group-web2_group_team_lead')).toBeInTheDocument();
      expect(screen.getByText('Employee Allocation')).toBeInTheDocument();
      expect(screen.queryByTestId('group-web2_group_administration')).not.toBeInTheDocument();
      expect(screen.queryByText('User Accounts')).not.toBeInTheDocument();
    });
  });
});
