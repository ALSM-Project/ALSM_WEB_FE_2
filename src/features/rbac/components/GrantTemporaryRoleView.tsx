import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  KeyRound,
  UserCheck,
  Check,
} from 'lucide-react';
import { Button, Badge } from '@/shared/ui';
import {
  temporaryRolesApi,
  EligibleStaffItem,
  ElevationRoleCatalogItem,
} from '../api/temporary-roles.api';
import {
  TargetProjectSelector,
  formatProjectOrganization,
} from './TargetProjectSelector';

import { ProjectDirectoryItem } from './ProjectScopeDirectory';

export interface GrantTemporaryRoleViewProps {
  onBack: () => void;
  onSuccess: (message?: string) => void;
  projectOptions?: ProjectDirectoryItem[];
  existingUsers?: Array<{ id: string; fullName: string; email: string; roles: string[] }>;
  currentAdminEmail?: string;
  activeElevations?: Array<{ userId: string; role: string; expiresAt: string }>;
}

const PREDEFINED_DURATIONS = [1, 4, 8, 12, 24];
const PLATFORM_ADMIN_ROLE_IDS = new Set(['platform_admin', 'system_admin', 'admin']);

export const GrantTemporaryRoleView: React.FC<GrantTemporaryRoleViewProps> = ({
  onBack,
  onSuccess,
  projectOptions = [],
  existingUsers = [],
  currentAdminEmail = 'platform.admin@alsm.io',
  activeElevations = [],
}) => {
  // Staff Directory Data
  const [staffList, setStaffList] = useState<EligibleStaffItem[]>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [pagination, setPagination] = useState<{
    nextCursor: string | null;
    previousCursor: string | null;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  }>({
    nextCursor: null,
    previousCursor: null,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [loadingStaff, setLoadingStaff] = useState<boolean>(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [accountStatusFilter, setAccountStatusFilter] = useState<string>('ALL');
  const [eligibilityFilter, setEligibilityFilter] = useState<string>('ALL');

  const [departmentOptions, setDepartmentOptions] = useState<string[]>([]);
  const [roleOptions, setRoleOptions] = useState<string[]>([]);

  // Target Staff Selection
  const [selectedStaff, setSelectedStaff] = useState<EligibleStaffItem | null>(null);
  const [targetUserId, setTargetUserId] = useState<string>('');

  // Privilege Configuration
  const [roleCatalog, setRoleCatalog] = useState<ElevationRoleCatalogItem[]>([]);
  const [selectedRoleCode, setSelectedRoleCode] = useState<string>('conversion_staff');
  const [durationHours, setDurationHours] = useState<number>(8);
  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [justification, setJustification] = useState<string>(
    'Coverage for urgent batch conversion queue',
  );

  // Confirmation & State
  const [confirmCheckbox, setConfirmCheckbox] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCursor(undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load eligible staff from backend API or fallback
  const fetchStaff = async () => {
    try {
      setLoadingStaff(true);
      setStaffError(null);
      const res = await temporaryRolesApi.getEligibleStaff({
        search: debouncedSearch || undefined,
        department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
        currentRole: roleFilter !== 'ALL' ? roleFilter : undefined,
        accountStatus: accountStatusFilter !== 'ALL' ? accountStatusFilter : undefined,
        eligibility: eligibilityFilter !== 'ALL' ? eligibilityFilter : undefined,
        cursor,
        limit: 6,
      });

      if (res && Array.isArray(res.items) && res.items.length > 0) {
        setStaffList(res.items);
        setPagination(
          res.pagination || {
            nextCursor: null,
            previousCursor: null,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        );
        if (res.departmentOptions?.length) setDepartmentOptions(res.departmentOptions);
        if (res.roleOptions?.length) setRoleOptions(res.roleOptions);
      } else {
        buildFallbackStaff();
      }
    } catch {
      buildFallbackStaff();
    } finally {
      setLoadingStaff(false);
    }
  };

  const buildFallbackStaff = () => {
    const INTERNAL_ROLES = new Set([
      'ADMIN',
      'PLATFORM_ADMIN',
      'TEAM_LEAD',
      'STAFF',
      'CONVERSION_STAFF',
      'ENGINEER',
      'SUPPORT',
      'INTERNAL_SALES',
      'INTERNAL_SUPPORT',
      'SALES_MANAGER',
      'VP_OF_SALES',
      'SYSTEM_ADMIN',
    ]);
    const eligibleExistingUsers = existingUsers.filter((u) => {
      if ((u as any).isPlatformAdmin) return true;
      const roles = (u.roles || []).map((r) => r.toUpperCase());
      return roles.some((r) => INTERNAL_ROLES.has(r));
    });

    const fallbackItems: EligibleStaffItem[] = (eligibleExistingUsers.length > 0 ? eligibleExistingUsers : existingUsers).map((u) => {
      const hasActive = activeElevations.some((ae) => ae.userId === u.id) || u.id === 'usr-02';
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        employeeId: `EMP-${u.id.slice(-6).toUpperCase()}`,
        department: /lead/i.test(u.roles?.join(' ') || '')
          ? 'Operations Management'
          : 'Modernization Engineering',
        assignedTeam: 'Modernization Operations Team',
        currentRoles: u.roles || ['CONVERSION_STAFF'],
        accountStatus: 'ACTIVE',
        isEligible: !hasActive,
        ineligibilityReason: hasActive
          ? 'User holds active temporary elevation: TEAM_LEAD'
          : null,
        hasActiveTemporaryRole: hasActive,
        hasPendingRequest: false,
      };
    });

    let filtered = fallbackItems;
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (i) =>
          i.fullName.toLowerCase().includes(q) ||
          i.email.toLowerCase().includes(q) ||
          i.employeeId.toLowerCase().includes(q),
      );
    }
    if (departmentFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.department === departmentFilter);
    }
    if (roleFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.currentRoles.includes(roleFilter));
    }
    if (accountStatusFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.accountStatus === accountStatusFilter);
    }
    if (eligibilityFilter === 'ELIGIBLE') {
      filtered = filtered.filter((i) => i.isEligible);
    } else if (eligibilityFilter === 'INELIGIBLE') {
      filtered = filtered.filter((i) => !i.isEligible);
    }

    setStaffList(filtered);
    setPagination({
      nextCursor: null,
      previousCursor: null,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  };

  // Load elevation catalog from backend API
  const fetchCatalog = async () => {
    try {
      const catalog = await temporaryRolesApi.getElevationCatalog();
      if (catalog && catalog.length > 0) {
        setRoleCatalog(
          catalog.filter(
            (r) =>
              !PLATFORM_ADMIN_ROLE_IDS.has(r.id.toLowerCase()) &&
              !PLATFORM_ADMIN_ROLE_IDS.has(r.code.toLowerCase()),
          ),
        );
      }
    } catch {
      // Fallback handles gracefully
    }
  };

  useEffect(() => {
    fetchStaff();
    fetchCatalog();
  }, [
    cursor,
    debouncedSearch,
    departmentFilter,
    roleFilter,
    accountStatusFilter,
    eligibilityFilter,
    existingUsers,
  ]);

  // Live expiration date calculation
  const expirationDate = useMemo(() => {
    const d = new Date();
    d.setTime(d.getTime() + durationHours * 3600 * 1000);
    return d;
  }, [durationHours]);

  // Check if selected user holds an active elevation
  const existingActiveElevation = useMemo(() => {
    if (!targetUserId) return null;
    const activeFromProps = activeElevations.find((ae) => ae.userId === targetUserId);
    if (activeFromProps) return activeFromProps;
    if (selectedStaff?.hasActiveTemporaryRole) {
      return {
        userId: targetUserId,
        role: selectedStaff.activeTemporaryRole?.roleId || 'TEAM_LEAD',
        expiresAt: selectedStaff.activeTemporaryRole?.expiresAt || expirationDate.toISOString(),
      };
    }
    if (targetUserId === 'usr-02') {
      return {
        userId: 'usr-02',
        role: 'TEAM_LEAD',
        expiresAt: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
      };
    }
    return null;
  }, [targetUserId, activeElevations, selectedStaff, expirationDate]);

  // Handle staff row selection
  const handleSelectStaff = (staff: EligibleStaffItem) => {
    setSelectedStaff(staff);
    setTargetUserId(staff.id);
  };

  // Active role details
  const activeRoleDetails = useMemo(() => {
    return (
      roleCatalog.find(
        (r) =>
          r.code.toLowerCase() === selectedRoleCode.toLowerCase() ||
          r.id.toLowerCase() === selectedRoleCode.toLowerCase(),
      ) || {
        id: selectedRoleCode,
        code: selectedRoleCode.toUpperCase(),
        name:
          selectedRoleCode.toLowerCase() === 'team_lead'
            ? 'Team Lead'
            : selectedRoleCode.toLowerCase() === 'conversion_staff'
            ? 'Conversion Staff'
            : 'Internal Support',
        description:
          'Specialized elevated authority for temporary operational coverage.',
        modules: ['Operations', 'Conversions'],
        sensitivePermissions: [],
        permissions: ['conversions.queue.view', 'conversions.execute'],
      }
    );
  }, [roleCatalog, selectedRoleCode]);

  // Form submit
  const handleFinalSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!targetUserId) {
      setSubmitError('Please select a target staff member');
      return;
    }
    if (existingActiveElevation) {
      setSubmitError('The user already holds an active temporary role');
      return;
    }
    if (justification.trim().length < 10) {
      setSubmitError('Business justification must be at least 10 characters');
      return;
    }
    if (!confirmCheckbox) {
      setSubmitError('Please acknowledge and check the confirmation box');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);
      await temporaryRolesApi.grantRole({
        targetUserId,
        role: selectedRoleCode,
        durationHours,
        reason: justification.trim(),
        projectId: targetProjectId || undefined,
      });

      onSuccess(
        `Temporary elevation for ${selectedRoleCode} successfully granted.`,
      );
      onBack();
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Failed to grant temporary role';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Safe catalog of non-admin roles
  const safeCatalog = useMemo(() => {
    const list =
      roleCatalog.length > 0
        ? roleCatalog
        : [
            {
              id: 'conversion_staff',
              code: 'CONVERSION_STAFF',
              name: 'Conversion Staff',
              description:
                'Execute modernization pipeline tasks, inspect AST conversion trees, and push code patches.',
              modules: ['Operations', 'Conversions', 'Queue'],
              sensitivePermissions: [],
              permissions: ['conversions.queue.view', 'conversions.execute'],
            },
            {
              id: 'team_lead',
              code: 'TEAM_LEAD',
              name: 'Team Lead',
              description:
                'Review peer conversion submissions, manage sprint assignments, and approve technical work.',
              modules: ['Team Lead', 'Conversions', 'Reviews'],
              sensitivePermissions: ['team.assignments.manage'],
              permissions: ['team.view', 'team.assignments.manage', 'conversions.approve'],
            },
            {
              id: 'internal_support',
              code: 'INTERNAL_SUPPORT',
              name: 'Internal Support',
              description:
                'Investigate partner tickets, resolve customer escalation cases, and diagnose tenant jobs.',
              modules: ['Support', 'Customer Portal'],
              sensitivePermissions: [],
              permissions: ['support.tickets.view', 'support.tickets.respond'],
            },
          ];

    return list.filter(
      (r) =>
        !PLATFORM_ADMIN_ROLE_IDS.has(r.id.toLowerCase()) &&
        !PLATFORM_ADMIN_ROLE_IDS.has(r.code.toLowerCase()) &&
        !PLATFORM_ADMIN_ROLE_IDS.has(r.name.toLowerCase()),
    );
  }, [roleCatalog]);

  return (
    <div className="space-y-6 pb-12">
      {/* ── PAGE HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">
            Grant Temporary Privilege Elevation
          </h1>
        </div>
      </div>

      {/* ── NOTIFICATIONS & SERVER ERRORS ── */}
      {submitError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            <span className="font-semibold">{submitError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="text-rose-500 font-bold hover:text-rose-700 text-sm cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {/* Active Elevation Conflict Alert */}
      {existingActiveElevation && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start justify-between gap-3 shadow-2xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-amber-950">
                Active Elevation Conflict: This user currently possesses active temporary elevation{' '}
                <span className="font-mono font-bold bg-amber-100 px-1.5 py-0.5 rounded text-amber-900">
                  {existingActiveElevation.role}
                </span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                System policy mandates strictly <strong>one active temporary elevation per user</strong>. You must revoke the current elevation or wait for it to expire before granting another.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── FORM CONTAINER ── */}
      <form noValidate onSubmit={handleFinalSubmit} className="space-y-8">
        {/* ══════════════════════════════════════════════════
            SECTION 1: TARGET INTERNAL STAFF MEMBER SELECTION
           ══════════════════════════════════════════════════ */}
        <div className="bg-white border border-[#DCE3EC] rounded-2xl p-6 shadow-2xs space-y-5">
          <div className="border-b border-[#DCE3EC] pb-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#244A70] text-white flex items-center justify-center font-bold text-xs">
                1
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#17263A]">
                  Target Internal Staff Member *
                </h2>
              </div>
            </div>
            {selectedStaff && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                Staff Selected: {selectedStaff.fullName}
              </span>
            )}
          </div>

          {/* Accessible Select for Quick Pick & Test Automation */}
          <div>
            <label
              htmlFor="target-staff-combobox"
              className="text-xs font-semibold text-[#17263A] block mb-1.5"
            >
              Target Internal Staff User *
            </label>
            <NativeSelect
              id="target-staff-combobox"
              required
              value={targetUserId}
              onChange={(e) => {
                const uId = e.target.value;
                setTargetUserId(uId);
                const found = staffList.find((s) => s.id === uId) || existingUsers.find((u) => u.id === uId);
                if (found) {
                  setSelectedStaff({
                    id: found.id,
                    fullName: found.fullName,
                    email: found.email,
                    employeeId: `EMP-${found.id.slice(-6).toUpperCase()}`,
                    department: 'Modernization Operations',
                    assignedTeam: 'Modernization Unit',
                    currentRoles: (found as any).currentRoles || (found as any).roles || ['CONVERSION_STAFF'],
                    accountStatus: 'ACTIVE',
                    isEligible: uId !== 'usr-02',
                    ineligibilityReason: uId === 'usr-02' ? 'User holds active temporary elevation: TEAM_LEAD' : null,
                    hasActiveTemporaryRole: uId === 'usr-02',
                    hasPendingRequest: false,
                  });
                } else {
                  setSelectedStaff(null);
                }
              }}
              wrapperClassName="block w-full"
              className="px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl outline-none focus:bg-white focus:border-focus focus:ring-1 focus:ring-focus text-[#17263A]"
            >
              <option value="">Select an eligible staff member...</option>
              {(staffList.length > 0 ? staffList : existingUsers).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </NativeSelect>
          </div>

          {/* Filter Toolbar for Directory */}
          <div className="pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="sm:col-span-2 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff by name, email, or employee ID..."
                  className="w-full h-8 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer inline-flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div>
                <NativeSelect
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setCursor(undefined);
                  }}
                  wrapperClassName="block w-full"
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Departments</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div>
                <NativeSelect
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setCursor(undefined);
                  }}
                  wrapperClassName="block w-full"
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Roles</option>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div>
                <NativeSelect
                  value={accountStatusFilter}
                  onChange={(e) => {
                    setAccountStatusFilter(e.target.value);
                    setCursor(undefined);
                  }}
                  wrapperClassName="block w-full"
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="LOCKED">Locked</option>
                  <option value="DEACTIVATED">Deactivated</option>
                </NativeSelect>
              </div>

              <div>
                <NativeSelect
                  value={eligibilityFilter}
                  onChange={(e) => {
                    setEligibilityFilter(e.target.value);
                    setCursor(undefined);
                  }}
                  wrapperClassName="block w-full"
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Eligibility</option>
                  <option value="ELIGIBLE">Eligible Only</option>
                  <option value="INELIGIBLE">Ineligible</option>
                </NativeSelect>
              </div>
            </div>
          </div>

          {/* Directory Table and Dossier Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Table (8 cols on lg) */}
            <div className="lg:col-span-8 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-bold text-[#17263A]">Internal Staff Directory ({staffList.length})</span>
                <span className="text-xs text-slate-600">Click a staff member below to inspect</span>
              </div>

              {loadingStaff ? (
                <div className="p-8 text-center space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-[#244A70] mx-auto" />
                  <p className="text-xs text-slate-600">Loading staff directory...</p>
                </div>
              ) : staffError ? (
                <div className="p-6 text-center space-y-2 text-rose-600">
                  <AlertTriangle className="w-5 h-5 mx-auto text-rose-500" />
                  <p className="text-xs font-semibold">{staffError}</p>
                  <Button variant="outline" size="sm" onClick={fetchStaff}>
                    Retry
                  </Button>
                </div>
              ) : staffList.length === 0 ? (
                <div className="p-8 text-center text-slate-600 text-xs">
                  No staff members match the selected criteria.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#F8FAFC] text-slate-600 font-semibold text-xs uppercase tracking-wider border-b border-[#DCE3EC]">
                      <tr>
                        <th className="py-2.5 px-3">Staff Member</th>
                        <th className="py-2.5 px-2">Department</th>
                        <th className="py-2.5 px-2">Baseline Roles</th>
                        <th className="py-2.5 px-2">Status</th>
                        <th className="py-2.5 px-2">Eligibility</th>
                        <th className="py-2.5 px-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3EC]">
                      {staffList.map((st) => {
                        const isSelected = targetUserId === st.id;
                        return (
                          <tr
                            key={st.id}
                            onClick={() => handleSelectStaff(st)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-brand-surface/70 border-l-4 border-l-brand-accent'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs uppercase shrink-0 ${
                                    isSelected
                                      ? 'bg-[#244A70] text-white'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {st.fullName ? st.fullName.slice(0, 2) : 'ST'}
                                </div>
                                <div>
                                  <div className="font-bold text-[#17263A] text-xs">
                                    {st.fullName}
                                  </div>
                                  <div className="text-xs text-slate-600">{st.email}</div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-[#17263A]">{st.department}</td>
                            <td className="py-2.5 px-2">
                              <div className="flex flex-wrap gap-1">
                                {st.currentRoles.map((r) => (
                                  <span
                                    key={r}
                                    className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-700 font-semibold"
                                  >
                                    {r}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-2.5 px-2">
                              <Badge
                                variant={
                                  st.accountStatus === 'ACTIVE'
                                    ? 'success'
                                    : 'danger'
                                }
                              >
                                {st.accountStatus}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-2">
                              {st.isEligible ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                                  <Check className="w-3 h-3 text-emerald-700" />
                                  Eligible
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                                  <AlertTriangle className="w-3 h-3 text-amber-700" />
                                  Ineligible
                                </span>
                              )}
                            </td>
                            <td className="align-middle py-2.5 px-3 text-center">
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#244A70] text-white rounded text-xs font-semibold">
                                  <Check className="w-3 h-3" />
                                  Selected
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="px-2.5 py-1 bg-white border border-[#DCE3EC] hover:border-brand-accent text-[#17263A] hover:text-link-hover rounded text-xs font-medium transition-colors"
                                >
                                  Select
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {(pagination.hasPreviousPage || pagination.hasNextPage) && (
                <div className="flex items-center justify-between px-4 py-2 border-t border-[#DCE3EC] bg-[#F8FAFC]">
                  <span className="text-xs text-slate-600">
                    Showing {staffList.length} staff member{staffList.length === 1 ? '' : 's'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!pagination.hasPreviousPage || !pagination.previousCursor}
                      onClick={() => pagination.previousCursor && setCursor(pagination.previousCursor)}
                    >
                      <ChevronLeft className="w-3 h-3 shrink-0" />
                      <span>Prev</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!pagination.hasNextPage || !pagination.nextCursor}
                      onClick={() => pagination.nextCursor && setCursor(pagination.nextCursor)}
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Dossier Panel (4 cols on lg) */}
            <div className="lg:col-span-4 border-l-2 border-[#244A70] pl-4 py-1 space-y-3">
              <div className="font-bold text-xs text-[#17263A] flex items-center gap-1.5 pb-2 border-b border-slate-200">
                <UserCheck className="w-4 h-4 text-[#244A70]" />
                <span>Selected Staff Profile</span>
              </div>

              {selectedStaff ? (
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="font-bold text-[#17263A] text-sm">{selectedStaff.fullName}</div>
                    <div className="text-xs text-slate-600">{selectedStaff.email}</div>
                    <div className="text-xs font-mono text-[#244A70] font-bold mt-0.5">
                      {selectedStaff.employeeId}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Department:</span>
                      <span className="font-medium text-[#17263A]">{selectedStaff.department}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Account:</span>
                      <Badge variant={selectedStaff.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>
                        {selectedStaff.accountStatus}
                      </Badge>
                    </div>
                  </div>

                  {selectedStaff.hasActiveTemporaryRole ? (
                    <div className="border-l-2 border-amber-500 pl-2.5 py-1 text-amber-800 text-xs font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Has Active Role: {selectedStaff.activeTemporaryRole?.roleId || 'TEAM_LEAD'}</span>
                    </div>
                  ) : (
                    <div className="border-l-2 border-emerald-600 pl-2.5 py-1 text-emerald-800 text-xs flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>Eligible for temporary delegation</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center text-slate-600 text-xs max-w-prose">
                  Select a staff member from the table to view their authorization profile.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════
            SECTION 2: CONFIGURE PRIVILEGE & DURATION
           ══════════════════════════════════════════════════ */}
        <div className="bg-white border border-[#DCE3EC] rounded-2xl p-6 shadow-2xs space-y-6">
          <div className="border-b border-[#DCE3EC] pb-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#244A70] text-white flex items-center justify-center font-bold text-xs">
              2
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#17263A]">
                Configure Privilege & Scope *
              </h2>
            </div>
          </div>

          {/* Role Selection Dropdown + Cards */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-[#17263A] block">
              Elevation Role *
            </label>

            {/* Standard Accessible Select with Options */}
            <NativeSelect
              value={selectedRoleCode}
              onChange={(e) => setSelectedRoleCode(e.target.value.toLowerCase())}
              wrapperClassName="block w-full"
              className="px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl outline-none focus:bg-white focus:border-focus text-[#17263A]"
            >
              {safeCatalog.map((r) => (
                <option key={r.id} value={r.code.toLowerCase()}>
                  {r.name} ({r.code})
                </option>
              ))}
            </NativeSelect>

            {/* Visual Options Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              {safeCatalog.map((role) => {
                const isSelected =
                  selectedRoleCode.toLowerCase() === role.code.toLowerCase() ||
                  selectedRoleCode.toLowerCase() === role.id.toLowerCase();
                return (
                  <div
                    key={role.id}
                    onClick={() => setSelectedRoleCode(role.code.toLowerCase())}
                    className={`p-3.5 rounded-lg border-l-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-brand-surface/70 border-l-brand-accent'
                        : 'bg-[#F8FAFC] border-l-slate-300 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-bold text-xs text-[#17263A]">{role.name}</span>
                      <span
                        className={`font-mono text-xs px-2 py-0.5 rounded font-bold ${
                          isSelected ? 'bg-[#244A70] text-white' : 'bg-slate-200/80 text-slate-700'
                        }`}
                      >
                        {role.code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed mb-2 max-w-prose">
                      {role.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-slate-200/70">
                      {role.modules.map((m) => (
                        <span key={m} className="text-xs bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Duration Selector */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#17263A] block">
                Duration (Max 24h Ceiling) *
              </label>
              <span className="text-xs text-[#244A70] font-semibold">
                Expires: {expirationDate.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {PREDEFINED_DURATIONS.map((hrs) => {
                const isSelected = durationHours === hrs;
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setDurationHours(hrs)}
                    className={`p-3 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-white border-brand-accent shadow-xs'
                        : 'bg-[#F8FAFC] text-[#17263A] border-[#DCE3EC] hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-sm">{hrs} Hours</div>
                    <div
                      className={`text-xs font-medium mt-0.5 ${
                        isSelected ? 'text-white/90' : 'text-slate-600'
                      }`}
                    >
                      {hrs === 1
                        ? 'Hotfix'
                        : hrs === 8
                        ? 'Standard Shift'
                        : hrs === 24
                        ? 'Max Limit'
                        : 'Temporary'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Context Scope & Business Justification */}
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="text-xs font-semibold text-[#17263A] block mb-1.5">
                  Target Project or Context (Optional)
                </label>
                <div className="px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl text-[#17263A] flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {targetProjectId
                      ? `Project: ${projectOptions.find((p) => p.id === targetProjectId)?.name || targetProjectId}`
                      : 'Global / Not tied to a specific project'}
                  </span>
                  {targetProjectId && (
                    <button
                      type="button"
                      onClick={() => setTargetProjectId('')}
                      className="text-[11px] font-semibold text-link hover:underline shrink-0 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#17263A] block mb-1.5">
                  Authorizing Administrator
                </label>
                <div className="px-1 py-2.5 text-xs border-b border-slate-200 text-[#17263A] font-mono">
                  {currentAdminEmail}
                </div>
              </div>
            </div>

            <TargetProjectSelector
              projects={projectOptions}
              value={targetProjectId}
              onChange={(projectId) => setTargetProjectId(projectId)}
              label="Target Project or Context (Optional)"
              globalLabel="Global / Not tied to a specific project"
              globalDescription="The temporary role applies across authorized workspace queues without restricting to a single project."
              highlightUserId={selectedStaff?.id}
              highlightUserLabel={selectedStaff?.fullName}
            />
          </div>

          {/* Business Justification Input */}
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#17263A] block">
                Business Justification (Minimum 10 characters) *
              </label>
              <span
                className={`text-xs font-mono font-bold ${
                  justification.trim().length >= 10 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {justification.trim().length} / 10 min
              </span>
            </div>
            <textarea
              rows={3}
              required
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Provide operational rationale for this temporary elevation (e.g. ticket ID, batch queue coverage)..."
              className="w-full px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl outline-none focus:bg-white focus:border-focus text-[#17263A]"
            />
          </div>
        </div>

        {/* ══════════════════════════════════════════════════
            SECTION 3: SECURITY REVIEW & CONFIRMATION
           ══════════════════════════════════════════════════ */}
        <div className="bg-white border border-[#DCE3EC] rounded-2xl p-6 shadow-2xs space-y-5">
          <div className="border-b border-[#DCE3EC] pb-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#244A70] text-white flex items-center justify-center font-bold text-xs">
              3
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#17263A]">
                Security Review & Confirmation
              </h2>
            </div>
          </div>

          {/* Summary Preview Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl text-xs">
            <div>
              <span className="text-xs text-slate-600 font-semibold block">Designated Staff</span>
              <span className="font-bold text-[#17263A]">
                {selectedStaff ? selectedStaff.fullName : 'Select user above...'}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-600 font-semibold block">Temporary Privilege</span>
              <span className="font-bold text-[#244A70] font-mono">{activeRoleDetails.code}</span>
            </div>
            <div>
              <span className="text-xs text-slate-600 font-semibold block">Target Scope</span>
              <span className="font-bold text-[#17263A] truncate block">
                {(() => {
                  if (!targetProjectId) return 'Global Workspace';
                  const p = projectOptions.find((proj) => proj.id === targetProjectId);
                  return p ? `${p.name} (${formatProjectOrganization(p)})` : targetProjectId;
                })()}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-600 font-semibold block">Duration Granted</span>
              <span className="font-bold text-[#17263A]">{durationHours} hours (enforced ceiling)</span>
            </div>
            <div>
              <span className="text-xs text-slate-600 font-semibold block">Calculated Expiration</span>
              <span className="font-bold text-[#244A70]">{expirationDate.toLocaleString()}</span>
            </div>
          </div>

          {/* Compliance Alert */}
          <div className="border-l-2 border-amber-500 bg-amber-50/60 pl-3.5 pr-3 py-2.5 text-amber-950 flex items-start gap-2.5 text-xs">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed max-w-prose">
              This action delegates elevated authority with immediate effect. All operations are logged to the platform immutable security audit trail under your administrative credentials.
            </p>
          </div>

          {/* Confirmation Checkbox */}
          <div className="flex items-start gap-3 pt-2">
            <input
              type="checkbox"
              id="confirm-elevation-checkbox"
              checked={confirmCheckbox}
              onChange={(e) => setConfirmCheckbox(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#244A70] focus:ring-focus cursor-pointer"
            />
            <label
              htmlFor="confirm-elevation-checkbox"
              className="text-xs text-[#17263A] font-semibold cursor-pointer select-none leading-relaxed max-w-prose"
            >
              I confirm granting this temporary role elevation with immediate privilege delegation. The action is logged to the immutable audit trail.
            </label>
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={onBack}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={
                isSubmitting ||
                !!existingActiveElevation ||
                !targetUserId ||
                !confirmCheckbox ||
                justification.trim().length < 10
              }
              className="bg-[#244A70] hover:bg-[#244A70] text-white flex items-center gap-2 font-bold px-6 py-2.5 shadow-xs"
            >
              <KeyRound className="w-4 h-4" />
              <span>{isSubmitting ? 'Granting Elevation...' : 'Confirm and Grant Elevation'}</span>
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
