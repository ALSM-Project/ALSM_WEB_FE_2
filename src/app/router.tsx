import React, { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import AppLayout from '@/shared/layouts/AppLayout';
import {
  NotFoundPage,
  ForbiddenPage,
  ServerErrorPage,
  ServiceUnavailablePage,
  SessionExpiredPage,
} from '@/shared/pages';
import { ErrorBoundaryFallback } from '@/shared/ui/error';
import { AuthCallbackPage, ProtectedRoute, PermissionGuard } from './guards';

function lazyNamed<K extends string, T extends Record<K, React.ComponentType<any>>>(
  loader: () => Promise<T>,
  exportName: K,
) {
  return lazy(() => loader().then((mod) => ({ default: mod[exportName] })));
}

const NotificationsPage = lazyNamed(() => import('@/features/notifications/pages/NotificationsPage'), 'NotificationsPage');
const StaffDashboardPage = lazy(() => import('@/features/dashboard/pages/StaffDashboardPage'));
const MenuBuilderPage = lazyNamed(() => import('@/features/menus/pages/MenuBuilderPage'), 'MenuBuilderPage');
const RolesPage = lazy(() => import('@/features/rbac/pages/RolesPage'));
const UserRolesPage = lazy(() => import('@/features/rbac/pages/UserRolesPage'));
const UserDetailPage = lazy(() => import('@/features/users/pages/UserDetailPage'));
const OnboardUserPage = lazyNamed(() => import('@/features/users/pages/OnboardUserPage'), 'OnboardUserPage');
const UserOffboardPage = lazyNamed(() => import('@/features/users/pages/UserOffboardPage'), 'UserOffboardPage');
const TemporaryRolesPage = lazyNamed(() => import('@/features/rbac/pages/TemporaryRolesPage'), 'TemporaryRolesPage');
const AdminQualityReviewPage = lazyNamed(() => import('@/features/conversions/pages/AdminQualityReviewPage'), 'AdminQualityReviewPage');
const ConversionQueuePage = lazy(() => import('@/features/conversions/pages/ConversionQueuePage'));
const PullRequestStatusPage = lazyNamed(() => import('@/features/ci-status/pages/PullRequestStatusPage'), 'PullRequestStatusPage');
const TeamPerformancePage = lazy(() => import('@/features/team-performance/pages/TeamPerformancePage'));
const InvoicesPage = lazyNamed(() => import('@/features/billing/pages/InvoicesPage'), 'InvoicesPage');
const OrganizationUsagePage = lazyNamed(() => import('@/features/billing/pages/OrganizationUsagePage'), 'OrganizationUsagePage');
const OrganizationUsageDetailPage = lazyNamed(() => import('@/features/billing/pages/OrganizationUsageDetailPage'), 'OrganizationUsageDetailPage');
const AmendQuotaPage = lazyNamed(() => import('@/features/billing/pages/AmendQuotaPage'), 'AmendQuotaPage');
const Web3AdminPage = lazyNamed(() => import('@/features/web3/pages/Web3AdminPage'), 'Web3AdminPage');
const SettingsPage = lazyNamed(() => import('@/features/settings/pages/SettingsPage'), 'SettingsPage');
const CreateMeetingRoomPage = lazyNamed(() => import('@/features/meetings/pages/CreateMeetingRoomPage'), 'CreateMeetingRoomPage');
const CreateMeetingRequestPage = lazyNamed(() => import('@/features/meetings/pages/CreateMeetingRequestPage'), 'CreateMeetingRequestPage');
const MeetingsListPage = lazyNamed(() => import('@/features/meetings/pages/MeetingsListPage'), 'MeetingsListPage');
const MeetingRequestsPage = lazyNamed(() => import('@/features/meetings/pages/MeetingRequestsPage'), 'MeetingRequestsPage');
const LeadsListPage = lazyNamed(() => import('@/features/leads/pages/LeadsListPage'), 'LeadsListPage');
const LeadListPage = lazyNamed(() => import('@/features/crm/pages/LeadListPage'), 'LeadListPage');
const LeadDetailPage = lazyNamed(() => import('@/features/crm/pages/LeadDetailPage'), 'LeadDetailPage');
const SalesPipelinePage = lazyNamed(() => import('@/features/crm/pages/SalesPipelinePage'), 'SalesPipelinePage');
const SalesReportsPage = lazyNamed(() => import('@/features/crm/pages/SalesReportsPage'), 'SalesReportsPage');
const DiscountApprovalPage = lazyNamed(() => import('@/features/crm/pages/DiscountApprovalPage'), 'DiscountApprovalPage');
const ConversationsPage = lazyNamed(() => import('@/features/crm/pages/ConversationsPage'), 'ConversationsPage');
const EnterpriseQuotesPage = lazyNamed(() => import('@/features/crm/pages/EnterpriseQuotesPage'), 'EnterpriseQuotesPage');
const ServiceUsagePage = lazyNamed(() => import('@/features/crm/pages/ServiceUsagePage'), 'ServiceUsagePage');
const CreateContractWizardPage = lazyNamed(() => import('@/features/contracts/pages/CreateContractWizardPage'), 'CreateContractWizardPage');
const ContractDetailPage = lazyNamed(() => import('@/features/contracts/pages/ContractDetailPage'), 'ContractDetailPage');
const ContractTemplateAdminPage = lazyNamed(() => import('@/features/crm/pages/ContractTemplateAdminPage'), 'ContractTemplateAdminPage');
const ContractLaunchPage = lazyNamed(() => import('@/features/crm/pages/ContractLaunchPage'), 'ContractLaunchPage');
const OrganizationsPage = lazyNamed(() => import('@/features/admin/pages/OrganizationsPage'), 'OrganizationsPage');
const OrganizationDetailPage = lazyNamed(() => import('@/features/admin/pages/OrganizationDetailPage'), 'OrganizationDetailPage');
const AuditLogsPage = lazyNamed(() => import('@/features/admin/pages/AuditLogsPage'), 'AuditLogsPage');
const RevenueDashboardPage = lazyNamed(() => import('@/features/admin/pages/RevenueDashboardPage'), 'RevenueDashboardPage');
const AdminProjectsPage = lazyNamed(() => import('@/features/admin/pages/AdminProjectsPage'), 'AdminProjectsPage');
const AdminProjectAssignLeadPage = lazyNamed(() => import('@/features/admin/pages/AdminProjectAssignLeadPage'), 'AdminProjectAssignLeadPage');
const EngagementTypesPage = lazyNamed(() => import('@/features/admin/pages/EngagementTypesPage'), 'EngagementTypesPage');
const TeamLeadProjectsPage = lazyNamed(() => import('@/features/team-lead/pages/TeamLeadProjectsPage'), 'TeamLeadProjectsPage');
const ProjectStaffAllocationPage = lazyNamed(() => import('@/features/team-lead/pages/ProjectStaffAllocationPage'), 'ProjectStaffAllocationPage');
const TransferProjectOwnershipPage = lazyNamed(() => import('@/features/team-lead/pages/TransferProjectOwnershipPage'), 'TransferProjectOwnershipPage');
const ResourceTransferApprovalPage = lazyNamed(() => import('@/features/team-lead/pages/ResourceTransferApprovalPage'), 'ResourceTransferApprovalPage');
const ResourceTransferDetailPage = lazyNamed(() => import('@/features/team-lead/pages/ResourceTransferDetailPage'), 'ResourceTransferDetailPage');
const CreateResourceTransferPage = lazyNamed(() => import('@/features/team-lead/pages/CreateResourceTransferPage'), 'CreateResourceTransferPage');
const UserOffboardingApprovalPage = lazyNamed(() => import('@/features/team-lead/pages/UserOffboardingApprovalPage'), 'UserOffboardingApprovalPage');
const CreateOffboardingRequestPage = lazyNamed(() => import('@/features/team-lead/pages/CreateOffboardingRequestPage'), 'CreateOffboardingRequestPage');
const OffboardingRequestDetailPage = lazyNamed(() => import('@/features/team-lead/pages/OffboardingRequestDetailPage'), 'OffboardingRequestDetailPage');
const PartnerListPage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerListPage'), 'PartnerListPage');
const PartnerDetailsPage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerDetailsPage'), 'PartnerDetailsPage');
const PartnerProjectsPage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerProjectsPage'), 'PartnerProjectsPage');
const CreatePartnerProjectPage = lazyNamed(() => import('@/features/partners/pages/staff/CreatePartnerProjectPage'), 'CreatePartnerProjectPage');
const PartnerProjectOverviewPage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerProjectOverviewPage'), 'PartnerProjectOverviewPage');
const UploadSourceFilesPage = lazyNamed(() => import('@/features/partners/pages/staff/UploadSourceFilesPage'), 'UploadSourceFilesPage');
const PartnerProjectWorkspacePage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerProjectWorkspacePage'), 'PartnerProjectWorkspacePage');
const ConversionItemReviewPage = lazyNamed(() => import('@/features/partners/pages/staff/ConversionItemReviewPage'), 'ConversionItemReviewPage');
const PartnerFieldMappingPage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerFieldMappingPage'), 'PartnerFieldMappingPage');
const PartnerMethodMappingPage = lazyNamed(() => import('@/features/partners/pages/staff/PartnerMethodMappingPage'), 'PartnerMethodMappingPage');
const SupportPortalPage = lazyNamed(() => import('@/features/support/pages/SupportPortalPage'), 'SupportPortalPage');
const SupportFeedbackPage = lazyNamed(() => import('@/features/support/pages/SupportFeedbackPage'), 'SupportFeedbackPage');
const BankAccountsPage = lazyNamed(() => import('@/features/bank-accounts/pages/BankAccountsPage'), 'BankAccountsPage');


export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/dashboard" replace />,
  },
  {
    path: '/ci-status',
    element: <PullRequestStatusPage />,
  },
  {
    path: '/auth/callback',
    element: <AuthCallbackPage />,
  },
  {
    path: '/session-expired',
    element: <SessionExpiredPage />,
    errorElement: <ErrorBoundaryFallback fullPage />,
  },
  {
    path: '/500',
    element: <ServerErrorPage fullPage />,
    errorElement: <ErrorBoundaryFallback fullPage />,
  },
  {
    path: '/503',
    element: <ServiceUnavailablePage fullPage />,
    errorElement: <ErrorBoundaryFallback fullPage />,
  },
  {
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    errorElement: <ErrorBoundaryFallback fullPage />,
    children: [
      { path: '/dashboard', element: <StaffDashboardPage /> },
      { path: '/notifications', element: <NotificationsPage /> },
      // UC66-04: own staff identity and isolated typed Support adapter, never customer APIs.
      { path: '/support', element: <SupportPortalPage /> },
      // UC-31: Admin Quality Review Oversight — restricted to admins with quality-review.manage
      {
        path: '/admin/projects/:projectId/conversions/:conversionJobId/quality-review',
        element: (
          <PermissionGuard permission="quality-review.manage">
            <AdminQualityReviewPage />
          </PermissionGuard>
        ),
      },
      { 
        path: '/admin/menu-builder', 
        element: (
          <PermissionGuard permission="menu.manage">
            <MenuBuilderPage />
          </PermissionGuard>
        ) 
      },
      { 
        path: '/admin/roles', 
        element: (
          <PermissionGuard permission="roles.manage">
            <RolesPage />
          </PermissionGuard>
        ) 
      },
      {
        path: '/admin/contract-templates',
        element: (
          <PermissionGuard permission="sales.contract-templates.manage">
            <ContractTemplateAdminPage />
          </PermissionGuard>
        ),
      },
      { 
        path: '/admin/users', 
        element: (
          <PermissionGuard permission="users.manage">
            <UserRolesPage />
          </PermissionGuard>
        ) 
      },
      { 
        path: '/admin/users/onboard', 
        element: (
          <PermissionGuard permission="users.manage">
            <OnboardUserPage />
          </PermissionGuard>
        ) 
      },
      { 
        path: '/admin/users/new', 
        element: (
          <PermissionGuard permission="users.manage">
            <OnboardUserPage />
          </PermissionGuard>
        ) 
      },
      { 
        path: '/admin/users/:id', 
        element: (
          <PermissionGuard permission="users.manage">
            <UserDetailPage />
          </PermissionGuard>
        ) 
      },
      { 
        path: '/admin/users/:userId/offboard', 
        element: (
          <PermissionGuard permission="users.offboard">
            <UserOffboardPage />
          </PermissionGuard>
        ) 
      },
      {
        path: '/admin/temporary-roles',
        element: (
          <PermissionGuard permission="roles.temporary.view">
            <TemporaryRolesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/temporary-roles/grant',
        element: (
          <PermissionGuard permission="roles.temporary.grant">
            <TemporaryRolesPage initialView="grant" />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/temporary-roles/request',
        element: (
          <PermissionGuard permission="roles.temporary.request">
            <TemporaryRolesPage initialView="request" />
          </PermissionGuard>
        ),
      },
      {
        path: '/rbac/temporary-roles',
        element: (
          <PermissionGuard permission="roles.temporary.view">
            <TemporaryRolesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/rbac/temporary-roles/grant',
        element: (
          <PermissionGuard permission="roles.temporary.grant">
            <TemporaryRolesPage initialView="grant" />
          </PermissionGuard>
        ),
      },
      {
        path: '/rbac/temporary-roles/request',
        element: (
          <PermissionGuard permission="roles.temporary.request">
            <TemporaryRolesPage initialView="request" />
          </PermissionGuard>
        ),
      },
      // Section 3.10: Technical & Support & Employee Work Queue
      {
        path: '/queue',
        element: (
          <PermissionGuard permission="conversions.queue.view">
            <ConversionQueuePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/system/queue',
        element: (
          <PermissionGuard permission="conversions.queue.view">
            <ConversionQueuePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/my-work',
        element: <Navigate to="/partners/projects" replace />,
      },
      {
        path: '/employee/work-queue',
        element: <Navigate to="/partners/projects" replace />,
      },
      {
        path: '/team-lead/projects',
        element: (
          <PermissionGuard permission="teams.manage">
            <TeamLeadProjectsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/projects/:projectId/allocate',
        element: (
          <PermissionGuard permission="teams.manage">
            <ProjectStaffAllocationPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/projects/:projectId/transfer',
        element: (
          <PermissionGuard permission="teams.manage">
            <TransferProjectOwnershipPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/allocation/:projectId',
        element: (
          <PermissionGuard permission="teams.manage">
            <ProjectStaffAllocationPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/resource-transfers',
        element: (
          <PermissionGuard permission="teams.manage">
            <ResourceTransferApprovalPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/resource-transfers/new',
        element: (
          <PermissionGuard permission="teams.manage">
            <CreateResourceTransferPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/resource-transfers/:transferId',
        element: (
          <PermissionGuard permission="teams.manage">
            <ResourceTransferDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/offboarding-approvals',
        element: (
          <PermissionGuard permission="users.offboard">
            <UserOffboardingApprovalPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/offboarding-approvals/create',
        element: (
          <PermissionGuard permission="users.offboard">
            <CreateOffboardingRequestPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/offboarding-approvals/:requestId',
        element: (
          <PermissionGuard permission="users.offboard">
            <OffboardingRequestDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/offboarding-approvals',
        element: (
          <PermissionGuard permission="users.offboard">
            <UserOffboardingApprovalPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/offboarding-approvals/create',
        element: (
          <PermissionGuard permission="users.offboard">
            <CreateOffboardingRequestPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/offboarding-approvals/:requestId',
        element: (
          <PermissionGuard permission="users.offboard">
            <OffboardingRequestDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/team-lead/users/:userId/offboard',
        element: (
          <PermissionGuard permission="users.offboard">
            <UserOffboardPage />
          </PermissionGuard>
        ),
      },
      { path: '/validation', element: <StaffDashboardPage /> },
      { path: '/review', element: <PermissionGuard permission="quality-review.manage"><ConversionQueuePage reviewOnly /></PermissionGuard> },
      
      // UC-58 & UC-66: CRM & Sales - Leads Management
      {
        path: '/sales/leads',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <LeadListPage />
          </PermissionGuard>
        ),
      },
      {
        // Contracts & E-Sign: the list of existing contracts (review, send, open).
        path: '/sales/contracts',
        element: (
          <PermissionGuard anyPermissions={['sales.leads.view', 'billing.quotes.manage']}>
            <EnterpriseQuotesPage initialTab="CONTRACTS" />
          </PermissionGuard>
        ),
      },
      {
        // Pick the Lead a new contract is created for.
        path: '/sales/contracts/launch',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <ContractLaunchPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/crm/leads',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <LeadListPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/leads/:leadId',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <LeadDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/crm/leads/:leadId',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <LeadDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/support/feedback',
        element: (
          <PermissionGuard anyPermissions={['feedback.view', 'conversations.view', 'organizations.impersonate', 'users.manage']}>
            <SupportFeedbackPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/crm/conversations',
        element: (
          <PermissionGuard anyPermissions={['sales.leads.view', 'conversations.view', 'organizations.impersonate']}>
            <ConversationsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/conversations',
        element: (
          <PermissionGuard anyPermissions={['sales.leads.view', 'conversations.view', 'organizations.impersonate']}>
            <ConversationsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/pipeline',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <SalesPipelinePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/crm/pipeline',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <SalesPipelinePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/reports',
        element: (
          <PermissionGuard permission="sales.reports.view">
            <SalesReportsPage key="sales-reports" initialTab="overview" />
          </PermissionGuard>
        ),
      },
      {
        path: '/reports/sales',
        element: (
          <PermissionGuard permission="sales.reports.view">
            <SalesReportsPage key="sales-reports" initialTab="overview" />
          </PermissionGuard>
        ),
      },
      {
        path: '/reports/team-performance',
        element: (
          <PermissionGuard permission="sales.team-performance.view">
            <SalesReportsPage key="team-performance" initialTab="team" />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/team-performance',
        element: (
          <PermissionGuard permission="sales.team-performance.view">
            <SalesReportsPage key="team-performance" initialTab="team" />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/discounts',
        element: (
          <PermissionGuard permission="sales.discounts.view">
            <DiscountApprovalPage />
          </PermissionGuard>
        ),
      },

      // Section 3.13: Platform Administration
      {
        path: '/admin/projects',
        element: (
          <PermissionGuard permission="organizations.manage" platformAdminOnly>
            <AdminProjectsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/projects/:projectId/assign-lead',
        element: (
          <PermissionGuard permission="organizations.manage" platformAdminOnly>
            <AdminProjectAssignLeadPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/projects/:projectId/transfer',
        element: (
          <PermissionGuard permission="organizations.manage" platformAdminOnly>
            <TransferProjectOwnershipPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/engagement-types',
        element: (
          <PermissionGuard permission="engagement-types.manage" platformAdminOnly>
            <EngagementTypesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/organizations',
        element: (
          <PermissionGuard permission="organizations.view" platformAdminOnly>
            <OrganizationsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/organizations/:orgId',
        element: (
          <PermissionGuard permission="organizations.view" platformAdminOnly>
            <OrganizationDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/organisations',
        element: (
          <PermissionGuard permission="organizations.view" platformAdminOnly>
            <OrganizationsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/organisations/partners',
        element: (
          <PermissionGuard permission="organizations.view" platformAdminOnly>
            <OrganizationsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/organisations/departments',
        element: (
          <PermissionGuard permission="organizations.view" platformAdminOnly>
            <OrganizationsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/organisations/teams/manage',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <TeamPerformancePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/organisations/teams',
        element: (
          <PermissionGuard permission="teams.manage">
            <TeamPerformancePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/revenue',
        element: (
          <PermissionGuard permission="revenue.view" platformAdminOnly>
            <RevenueDashboardPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/finance/revenue',
        element: (
          <PermissionGuard permission="revenue.view" platformAdminOnly>
            <RevenueDashboardPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/bank-accounts',
        element: (
          <PermissionGuard permission="bank_accounts.view">
            <BankAccountsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/administration/finance/bank-accounts',
        element: (
          <PermissionGuard permission="bank_accounts.view">
            <BankAccountsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/finance/bank-accounts',
        element: (
          <PermissionGuard permission="bank_accounts.view">
            <BankAccountsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/audit-logs',
        element: (
          <PermissionGuard permission="audit.view" platformAdminOnly>
            <AuditLogsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/web3',
        element: (
          <PermissionGuard permission="organizations.view">
            <Web3AdminPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/settings',
        element: (
          <PermissionGuard permission="organizations.manage">
            <SettingsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/company-profile',
        element: (
          <PermissionGuard permission="organizations.manage">
            <SettingsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/billing/invoices',
        element: (
          <PermissionGuard permission="billing.invoices.view">
            <InvoicesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/billing/invoices',
        element: (
          <PermissionGuard permission="billing.invoices.view">
            <InvoicesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/forbidden',
        element: <ForbiddenPage />,
      },

      { path: '/team-performance', element: <TeamPerformancePage /> },
      { path: '/team-performance/monitor', element: <TeamPerformancePage /> },
      { path: '/diagnostics', element: <StaffDashboardPage /> },
      { path: '/account/security/password', element: <StaffDashboardPage /> },
      
      // UC-35: Organization Usage & Quotas (Cross-Organization Capacity & Quotas Monitoring)
      {
        path: '/billing/usage',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <OrganizationUsagePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/billing/usage/:orgId/amend-quota',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <AmendQuotaPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/billing/usage/:orgId',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <OrganizationUsageDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/organizations/:orgId/amend-quota',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <AmendQuotaPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/organizations/:orgId/usage',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <OrganizationUsageDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/billing/usage',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <OrganizationUsagePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/billing/service-usage',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <OrganizationUsagePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/organization-usage',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <OrganizationUsagePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/service-usage',
        element: (
          <PermissionGuard permission="billing.usage.view">
            <ServiceUsagePage />
          </PermissionGuard>
        ),
      },
      
      // UC-32: Meeting & Consultation Management (Customer Meetings)
      {
        path: '/sales/meeting-requests/new',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <CreateMeetingRequestPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/meeting-requests/create',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <CreateMeetingRequestPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/meeting-requests',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <MeetingRequestsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/consultations',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <MeetingRequestsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/billing/quotes',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <EnterpriseQuotesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/billing/quotes',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <EnterpriseQuotesPage />
          </PermissionGuard>
        ),
      },
      // Commercial Quotes & Legal Contracts
      {
        path: '/sales/enterprise-quotes',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <EnterpriseQuotesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/quotes-contracts',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <EnterpriseQuotesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/admin/quotes-contracts',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <EnterpriseQuotesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/quotes',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <EnterpriseQuotesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/contracts/new',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <CreateContractWizardPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/contracts/:id',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <ContractDetailPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/enterprise-quotes/new-contract',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <CreateContractWizardPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/enterprise-contracts/:id',
        element: (
          <PermissionGuard permission="billing.quotes.manage">
            <ContractDetailPage />
          </PermissionGuard>
        ),
      },
      // UC-43: Create Online Meeting Room
      {
        path: '/enterprise/meetings/create',
        element: (
          <PermissionGuard permission="meetings.create">
            <CreateMeetingRoomPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/enterprise/meetings',
        element: (
          <PermissionGuard permission="meetings.create">
            <MeetingsListPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/meetings',
        element: (
          <PermissionGuard permission="meetings.create">
            <MeetingsListPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/meetings/create',
        element: (
          <PermissionGuard permission="meetings.create">
            <CreateMeetingRoomPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/meetings/create',
        element: (
          <PermissionGuard permission="meetings.create">
            <CreateMeetingRoomPage />
          </PermissionGuard>
        ),
      },
      // UC-58 & UC-66: View Lead List (CRM & Sales) alias
      {
        path: '/leads',
        element: (
          <PermissionGuard permission="sales.leads.view">
            <LeadsListPage />
          </PermissionGuard>
        ),
      },

      // Section A: Partner-Assisted Conversion (Internal Staff / Conversion Staff - Web 2)
      {
        path: '/partners',
        element: (
          <PermissionGuard permission="partner.view">
            <PartnerListPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/new',
        element: (
          <PermissionGuard permission="partner.create">
            <PartnerListPage openCreateModalOnInit={true} />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/:partnerId',
        element: (
          <PermissionGuard permission="partner.view">
            <PartnerDetailsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/:partnerId/projects/new',
        element: (
          <PermissionGuard permission="partner_project.create">
            <CreatePartnerProjectPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects',
        element: (
          <PermissionGuard permission="partner.view">
            <PartnerProjectsPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/new',
        element: (
          <PermissionGuard permission="partner_project.create">
            <CreatePartnerProjectPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/:projectId',
        element: (
          <PermissionGuard permission="partner_project.view">
            <PartnerProjectOverviewPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/:projectId/upload',
        element: (
          <PermissionGuard permission="partner_project.manage_files">
            <UploadSourceFilesPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/:projectId/workspace',
        element: (
          <PermissionGuard permission="partner_project.view">
            <PartnerProjectWorkspacePage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/:projectId/items/:itemId/review',
        element: (
          <PermissionGuard permission="conversion_result.review">
            <ConversionItemReviewPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/:projectId/items/:itemId/field-mapping',
        element: (
          <PermissionGuard permission="conversion_result.review">
            <PartnerFieldMappingPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/partners/projects/:projectId/items/:itemId/method-mapping',
        element: (
          <PermissionGuard permission="conversion_result.review">
            <PartnerMethodMappingPage />
          </PermissionGuard>
        ),
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
  { path: '*', element: <NotFoundPage fullPage />, errorElement: <ErrorBoundaryFallback fullPage /> },
]);
