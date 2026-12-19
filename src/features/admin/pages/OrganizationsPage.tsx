import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Building, Search, Plus, Eye, RefreshCw, Mail, CheckCircle2,
  FolderKanban, Users, AlertCircle, ArrowRight, ArrowLeft,
  ChevronLeft, ChevronRight, Trash2
} from 'lucide-react';
import { adminApi, OrganizationDto, EngagementTypeDto, OrganizationInvitationStatus } from '../api/admin.api';
import { Badge, Button, Input, Modal, NumericInput, TableActions, TableActionItem, formatBadgeLabel, type NumericDraft } from '@/shared/ui';
import { ResponsiveOptionFilter } from '@/shared/ui/FilterToolbar';
import { SUPPORT_VIEW_UNAVAILABLE_MESSAGE } from '../context/SupportViewContext';
import { useAuth } from '@/features/auth/hooks/useAuth';

export const OrganizationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const canImpersonate = Boolean(user) && hasPermission('organizations.impersonate');
  const canManageOrganizations = Boolean(user) && hasPermission('organizations.manage');

  const [organizations, setOrganizations] = useState<OrganizationDto[]>([]);
  const [engagementTypes, setEngagementTypes] = useState<EngagementTypeDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'date_desc' | 'date_asc'>('name_asc');

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modal State for New Org Provisioning (2-Step Wizard)
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [inviteWarning, setInviteWarning] = useState(false);
  const [requestId, setRequestId] = useState('');

  // Delete Organisation State
  const [deleteTargetOrg, setDeleteTargetOrg] = useState<OrganizationDto | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [newOrg, setNewOrg] = useState<{
    name: string;
    domain: string;
    adminEmail: string;
    engagementType: string;
    trialDays: NumericDraft;
  }>({
    name: '',
    domain: '',
    adminEmail: '',
    engagementType: 'Enterprise Pilot',
    trialDays: 30,
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [orgs, types] = await Promise.all([
        adminApi.getOrganizations(),
        adminApi.getEngagementTypes().catch(() => []),
      ]);
      setOrganizations(orgs);
      setEngagementTypes(types);
      const activeNames = types.filter((type) => type.isActive).map((type) => type.name);
      if (activeNames.length) {
        setNewOrg((current) => activeNames.includes(current.engagementType)
          ? current
          : { ...current, engagementType: activeNames[0] });
      }
    } catch {
      setLoadError('Unable to load organisations. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const validateStep1 = (): boolean => {
    setFormError(null);
    if (!newOrg.name.trim()) {
      setFormError('Company / Organisation name is required.');
      return false;
    }
    if (!newOrg.adminEmail.trim()) {
      setFormError('Organisation admin email is required.');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newOrg.adminEmail.trim())) {
      setFormError('Please enter a valid admin email address format (e.g. name@domain.com).');
      return false;
    }
    if (newOrg.domain.trim() && !/^(?=.{1,253}$)(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(newOrg.domain.trim())) {
      setFormError('Enter a valid domain name, such as company.com.');
      return false;
    }
    if (typeof newOrg.trialDays !== 'number' || !Number.isInteger(newOrg.trialDays) || newOrg.trialDays < 1 || newOrg.trialDays > 3650) {
      setFormError('Trial period must be between 1 and 3650 days.');
      return false;
    }
    return true;
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateStep1()) {
      setCreateStep(2);
    }
  };

  const handleConfirmProvisioning = async () => {
    if (submitting || !canManageOrganizations) return;
    try {
      setSubmitting(true);
      setFormError(null);
      const currentRequestId = requestId || window.crypto.randomUUID();
      setRequestId(currentRequestId);
      const res = await adminApi.createEnterpriseOrganization({
        name: newOrg.name.trim(),
        domain: newOrg.domain.trim() || undefined,
        contactEmail: newOrg.adminEmail.trim().toLowerCase(),
        engagementType: newOrg.engagementType,
        trialDays: newOrg.trialDays as number,
        requestId: currentRequestId,
      });
      setOrganizations((prev) => [res.organization, ...prev.filter((org) => org.id !== res.organization.id)]);
      const warning = res.invitationStatus === 'FAILED' || res.invitationStatus === 'PENDING';
      setInviteWarning(warning);
      const messages: Record<OrganizationInvitationStatus, string> = {
        SENT: `Organisation “${res.organization.name}” was created. A secure account setup link was sent to ${newOrg.adminEmail.trim()}.`,
        NOT_REQUIRED: `Organisation “${res.organization.name}” was created and linked to the existing administrator account.`,
        FAILED: `Organisation “${res.organization.name}” was created, but the setup email could not be sent. Ask the administrator to use Forgot password.`,
        PENDING: `Organisation “${res.organization.name}” was created. The account setup email is pending; ask the administrator to use Forgot password if it does not arrive.`,
      };
      setShowCreateModal(false);
      setCreateStep(1);
      setSuccessMsg(messages[res.invitationStatus]);
      setRequestId('');
      setNewOrg({
        name: '',
        domain: '',
        adminEmail: '',
        engagementType: 'Enterprise Pilot',
        trialDays: 30,
      });
      void fetchData();
      setTimeout(() => setSuccessMsg(null), 6000);
    } catch (err: unknown) {
      const error = err as { status?: number; response?: { status?: number; data?: { message?: string | string[] } } };
      const status = error.status ?? error.response?.status;
      const message = error.response?.data?.message;
      if (status === 400) setFormError(Array.isArray(message) ? message.join(' ') : message || 'Check the organisation details and try again.');
      else if (status === 403) setFormError('You do not have permission to create organisations.');
      else if (status === 409) setFormError(typeof message === 'string' ? message : 'An organisation with these details already exists.');
      else setFormError('The organisation could not be created right now. Your request is safe to retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetOrg) return;
    try {
      setIsDeleting(true);
      setDeleteError(null);
      await adminApi.deleteOrganization(deleteTargetOrg.id);
      setSuccessMsg(`Organisation "${deleteTargetOrg.name}" has been deleted successfully.`);
      setTimeout(() => setSuccessMsg(null), 6000);
      setDeleteTargetOrg(null);
      await fetchData();
    } catch (err: any) {
      console.error('Failed to delete organisation:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to delete organisation.';
      setDeleteError(Array.isArray(msg) ? msg.join(' ') : msg);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter & Sort
  const filteredOrgs = organizations
    .filter((org) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        org.name.toLowerCase().includes(term) ||
        (org.domain && org.domain.toLowerCase().includes(term)) ||
        (org.contactEmail && org.contactEmail.toLowerCase().includes(term)) ||
        org.id.toLowerCase().includes(term);

      const matchesStatus = statusFilter === 'ALL' || org.status === statusFilter;
      const matchesType = typeFilter === 'ALL' || (org.type || 'ENTERPRISE') === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    })
    .sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (sortBy === 'date_asc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  // Reset to page 1 when filtering or sorting changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, typeFilter, sortBy]);

  // Pagination slicing
  const totalPages = Math.max(1, Math.ceil(filteredOrgs.length / pageSize));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedOrgs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrgs.slice(start, start + pageSize);
  }, [filteredOrgs, currentPage, pageSize]);

  const getStatusBadge = (status: OrganizationDto['status']) => {
    switch (status) {
      case 'ACTIVE':
        return <Badge variant="success">Active</Badge>;
      case 'TRIAL':
        return <Badge variant="warning">Trial</Badge>;
      case 'SUSPENDED':
        return <Badge variant="danger">Suspended</Badge>;
      default:
        return <Badge variant="secondary">{formatBadgeLabel(status)}</Badge>;
    }
  };

  const renderOrganizationType = (type?: string) => {
    const normalized = (type || 'ENTERPRISE').toUpperCase();
    if (normalized === 'PARTNER') {
      return <span className="text-sm text-slate-700">Partner</span>;
    }
    if (normalized === 'STANDARD') {
      return <span className="text-sm text-slate-700">Standard</span>;
    }
    if (normalized === 'SELF_SERVICE' || normalized === 'PLATFORM_BASED') {
      return <span className="text-sm text-slate-700">Platform-Based</span>;
    }
    return <span className="text-sm text-slate-700">Enterprise</span>;
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">
            Enterprise Organisations
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            aria-busy={loading}
            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-[#DCE3EC] text-[#17263A] rounded-xl text-xs font-semibold hover:bg-[#F8FAFC] transition-colors shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-[#244A70] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {canManageOrganizations && (
            <button
              onClick={() => {
                setCreateStep(1);
                setFormError(null);
                setRequestId(window.crypto.randomUUID());
                setShowCreateModal(true);
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary-hover transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Organisation
            </button>
          )}
        </div>
      </div>

      <p id="support-view-unavailable" role="status" className="sr-only">
        {SUPPORT_VIEW_UNAVAILABLE_MESSAGE}
      </p>
      {loadError && <p role="alert" className="text-xs text-rose-700">{loadError}</p>}

      {/* Alert Messages */}
      {successMsg && (
        <div role="status" className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${inviteWarning ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 font-bold">&times;</button>
        </div>
      )}

      {/* Filter / Search Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:w-96">
            <input
              type="text"
              aria-label="Search organisations"
              placeholder="Search by organisation name or contact email..."
              maxLength={100}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-8 pl-9 pr-4 bg-white border border-[#DCE3EC] rounded-xl text-xs focus:ring-2 focus:ring-focus outline-none"
            />
            <Search className="w-4 h-4 text-[#8491A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
            {/* Filter by Type */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#8491A3]">Type:</span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8 px-2.5 rounded-xl border border-[#DCE3EC] text-xs bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
              >
                <option value="ALL">All Types</option>
                <option value="ENTERPRISE">Enterprise</option>
                <option value="SELF_SERVICE">Platform-Based Modernization</option>
                <option value="STANDARD">Standard</option>
                <option value="PARTNER">Partner</option>
              </select>
            </div>

            {/* Sort Order */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#8491A3]">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="h-8 px-2.5 rounded-xl border border-[#DCE3EC] text-xs bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
              >
                <option value="date_desc">Newest First</option>
                <option value="date_asc">Oldest First</option>
                <option value="name_asc">Name (A-Z)</option>
                <option value="name_desc">Name (Z-A)</option>
              </select>
            </div>

            {/* Status Filter (Responsive: buttons on wide, dropdown on narrow) */}
            <ResponsiveOptionFilter
              label="Status"
              ariaLabel="Organization status filter"
              collapseBelow={680}
              showIcon={false}
              value={statusFilter}
              onChange={(st) => setStatusFilter(st)}
              options={[
                { value: 'ALL', label: 'All', dropdownLabel: 'All statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'TRIAL', label: 'Trial' },
                { value: 'SUSPENDED', label: 'Suspended' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Organisations Table */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] overflow-hidden shadow-2xs">
        <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
          <table className="w-full text-left border-collapse text-xs table-auto">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 text-left whitespace-nowrap min-w-[220px]">Organisation Name</th>
                <th className="py-3 px-4 text-left whitespace-nowrap min-w-[140px]">Type</th>
                <th className="py-3 px-4 text-right whitespace-nowrap min-w-[80px]">Members</th>
                <th className="py-3 px-4 text-right whitespace-nowrap min-w-[80px]">Projects</th>
                <th className="py-3 px-4 text-center whitespace-nowrap min-w-[90px]">Status</th>
                <th className="py-3 px-4 text-left whitespace-nowrap min-w-[110px]">Created Date</th>
                <th className="py-3 px-4 text-center whitespace-nowrap min-w-[180px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EC]" aria-live="polite" aria-busy={loading}>
              {loading ? (
                <tr>
                  <td colSpan={7} className="align-middle py-12 text-center text-slate-500 font-medium">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin" />
                      <span>Loading tenant organisations...</span>
                    </div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={7} className="align-middle py-12 text-center text-slate-500 font-medium">
                    The organisation directory could not be loaded. Use Refresh to try again.
                  </td>
                </tr>
              ) : filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="align-middle py-12 text-center text-slate-500 font-medium">
                    <Building className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                    {organizations.length === 0
                      ? 'No organisations are available yet.'
                      : 'No organisations match your search criteria.'}
                  </td>
                </tr>
              ) : (
                paginatedOrgs.map((org) => {
                  const projectCount = org.projectCount ?? 0;
                  const memberCount = org.memberCount ?? org.members?.length ?? 0;
                  const isInternalOrg =
                    org.domain === 'alsm.internal' || org.name.toLowerCase().includes('internal operations');
                  const rowActions: TableActionItem[] = [
                    ...(canImpersonate
                      ? [
                          {
                            key: 'support-view',
                            label: 'Support View',
                            icon: <Eye className="w-3.5 h-3.5" />,
                            variant: 'primary' as const,
                            disabled: true,
                            title: SUPPORT_VIEW_UNAVAILABLE_MESSAGE,
                            onClick: () => undefined,
                          },
                        ]
                      : []),
                    {
                      key: 'details',
                      label: 'Details',
                      variant: 'outline',
                      onClick: () => navigate(`/admin/organizations/${org.id}`),
                    },
                    ...(canManageOrganizations
                      ? [
                          {
                            key: 'delete',
                            label: 'Delete Organisation',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            variant: 'danger' as const,
                            disabled: isInternalOrg,
                            title: isInternalOrg
                              ? 'Internal ALSM operations organisation cannot be deleted'
                              : `Delete "${org.name}"`,
                            onClick: () => {
                              setDeleteTargetOrg(org);
                              setDeleteError(null);
                            },
                          },
                        ]
                      : []),
                  ];
                  return (
                    <tr
                      key={org.id}
                      onClick={() => navigate(`/admin/organizations/${org.id}`)}
                      className="hover:bg-blue-50/40 transition-colors group cursor-pointer"
                    >
                      <td className="py-3 px-4 align-middle min-w-[220px]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#244A70] flex items-center justify-center font-bold text-xs shrink-0">
                            {org.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="group-hover:text-[#244A70] transition-colors font-semibold text-[#17263A] truncate">
                              {org.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-medium flex items-center gap-2 mt-0.5">
                              <span className="font-mono text-slate-500 whitespace-nowrap" title={org.id}>
                                {org.id}
                              </span>
                              {org.contactEmail && (
                                <span className="inline-flex items-center gap-1 text-slate-600 truncate">
                                  <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{org.contactEmail}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle text-left whitespace-nowrap min-w-[140px]">
                        {renderOrganizationType(org.type)}
                      </td>
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap tabular-nums text-[#17263A] font-semibold min-w-[80px]">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#8491A3] shrink-0" />
                          <span>{memberCount}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap tabular-nums text-[#17263A] font-semibold min-w-[80px]">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <FolderKanban className="w-3.5 h-3.5 text-[#244A70] shrink-0" />
                          <span>{projectCount}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap min-w-[90px]">
                        {getStatusBadge(org.status)}
                      </td>
                      <td className="py-3 px-4 align-middle text-left whitespace-nowrap tabular-nums text-slate-500 min-w-[110px]">
                        {new Date(org.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap min-w-[180px]" onClick={(e) => e.stopPropagation()}>
                        <TableActions actions={rowActions} maxVisible={2} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {!loading && filteredOrgs.length > 0 && (
          <div className="p-3.5 bg-white border-t border-[#DCE3EC] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Showing <strong className="font-semibold text-slate-900">{(currentPage - 1) * pageSize + 1}</strong> to{' '}
                <strong className="font-semibold text-slate-900">{Math.min(currentPage * pageSize, filteredOrgs.length)}</strong> of{' '}
                <strong className="font-semibold text-slate-900">{filteredOrgs.length}</strong> organisations
              </span>
              <span className="text-slate-300 mx-1">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(parseInt(e.target.value) || 10);
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#DCE3EC] bg-white text-slate-700 text-xs font-semibold outline-none focus:border-focus cursor-pointer shadow-2xs"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-[#DCE3EC] bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F8FAFC] transition-colors cursor-pointer shadow-2xs"
                title="Previous Page"
                aria-label="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                  if (
                    totalPages <= 7 ||
                    pageNum === 1 ||
                    pageNum === totalPages ||
                    (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                  ) {
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-7 h-7 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          currentPage === pageNum
                            ? 'bg-primary text-white shadow-2xs'
                            : 'bg-white border border-[#DCE3EC] text-slate-700 hover:bg-[#F8FAFC] shadow-2xs'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  }
                  if (
                    (pageNum === 2 && currentPage > 3) ||
                    (pageNum === totalPages - 1 && currentPage < totalPages - 2)
                  ) {
                    return (
                      <span key={pageNum} className="px-1 text-slate-400">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}
              </div>

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-[#DCE3EC] bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F8FAFC] transition-colors cursor-pointer shadow-2xs"
                title="Next Page"
                aria-label="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2-Step Provisioning Modal: New Enterprise Org (Requirement C) */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => {
          if (submitting) return;
          setShowCreateModal(false);
          setCreateStep(1);
        }}
        title={createStep === 1 ? 'Provision Enterprise Organisation (Step 1/2)' : 'Review & Confirm Provisioning (Step 2/2)'}
      >
        {createStep === 1 ? (
          <form onSubmit={handleProceedToReview} noValidate className="space-y-4">
            <p className="text-xs text-[#8491A3]">
              Configure customer tenant parameters, contact details, and initial engagement level.
            </p>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">Company / Org Name *</label>
                <Input
                  required
                  placeholder="Global FinTech Solutions Inc."
                  value={newOrg.name}
                  onChange={(e) => setNewOrg({ ...newOrg, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">Primary Domain</label>
                <Input
                  placeholder="fintechsolutions.com"
                  value={newOrg.domain}
                  onChange={(e) => setNewOrg({ ...newOrg, domain: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">Organisation Admin Email *</label>
              <Input
                required
                type="email"
                placeholder="admin@fintechsolutions.com"
                value={newOrg.adminEmail}
                onChange={(e) => setNewOrg({ ...newOrg, adminEmail: e.target.value })}
              />
              <span className="text-[11px] text-[#8491A3] mt-0.5 block">
                Standard format required (e.g. user@company.com). Will receive administrative ownership.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">Engagement Type *</label>
                <select
                  value={newOrg.engagementType}
                  onChange={(e) => setNewOrg({ ...newOrg, engagementType: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3EC] rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-focus"
                >
                  {(engagementTypes.filter((type) => type.isActive).length
                    ? engagementTypes.filter((type) => type.isActive).map((type) => type.name)
                    : ['Trial', 'Enterprise Pilot', 'Enterprise Production']
                  ).map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">Trial Period (Days)</label>
                <NumericInput
                  integer
                  min={1}
                  max={3650}
                  required
                  validateOnBlur
                  value={newOrg.trialDays}
                  onValueChange={(trialDays) => setNewOrg({ ...newOrg, trialDays })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => setShowCreateModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="bg-primary hover:bg-primary-hover text-white"
              >
                <span>Continue to Review</span>
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 text-[#17263A] space-y-2">
              <span className="font-bold text-xs uppercase tracking-wide text-[#244A70] block">
                Provisioning Summary Verification
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[#8491A3]">Company Name:</span>
                  <div className="font-semibold text-[#17263A]">{newOrg.name}</div>
                </div>
                <div>
                  <span className="text-[#8491A3]">Admin Email:</span>
                  <div className="font-semibold text-[#17263A]">{newOrg.adminEmail}</div>
                </div>
                <div>
                  <span className="text-[#8491A3]">Engagement Plan:</span>
                  <div className="font-semibold text-emerald-700">{newOrg.engagementType}</div>
                </div>
                <div>
                  <span className="text-[#8491A3]">Primary Domain:</span>
                  <div className="font-semibold text-[#17263A]">{newOrg.domain || 'Auto-generated'}</div>
                </div>
              </div>
            </div>

            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-[11px] leading-relaxed">
              The organisation and its initial administrator will be created. If the email is new, the administrator receives a secure, expiring link to set a password.
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex justify-between gap-2 pt-3 border-t border-[#DCE3EC]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => setCreateStep(1)}
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                Back to Edit
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={submitting}
                  onClick={handleConfirmProvisioning}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  {submitting ? 'Provisioning...' : 'Confirm & Provision Organisation'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTargetOrg)}
        onClose={() => {
          if (!isDeleting) {
            setDeleteTargetOrg(null);
            setDeleteError(null);
          }
        }}
        title="Delete Organisation"
      >
        {deleteTargetOrg && (
          <div className="space-y-4">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-rose-900">Are you sure you want to delete this organisation?</p>
                <p className="mt-1 text-rose-700">
                  This action will permanently delete the organisation tenant and archive any associated projects. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Organisation Name:</span>
                <span className="font-semibold text-slate-800">{deleteTargetOrg.name}</span>
              </div>
              {deleteTargetOrg.domain && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Domain:</span>
                  <span className="font-mono text-slate-700">{deleteTargetOrg.domain}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Engagement Type:</span>
                <span className="font-medium text-slate-700">{deleteTargetOrg.engagementType || 'Trial'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Active Projects:</span>
                <span className="font-medium text-slate-700">{deleteTargetOrg.projectCount ?? 0} projects</span>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDeleteTargetOrg(null);
                  setDeleteError(null);
                }}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Organisation
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default OrganizationsPage;
