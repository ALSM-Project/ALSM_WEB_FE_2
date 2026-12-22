import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  FolderKanban,
  Building2,
  Plus,
  Search,
  RefreshCw,
  Play,
  UploadCloud,
  CheckCircle2,
  Clock,
  Users,
  AlertCircle,
  PackageCheck,
  Sparkles,
  ShieldAlert,
  FolderDown,
} from 'lucide-react';
import { partnersApi } from '../../api/partners.api';
import { Partner, PartnerProject, ConversionType } from '../../types/partner.types';
import { PartnerStatusBadge } from '../../components/PartnerStatusBadge';
import { ProgressBar } from '../../components/ProgressBar';
import { CreatePartnerProjectModal } from '../../components/CreatePartnerProjectModal';
import { CreateDemoProjectModal } from '../../components/CreateDemoProjectModal';
import { Button, Input, Pagination } from '@/shared/ui';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSupportView } from '@/features/admin/context/SupportViewContext';
import { contractsApi } from '@/features/contracts/api/contracts.api';
import { adminApi, OrganizationDto } from '@/features/admin/api/admin.api';

export const PartnerProjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const canCreateDemo = user ? hasPermission('projects.demo.create') : true;
  const canViewDemo = user ? hasPermission('projects.demo.view') : true;
  const { isSupportReadOnly, supportOrg } = useSupportView();

  const [projects, setProjects] = useState<PartnerProject[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ConversionType>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'CUSTOMER' | 'DEMO'>(
    searchParams.get('scope') === 'demo' ? 'DEMO' : 'ALL'
  );
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, typeFilter, statusFilter, scopeFilter]);

  useEffect(() => {
    if (searchParams.get('scope') === 'demo') {
      setScopeFilter('DEMO');
    }
  }, [searchParams]);

  const loadData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [allProjects, allPartners, contractsRes, fetchedOrgs] = await Promise.all([
        partnersApi.getProjects(),
        partnersApi.getPartners(),
        contractsApi.listContracts({ limit: 100 }).catch(() => ({ items: [] as any[] })),
        adminApi.getOrganizations().catch(() => [] as OrganizationDto[]),
      ]);

      // Load stored demo projects
      let storedDemos: PartnerProject[] = [];
      try {
        const raw = localStorage.getItem('alsm_demo_projects');
        if (raw) storedDemos = JSON.parse(raw);
      } catch {
        // Ignore parse error
      }

      const contractsList = Array.isArray(contractsRes) ? contractsRes : (contractsRes?.items || []);
      const managedContractNumbers = new Set<string>();
      const managedContractOrgIds = new Set<string>();

      contractsList.forEach((c: any) => {
        const mode = (c?.serviceMode || '').toUpperCase();
        const type = (c?.contractType || '').toUpperCase();
        const isType2 =
          mode === 'WE_CONVERT_FOR_YOU' ||
          mode === 'MANAGED' ||
          mode.includes('MANAGED') ||
          type === 'MANAGED_CONVERSION_SOW' ||
          type === 'WE_CONVERT_FOR_YOU';

        if (isType2) {
          if (c.contractNumber) managedContractNumbers.add(c.contractNumber);
          if (c.organizationId) managedContractOrgIds.add(String(c.organizationId));
        }
      });

      const partnerOrgIds = new Set<string>(managedContractOrgIds);
      allPartners.forEach((p) => partnerOrgIds.add(String(p.id)));
      (fetchedOrgs || []).forEach((o) => {
        if (!o.id) return;
        const mode = (o.serviceMode || '').toUpperCase();
        const eng = (o.engagementType || '').toUpperCase();
        if (
          mode === 'WE_CONVERT_FOR_YOU' ||
          mode === 'ALSM_MANAGED' ||
          mode === 'MANAGED' ||
          eng.includes('MANAGED') ||
          eng.includes('MODERNIZATION')
        ) {
          partnerOrgIds.add(String(o.id));
        }
      });

      const hasContractContext = managedContractNumbers.size > 0 || partnerOrgIds.size > 0;

      const orgMap = new Map<string, any>();
      (fetchedOrgs || []).forEach((o) => {
        if (o.id) orgMap.set(o.id, o);
      });
      allPartners.forEach((p) => {
        if (p.id) orgMap.set(p.id, p);
      });

      // MANDATORY BUSINESS RULE: Partner Projects page strictly displays ONLY projects under
      // Contract Type 2: MANAGED MODERNIZATION SERVICES.
      // Self-service projects, Personal Workspaces, and uncontracted accounts are strictly excluded.
      const managedOnly = allProjects
        .filter((p: any) => {
          // Strictly exclude explicit self-service projects and personal workspaces
          if (p.serviceType === 'SELF_SERVICE') return false;
          const pMode = (p.serviceMode || '').toUpperCase();
          if (
            pMode === 'CUSTOMER_SELF_SERVICE' ||
            pMode === 'SELF_SERVICE_CONVERSION' ||
            pMode === 'SELF_SERVICE'
          ) {
            return false;
          }
          if (p.partnerName === 'Personal Workspace' || p.partnerName?.toLowerCase().includes('personal')) {
            return false;
          }

          // 1. Explicitly tagged as MANAGED service type / service mode
          if (
            p.serviceType === 'MANAGED' ||
            pMode === 'WE_CONVERT_FOR_YOU' ||
            pMode === 'ALSM_MANAGED' ||
            pMode === 'MANAGED'
          ) {
            return true;
          }

          // 2. Bound to a known Contract Type 2 number
          if (p.contractNumber && managedContractNumbers.has(p.contractNumber)) {
            return true;
          }

          // 3. Organization is enrolled in Contract Type 2 (Managed Modernization Services)
          if (p.organizationId && partnerOrgIds.has(String(p.organizationId))) {
            return true;
          }
          if (p.partnerId && partnerOrgIds.has(String(p.partnerId))) {
            return true;
          }

          // Fallback if no contract context is available (e.g. offline unit test fixtures)
          if (!hasContractContext) {
            if (p.partnerName && !p.partnerName.toLowerCase().includes('personal') && p.partnerName !== 'Not linked to a partner') {
              return true;
            }
          }

          return false;
        })
        .map((p) => {
          const org = orgMap.get(p.organizationId) || orgMap.get(p.partnerId);
          const resolvedPartner =
            p.partnerName && p.partnerName !== 'Not linked to a partner'
              ? p.partnerName
              : org?.name || p.partnerName || 'Enterprise Partner';
          return {
            ...p,
            partnerName: resolvedPartner,
            partnerId: p.partnerId || p.organizationId || (org?.id ?? ''),
          };
        });

      // Merge and deduplicate
      const projectMap = new Map<string, PartnerProject>();
      managedOnly.forEach((p) => projectMap.set(p.id, p));
      storedDemos.forEach((d) => projectMap.set(d.id, d));

      setProjects(Array.from(projectMap.values()));
      setPartners(allPartners);
    } catch (err) {
      setProjects([]);
      setLoadError(err instanceof Error ? err.message : 'The projects could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Scope projects strictly to Team Lead-assigned projects when logged in as Conversion Staff only
  const scopedProjects = useMemo(() => {
    const rawRoles = Array.isArray(user?.roles)
      ? user.roles
      : (user as { role?: string } | null)?.role
        ? [(user as { role?: string }).role]
        : [];
    const normalizedRoles = rawRoles
      .map((r: unknown) =>
        typeof r === 'string'
          ? r.trim().toUpperCase()
          : r && typeof r === 'object'
            ? String((r as { key?: string; id?: string; name?: string }).key || (r as { id?: string }).id || (r as { name?: string }).name || '').trim().toUpperCase()
            : ''
      )
      .filter(Boolean);

    const hasOversightRole = Boolean(
      user?.isPlatformAdmin ||
        normalizedRoles.some((r) =>
          [
            'ADMIN',
            'PLATFORM_ADMIN',
            'SYSTEM_ADMIN',
            'TEAM_LEAD',
            'INTERNAL_SUPPORT',
            'SUPPORT',
            'SALES_MANAGER',
            'INTERNAL_SALES',
            'VP_OF_SALES',
            'SALES_VP',
          ].includes(r)
        )
    );

    const isConversionStaffOnly =
      Boolean(user?.id) &&
      !hasOversightRole &&
      normalizedRoles.some((r) => r === 'CONVERSION_STAFF' || r === 'STAFF');

    if (!isConversionStaffOnly || !user?.id) {
      return projects;
    }

    const currentUserId = String(user.id);
    const currentFullName = (user.fullName || '').trim().toLowerCase();
    const currentEmail = (user.email || '').trim().toLowerCase();

    return projects.filter((p) => {
      if (p.isDemo) return canViewDemo;
      if (p.assignedStaffId) {
        return String(p.assignedStaffId) === currentUserId;
      }
      if (p.assignedStaffName) {
        const assignedName = p.assignedStaffName.trim().toLowerCase();
        return Boolean(
          (currentFullName && assignedName === currentFullName) ||
            (currentEmail && assignedName === currentEmail)
        );
      }
      return false;
    });
  }, [projects, user, canViewDemo]);

  // Compute metrics
  const totalProjects = scopedProjects.length;
  const activeCount = scopedProjects.filter(
    (p) => p.status === 'IN_PROGRESS' || p.status === 'NOT_STARTED' || p.status === 'DRAFT'
  ).length;
  const readyForExportCount = scopedProjects.filter((p) => p.status === 'READY_FOR_EXPORT').length;
  const completedCount = scopedProjects.filter(
    (p) => p.status === 'COMPLETED' || p.isExported
  ).length;

  // Filter logic
  const filteredProjects = scopedProjects.filter((p) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      p.name.toLowerCase().includes(term) ||
      p.partnerName.toLowerCase().includes(term) ||
      (p.targetFramework && p.targetFramework.toLowerCase().includes(term)) ||
      p.id.toLowerCase().includes(term);

    const matchesType = typeFilter === 'ALL' || p.conversionType === typeFilter;

    let matchesStatus = true;
    if (statusFilter === 'ACTIVE') {
      matchesStatus =
        p.status === 'IN_PROGRESS' || p.status === 'NOT_STARTED' || p.status === 'DRAFT';
    } else if (statusFilter === 'READY') {
      matchesStatus = p.status === 'READY_FOR_EXPORT';
    } else if (statusFilter === 'COMPLETED') {
      matchesStatus = p.status === 'COMPLETED' || Boolean(p.isExported);
    } else if (statusFilter !== 'ALL') {
      matchesStatus = p.status === statusFilter;
    }

    let matchesScope = true;
    if (scopeFilter === 'DEMO') {
      matchesScope = Boolean(p.isDemo);
    } else if (scopeFilter === 'CUSTOMER') {
      matchesScope = !p.isDemo;
    }

    return matchesSearch && matchesType && matchesStatus && matchesScope;
  });

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
          {loadError}
        </div>
      )}
      {/* 1. Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#17263A]">
            Partner Projects
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            to="/partners"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 text-[#244A70]" />
            Partner Directory
          </Link>

          <button
            onClick={() => {
              partnersApi.invalidateCache?.();
              void loadData();
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin text-[#244A70]' : ''}`} />
            Refresh
          </button>

          {/* Create Demo Project Sandbox Action */}
          {canCreateDemo && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDemoModalOpen(true)}
              disabled={isSupportReadOnly}
              title={isSupportReadOnly ? 'Disabled in Read-Only Support View' : 'Create internal demo project'}
              className="text-xs flex items-center gap-1.5 border-purple-200 text-purple-900 bg-purple-50/70 hover:bg-purple-100 shadow-2xs disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-700" />
              Create Demo Project
            </Button>
          )}

          {hasPermission('partner_project.create') && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateModalOpen(true)}
              disabled={isSupportReadOnly}
              title={isSupportReadOnly ? 'Disabled in Read-Only Support View' : 'Create new partner project'}
              className="text-xs flex items-center gap-1.5 bg-primary hover:bg-[#244A70] shadow-2xs disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              New Partner Project
            </Button>
          )}
        </div>
      </div>

      {/* Support View Notice if active */}
      {isSupportReadOnly && supportOrg && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            <strong>Read-Only Support View Active for {supportOrg.name}.</strong> You are browsing customer projects in inspection mode. Project creation, file upload, and modification actions are disabled.
          </span>
        </div>
      )}

      {/* 2. KPI Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Partner Projects */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setStatusFilter('ALL');
            setTypeFilter('ALL');
            setScopeFilter('ALL');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              setStatusFilter('ALL');
              setTypeFilter('ALL');
              setScopeFilter('ALL');
            }
          }}
          className={`bg-white rounded-lg border p-4 shadow-xs cursor-pointer transition-all hover:border-[#244A70] ${
            statusFilter === 'ALL' && typeFilter === 'ALL' && scopeFilter === 'ALL'
              ? 'border-[#244A70] ring-2 ring-[#244A70]/15'
              : 'border-[#DCE3EC]'
          }`}
          title="Click to view all projects"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Partner Projects</span>
            <FolderKanban className="w-4 h-4 text-[#244A70]" />
          </div>
          <div className="text-2xl font-bold text-[#17263A] mt-2">{totalProjects}</div>
          <div className="text-xs text-slate-600 font-medium mt-1">Managed Modernization Services</div>
        </div>

        {/* In Active Conversion */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusFilter('ACTIVE')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setStatusFilter('ACTIVE');
          }}
          className={`bg-white rounded-lg border p-4 shadow-xs cursor-pointer transition-all hover:border-brand-muted ${
            statusFilter === 'ACTIVE'
              ? 'border-blue-500 ring-2 ring-blue-400/20 bg-blue-50/10'
              : 'border-[#DCE3EC]'
          }`}
          title="Click to filter active projects"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-800 uppercase tracking-wider">In Active Conversion</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-700 mt-2">{activeCount}</div>
          <div className="text-xs text-blue-800 font-medium mt-1">Undergoing transformation & testing</div>
        </div>

        {/* Ready for Code Export */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusFilter('READY')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setStatusFilter('READY');
          }}
          className={`bg-white rounded-lg border p-4 shadow-xs cursor-pointer transition-all hover:border-amber-500 ${
            statusFilter === 'READY'
              ? 'border-amber-500 ring-2 ring-amber-400/20 bg-amber-50/10'
              : 'border-[#DCE3EC]'
          }`}
          title="Click to filter ready for export"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">Ready for Code Export</span>
            <PackageCheck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2">{readyForExportCount}</div>
          <div className="text-xs text-amber-800 font-medium mt-1">Passed validation quality criteria</div>
        </div>

        {/* Completed & Shipped */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusFilter('COMPLETED')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setStatusFilter('COMPLETED');
          }}
          className={`bg-white rounded-lg border p-4 shadow-xs cursor-pointer transition-all hover:border-emerald-500 ${
            statusFilter === 'COMPLETED'
              ? 'border-emerald-500 ring-2 ring-emerald-400/20 bg-emerald-50/10'
              : 'border-[#DCE3EC]'
          }`}
          title="Click to filter completed & delivered bundles"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Completed & Delivered</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">{completedCount}</div>
          <div className="text-xs text-emerald-800 font-medium mt-1">Export bundle delivered to partner</div>
        </div>
      </div>

      {/* 3. Search and Filters Bar */}
      <div className="space-y-3 bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-64 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8491A3] pointer-events-none shrink-0" />
            <Input
              placeholder="Search by project name, partner, target stack..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 py-0 pl-9 text-xs border-slate-200 rounded-md shadow-xs"
            />
          </div>

          {/* Scope Filters: All vs Customer vs Demo */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {[
              { key: 'ALL', label: 'All Projects' },
              { key: 'CUSTOMER', label: 'Customer Projects' },
              ...(canViewDemo ? [{ key: 'DEMO', label: 'Demo Sandboxes' }] : []),
            ].map((sc) => (
              <button
                key={sc.key}
                type="button"
                onClick={() => setScopeFilter(sc.key as any)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  scopeFilter === sc.key
                    ? 'bg-white text-[#17263A] shadow-2xs'
                    : 'text-slate-600 hover:text-[#17263A]'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {[
              { key: 'ALL', label: `All (${totalProjects})` },
              { key: 'ACTIVE', label: `Active (${activeCount})` },
              { key: 'READY', label: `Ready for Export (${readyForExportCount})` },
              { key: 'COMPLETED', label: `Delivered (${completedCount})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-white text-[#17263A] shadow-2xs'
                    : 'text-slate-600 hover:text-[#17263A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Filter: Conversion Stack */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Conversion Pipeline:</span>
            <div className="flex items-center gap-1">
              {[
                { key: 'ALL', label: 'All Pipelines' },
                { key: 'BMS_DSPF_TO_FRONTEND', label: 'BMS/DSPF to React' },
                { key: 'COBOL_TO_JAVA', label: 'COBOL to Java' },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setTypeFilter(p.key as any)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                    typeFilter === p.key
                      ? 'bg-primary text-white font-semibold'
                      : 'bg-white border border-[#DCE3EC] text-slate-600 hover:text-[#17263A] font-medium'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-slate-600 font-medium">
            Showing <strong className="text-[#17263A] font-bold">{filteredProjects.length}</strong> of{' '}
            {totalProjects} projects
          </div>
        </div>
      </div>

      {/* 4. Partner Projects Table */}
      <div className="alsm-table-container rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="alsm-table w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4 text-left whitespace-nowrap">Project & Stack</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Associated Partner</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Supervising Lead</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Allocated Staff</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Conversion Progress</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Status & Delivery</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="align-middle py-12 text-center text-[#8491A3]">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin" />
                      <span>Loading partner modernization projects...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="align-middle py-12 text-center text-[#8491A3]">
                    <FolderKanban className="w-8 h-8 mx-auto text-[#8491A3]/40 mb-2" />
                    No partner projects found matching the filter criteria.
                  </td>
                </tr>
              ) : (
                filteredProjects
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((p) => {
                  return (
                    <tr
                      key={p.id}
                      onClick={() => navigate(`/partners/projects/${p.id}/workspace`)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                      title="Click to open Conversion Workspace"
                    >
                      {/* Project Name & Target Framework */}
                      <td className="py-3 px-4 align-middle">
                        <div className="font-semibold text-[#17263A] group-hover:text-[#244A70] transition-colors flex items-center gap-1.5 flex-wrap">
                          <span>{p.name}</span>
                          {p.isDemo && (
                            <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200 whitespace-nowrap">
                              DEMO SANDBOX
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/80 whitespace-nowrap">
                            {p.conversionType === 'COBOL_TO_JAVA' ? 'COBOL → Java' : 'BMS/DSPF → React'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-medium mt-0.5 truncate max-w-xs">
                          {p.targetFramework}
                        </p>
                      </td>

                      {/* Associated Partner */}
                      <td className="py-3 px-4 align-middle text-left" onClick={(e) => e.stopPropagation()}>
                        <Link
                          to={`/partners/${p.partnerId}`}
                          className="font-semibold text-[#17263A] hover:text-link-hover inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Building2 className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span>{p.partnerName}</span>
                        </Link>
                        <span className="text-xs font-mono text-slate-600 font-medium block mt-0.5 whitespace-nowrap">
                          {p.partnerId}
                        </span>
                      </td>

                      {/* Supervising Team Lead */}
                      <td className="py-3 px-4 align-middle text-left whitespace-nowrap">
                        {p.assignedTeamLeadName ? (
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-blue-100 text-[#244A70] flex items-center justify-center text-xs font-bold shrink-0">
                              {p.assignedTeamLeadName.charAt(0)}
                            </div>
                            <span className="font-semibold text-[#17263A] truncate max-w-[120px]">
                              {p.assignedTeamLeadName}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 whitespace-nowrap">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            Awaiting Lead
                          </span>
                        )}
                      </td>

                      {/* Allocated Conversion Staff */}
                      <td className="py-3 px-4 align-middle text-left whitespace-nowrap">
                        {p.assignedStaffName ? (
                          <div className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-[#244A70] shrink-0" />
                            <span className="font-medium text-[#17263A] truncate max-w-[130px]">
                              {p.assignedStaffName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic text-xs font-medium">Unallocated</span>
                        )}
                      </td>

                      {/* Conversion Progress */}
                      <td className="py-3 px-4 align-middle text-right tabular-nums">
                        <div className="space-y-1 min-w-[140px] max-w-[180px] ml-auto">
                          {(p.screensTotal > 0 || p.programsTotal > 0) ? (
                            <>
                              <div className="flex items-center justify-end text-xs text-slate-600 font-medium mb-0.5 tabular-nums whitespace-nowrap">
                                <span>
                                  {p.screensTotal > 0 && `${p.screensCompleted}/${p.screensTotal} screens`}
                                  {p.screensTotal > 0 && p.programsTotal > 0 && ' · '}
                                  {p.programsTotal > 0 && `${p.programsCompleted}/${p.programsTotal} programs`}
                                </span>
                              </div>
                              <ProgressBar
                                screensCompleted={p.screensCompleted}
                                screensTotal={p.screensTotal}
                                programsCompleted={p.programsCompleted}
                                programsTotal={p.programsTotal}
                                showLabels={false}
                              />
                            </>
                          ) : (
                            <span className="text-xs text-slate-500 italic font-medium">No items queued</span>
                          )}
                        </div>
                      </td>

                      {/* Status & Delivery */}
                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1">
                          <PartnerStatusBadge status={p.status} />
                          {p.isExported && (
                            <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Export Delivered
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 font-medium tabular-nums whitespace-nowrap">
                            Updated: {new Date(p.lastUpdated).toLocaleDateString()}
                          </div>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <Link
                            to={`/partners/projects/${p.id}/workspace?tab=files`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold hover:bg-amber-100 transition-colors shadow-2xs"
                            title="View & download all original source files submitted by customer"
                          >
                            <FolderDown className="w-3.5 h-3.5 text-amber-700" />
                            <span>Customer Files ({p.screensTotal || p.programsTotal || 0})</span>
                          </Link>

                          <Link
                            to={`/partners/projects/${p.id}/workspace`}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-primary text-white text-xs font-medium hover:bg-primary-hover transition-colors shadow-xs"
                            title="Open Full Conversion Workspace"
                          >
                            <Play className="w-3 h-3" />
                            Workspace
                          </Link>

                          {!isSupportReadOnly && (
                            <Link
                              to={`/partners/projects/${p.id}/upload`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-xs"
                              title="Upload source files"
                            >
                              <UploadCloud className="w-3.5 h-3.5 text-[#8491A3]" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {!loading && (
          <Pagination
            page={Math.min(currentPage, Math.max(1, Math.ceil(filteredProjects.length / pageSize)))}
            pageSize={pageSize}
            total={filteredProjects.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setCurrentPage(1);
            }}
            itemLabel="projects"
          />
        )}
      </div>

      {/* Create Partner Project Modal */}
      <CreatePartnerProjectModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        partnersList={partners}
        onSuccess={(newProject) => {
          setProjects((prev) => [newProject, ...prev]);
          navigate(`/partners/projects/${newProject.id}/upload`);
        }}
      />

      {/* Create Demo Project Sandbox Modal */}
      <CreateDemoProjectModal
        isOpen={isDemoModalOpen}
        onClose={() => setIsDemoModalOpen(false)}
        onSuccess={(newDemo) => {
          setProjects((prev) => [newDemo, ...prev]);
        }}
      />
    </div>
  );
};
export default PartnerProjectsPage;
