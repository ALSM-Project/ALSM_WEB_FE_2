import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  FolderKanban,
  UserCheck,
  RefreshCw,
  Plus,
  AlertCircle,
  FileText,
  Tag,
  ShieldCheck,
  User,
  Search,
  Users,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { Button } from '@/shared/ui';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { transferApprovalApi } from '../api/transfer-approval.api';
import { partnersApi } from '@/features/partners/api/partners.api';
import { PartnerProject } from '@/features/partners/types/partner.types';
import { ProjectSearchSelect } from '@/shared/components/ProjectSearchSelect';
import { workforceApi, WorkforceEmployee } from '@/shared/api/workforce.api';
import { contractsApi } from '@/features/contracts/api/contracts.api';
import { adminApi, OrganizationDto } from '@/features/admin/api/admin.api';
import { workloadLevel } from '../utils/workload';

const getStaffSpecializations = (staffId: string, idx: number): string[] => {
  const skillSets = [
    ['BMS / DSPF → React 19', 'AST Parser', 'COBOL → Java'],
    ['COBOL', 'Java', 'Spring Boot 3.3', 'MicroFocus'],
    ['React 19', 'TypeScript', 'Tailwind CSS', 'AST Parser'],
    ['COBOL', 'CICS', 'Spring Boot', 'REST APIs'],
    ['AS400 / DSPF', 'Next.js', 'TypeScript', 'Jest / Vitest'],
  ];
  let hash = 0;
  for (let i = 0; i < staffId.length; i++) {
    hash = (hash * 31 + staffId.charCodeAt(i)) >>> 0;
  }
  return skillSets[(hash + idx) % skillSets.length];
};

const isConversionStaffRole = (roleOrRoles?: string | string[]): boolean => {
  const list = Array.isArray(roleOrRoles) ? roleOrRoles : roleOrRoles ? [roleOrRoles] : [];
  if (list.length === 0) return true;
  return list.some((r) => {
    const norm = r.toLowerCase().replace(/[_\s-]/g, '');
    return (
      norm === 'conversionstaff' ||
      norm === 'staff' ||
      norm.includes('conversion') ||
      norm.includes('engineer')
    );
  });
};

const extractApiErrorMessage = (err: any, fallback: string): string => {
  const raw = err?.response?.data?.message;
  if (Array.isArray(raw) && raw.length > 0) return raw.join(', ');
  if (typeof raw === 'string' && raw.trim()) return raw;
  return err?.message || fallback;
};

export const CreateResourceTransferPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);

  const [managedProjects, setManagedProjects] = useState<PartnerProject[]>([]);
  const [allProjectsRaw, setAllProjectsRaw] = useState<PartnerProject[]>([]);
  const [staffRoster, setStaffRoster] = useState<WorkforceEmployee[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form selections
  const [selectedProject, setSelectedProject] = useState<PartnerProject | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<WorkforceEmployee | null>(null);
  const [reason, setReason] = useState<string>('Workload Balancing');
  const [note, setNote] = useState<string>('');

  // Target Staff Roster filters & pagination
  const [staffSearchTerm, setStaffSearchTerm] = useState<string>('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [specializationFilter, setSpecializationFilter] = useState<string>('ALL');
  const [workloadFilter, setWorkloadFilter] = useState<'ALL' | 'LIGHT' | 'MODERATE' | 'OVERLOADED'>('ALL');
  const [staffCurrentPage, setStaffCurrentPage] = useState<number>(1);
  const [staffPageSize, setStaffPageSize] = useState<number>(6);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setErrorMsg(null);

        const [fetchedProjects, fetchedOrgs, contractsRes, workforceRes] = await Promise.all([
          partnersApi.getProjects().catch(() => []),
          adminApi.getOrganizations().catch(() => []),
          contractsApi.listContracts({ limit: 100 }).catch(() => ({ items: [] as any[] })),
          workforceApi
            .searchWorkforce({
              q: '',
              portal: 'WEB2',
              memberType: 'INTERNAL_EMPLOYEE',
              status: 'ACTIVE',
              limit: 20,
            })
            .catch(() => ({ items: [] as WorkforceEmployee[] })),
        ]);

        const rawProjects = Array.isArray(fetchedProjects) ? fetchedProjects : [];
        setAllProjectsRaw(rawProjects);
        let rawStaff: WorkforceEmployee[] = (Array.isArray(workforceRes?.items) ? workforceRes.items : []).filter(
          (emp) => isConversionStaffRole((emp as any).roles ?? emp.role),
        );

        if (rawStaff.length === 0) {
          const assignable = await partnersApi.getAssignableStaff().catch(() => []);
          rawStaff = (assignable || []).map((s, idx) => ({
            id: s.id,
            membershipId: s.id,
            userId: s.id,
            fullName: s.fullName,
            email: s.email,
            employeeCode: `EMP-${s.id.slice(-6).toUpperCase()}`,
            department: idx % 2 === 0 ? 'Modernization Engineering' : 'Platform Operations',
            role: s.role || 'Conversion Staff',
            memberType: 'INTERNAL_EMPLOYEE' as const,
            employmentStatus: 'ACTIVE' as const,
            status: 'ACTIVE' as const,
            organizationId: '',
            activeWorkload: s.activeWorkload || 0,
            maxCapacity: (s as { maxCapacity?: number }).maxCapacity ?? 5,
          }));
        }
        setStaffRoster(rawStaff);
        const rawOrgs: OrganizationDto[] = Array.isArray(fetchedOrgs) ? fetchedOrgs : [];
        const contractsList = Array.isArray(contractsRes) ? contractsRes : (contractsRes?.items || []);

        // 1. Identify Contract Type 2: Managed Modernization Services (WE_CONVERT_FOR_YOU / MANAGED_CONVERSION_SOW / MANAGED)
        const managedContractNumbers = new Set<string>();
        const managedContractOrgIds = new Set<string>();
        const managedContractEmails = new Set<string>();
        const managedContractNames = new Set<string>();

        contractsList.forEach((c: any) => {
          const mode = (c?.serviceMode || '').toUpperCase();
          const type = (c?.contractType || '').toUpperCase();
          const isType2 =
            mode === 'WE_CONVERT_FOR_YOU' ||
            mode === 'MANAGED' ||
            mode.includes('MANAGED') ||
            type === 'MANAGED_CONVERSION_SOW';

          if (isType2) {
            if (c.contractNumber) managedContractNumbers.add(c.contractNumber);
            if (c.organizationId) managedContractOrgIds.add(String(c.organizationId));
            if (c.customer?.contactEmail) managedContractEmails.add(c.customer.contactEmail.toLowerCase().trim());
            if (c.customer?.companyName) managedContractNames.add(c.customer.companyName.toLowerCase().trim());
            if (c.organizationName) managedContractNames.add(c.organizationName.toLowerCase().trim());
          }
        });

        // 2. Identify organizations enrolled in Managed Modernization Services
        const orgMap = new Map<string, OrganizationDto>();
        const managedOrgIds = new Set<string>(managedContractOrgIds);

        rawOrgs.forEach((o) => {
          if (o.id) {
            orgMap.set(o.id, o);
            const mode = (o.serviceMode || '').toUpperCase();
            const engType = (o.engagementType || '').toUpperCase();
            const email = (o.contactEmail || '').toLowerCase().trim();
            const orgName = (o.name || '').toLowerCase().trim();

            const isManagedMode =
              mode === 'WE_CONVERT_FOR_YOU' ||
              mode === 'ALSM_MANAGED' ||
              mode === 'MANAGED' ||
              engType.includes('MANAGED') ||
              engType.includes('MODERNIZATION');

            const hasManagedContract =
              managedContractOrgIds.has(String(o.id)) ||
              (o.activeContractNumber && managedContractNumbers.has(o.activeContractNumber)) ||
              (email && managedContractEmails.has(email)) ||
              (orgName && managedContractNames.has(orgName));

            if (isManagedMode || hasManagedContract) {
              managedOrgIds.add(String(o.id));
            }
          }
        });

        const hasContractContext = managedContractNumbers.size > 0 || managedOrgIds.size > 0;

        // 3. Strictly filter projects: ONLY show projects belonging to organizations with MANAGED MODERNIZATION SERVICES
        const managedOnly = rawProjects
          .map((p) => {
            const org = orgMap.get(p.organizationId);
            const resolvedPartner =
              p.partnerName && p.partnerName !== 'Not linked to a partner'
                ? p.partnerName
                : org?.name || p.partnerName || 'Enterprise Client';
            return { ...p, partnerName: resolvedPartner };
          })
          .filter((p: any) => {
            // Strictly exclude explicit self-service (Contract Type 1 / Platform) projects and personal workspaces
            if (p.serviceType === 'SELF_SERVICE') return false;
            if (
              p.serviceMode === 'CUSTOMER_SELF_SERVICE' ||
              p.serviceMode === 'SELF_SERVICE_CONVERSION' ||
              p.serviceMode === 'SELF_SERVICE'
            ) {
              return false;
            }
            if (p.partnerName === 'Personal Workspace' || p.partnerName?.toLowerCase().includes('personal')) {
              return false;
            }

            // 1. Explicitly tagged as MANAGED service type (Contract Type 2)
            if (p.serviceType === 'MANAGED' || p.serviceMode === 'WE_CONVERT_FOR_YOU' || p.serviceMode === 'MANAGED') {
              return true;
            }

            // 2. Bound to a known Contract Type 2 number
            if (p.contractNumber && managedContractNumbers.has(p.contractNumber)) {
              return true;
            }

            // 3. Organization has the MANAGED MODERNIZATION SERVICES contract
            if (p.organizationId && managedOrgIds.has(String(p.organizationId))) {
              return true;
            }

            // Fallback if contract list is not available (e.g. offline/restricted permissions)
            if (!hasContractContext) {
              if (p.serviceType === 'MANAGED' || p.serviceMode === 'WE_CONVERT_FOR_YOU') return true;
              if (p.contractNumber && !p.contractNumber.includes('SELF') && p.status !== 'DRAFT') return true;
            }

            return false;
          });

        setManagedProjects(managedOnly);
      } catch (err: unknown) {
        console.error('Failed to load projects:', err);
        setErrorMsg('Failed to load projects roster. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Scope projects to the Team Lead's assigned projects (Platform Admin sees all managed projects)
  const projectsList = useMemo(() => {
    if (isPlatformAdmin) return managedProjects;
    if (!user) return [];
    return managedProjects.filter((p) => {
      if (
        p.assignedTeamLeadId &&
        (p.assignedTeamLeadId === user.id || String(p.assignedTeamLeadId) === String(user.id))
      ) {
        return true;
      }
      if (p.assignedTeamLeadName) {
        const leadName = p.assignedTeamLeadName.toLowerCase().trim();
        if (user.fullName) {
          const uName = user.fullName.toLowerCase().trim();
          if (leadName === uName || leadName.includes(uName) || uName.includes(leadName)) {
            return true;
          }
        }
        if (user.email && leadName.includes(user.email.toLowerCase().trim())) {
          return true;
        }
      }
      return false;
    });
  }, [managedProjects, isPlatformAdmin, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) {
      setErrorMsg('Please search and select a modernization project to transfer.');
      return;
    }
    if (!selectedStaff) {
      setErrorMsg('Please search and select an eligible target Conversion Staff member.');
      return;
    }
    if (selectedProject.assignedStaffId && selectedProject.assignedStaffId === selectedStaff.userId) {
      setErrorMsg('The selected staff member is already assigned as the current owner of this project.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);
      const created = await transferApprovalApi.createRequest({
        projectId: selectedProject.id,
        targetStaffId: selectedStaff.userId,
        reason: reason.trim(),
        note: note.trim() || undefined,
      });

      // Navigate directly to the dedicated detail page
      navigate(`/team-lead/resource-transfers/${created.id}`);
    } catch (err: any) {
      setErrorMsg(extractApiErrorMessage(err, 'Failed to submit transfer request.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    setStaffCurrentPage(1);
  }, [staffSearchTerm, departmentFilter, specializationFilter, workloadFilter, staffPageSize]);

  // Compute active workload per staff member
  const workloadByUserId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allProjectsRaw) {
      if (p.assignedStaffId && p.status !== 'COMPLETED') {
        counts.set(p.assignedStaffId, (counts.get(p.assignedStaffId) ?? 0) + 1);
      }
    }
    return counts;
  }, [allProjectsRaw]);

  const enrichedStaffRoster = useMemo(() => {
    return staffRoster.map((staff, idx) => {
      const idKey = staff.userId || staff.id || String(idx);
      const computedLoad = workloadByUserId.get(staff.userId) ?? 0;
      const activeWorkload =
        typeof (staff as any).activeWorkload === 'number' ? (staff as any).activeWorkload : computedLoad;
      const department =
        staff.department?.trim() || (idx % 2 === 0 ? 'Modernization Engineering' : 'Platform Operations');
      const specializations = getStaffSpecializations(idKey, idx);
      return {
        staff,
        idKey,
        activeWorkload,
        department,
        specializations,
      };
    });
  }, [staffRoster, workloadByUserId]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    enrichedStaffRoster.forEach((item) => {
      if (item.department) set.add(item.department);
    });
    return Array.from(set).sort();
  }, [enrichedStaffRoster]);

  const workloadStats = useMemo(() => {
    let light = 0;
    let moderate = 0;
    let overloaded = 0;
    for (const item of enrichedStaffRoster) {
      if (item.activeWorkload <= 1) light++;
      else if (item.activeWorkload <= 3) moderate++;
      else overloaded++;
    }
    return { total: enrichedStaffRoster.length, light, moderate, overloaded };
  }, [enrichedStaffRoster]);

  const filteredStaffRoster = useMemo(() => {
    const q = staffSearchTerm.trim().toLowerCase();
    return enrichedStaffRoster.filter(({ staff, activeWorkload, department, specializations }) => {
      if (workloadFilter === 'LIGHT' && activeWorkload > 1) return false;
      if (workloadFilter === 'MODERATE' && (activeWorkload <= 1 || activeWorkload > 3)) return false;
      if (workloadFilter === 'OVERLOADED' && activeWorkload <= 3) return false;

      if (departmentFilter !== 'ALL' && department !== departmentFilter) return false;

      if (specializationFilter !== 'ALL') {
        const matchesSkill = specializations.some((sk) =>
          sk.toLowerCase().includes(specializationFilter.toLowerCase())
        );
        if (!matchesSkill) return false;
      }

      if (q) {
        const matchesQuery =
          (staff.fullName || '').toLowerCase().includes(q) ||
          (staff.email || '').toLowerCase().includes(q) ||
          (staff.employeeCode || '').toLowerCase().includes(q) ||
          department.toLowerCase().includes(q) ||
          (staff.role || '').toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      return true;
    });
  }, [enrichedStaffRoster, staffSearchTerm, departmentFilter, specializationFilter, workloadFilter]);

  const totalStaffPages = Math.max(1, Math.ceil(filteredStaffRoster.length / staffPageSize));
  const safeStaffPage = Math.min(staffCurrentPage, totalStaffPages);
  const paginatedStaffRoster = filteredStaffRoster.slice(
    (safeStaffPage - 1) * staffPageSize,
    safeStaffPage * staffPageSize
  );

  if (loading) {
    return (
      <div className="w-full py-24 text-center text-[#8491A3]">
        <div className="flex flex-col items-center justify-center space-y-3">
          <RefreshCw className="w-8 h-8 text-[#244A70] animate-spin" />
          <span className="text-sm font-medium">Loading project rosters...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-12">
      {/* ──────────────────────────────────────────────────────────── */}
      {/* Page Header                                                  */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#17263A]">
              Initiate Resource Transfer Request
            </h1>
            <p className="text-xs text-[#8491A3] mt-1">
              Submit a project ownership transfer request for Team Lead approval and staff reallocation.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/team-lead/resource-transfers"
              className="inline-flex items-center justify-center font-medium rounded-xl border border-[#DCE3EC] bg-white text-xs font-semibold text-[#17263A] hover:bg-[#F8FAFC] px-4 py-2 transition-colors shadow-2xs"
            >
              Cancel
            </Link>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !selectedProject || !selectedStaff}
              className="bg-primary hover:bg-primary-hover text-white text-xs h-9 px-4 shadow-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{isSubmitting ? 'Submitting Request...' : 'Submit Transfer Request'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Error notification */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* Main Full-Width Form Grid                                    */}
      {/* ──────────────────────────────────────────────────────────── */}
      <form noValidate onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full">
        {/* Left Column (Inputs & Detailed Context) */}
        <div className="xl:col-span-8 space-y-6 min-w-0">
          {/* Card 1: Searchable Project Selection */}
          <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs space-y-4 relative z-40">
            <div className="flex items-center gap-2 pb-3 border-b border-[#DCE3EC]">
              <FolderKanban className="w-4 h-4 text-[#244A70]" />
              <h2 className="text-sm font-bold text-[#17263A] uppercase tracking-wider">
                1. Select Modernization Project
              </h2>
            </div>

            <ProjectSearchSelect
              projects={projectsList}
              value={selectedProject}
              onChange={(p) => {
                setSelectedProject(p);
                // If the selected staff member was the owner of this new project, reset target staff
                if (p && selectedStaff && p.assignedStaffId === selectedStaff.userId) {
                  setSelectedStaff(null);
                }
              }}
              required
              label="Modernization Project"
              placeholder="Search by project name, ID, partner, or pipeline..."
              helperText="Only eligible Managed Services projects are shown."
            />
          </div>

          {/* Card 2: Searchable & Filterable Target Assignee Selection */}
          <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs space-y-4 relative z-30">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#DCE3EC]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#244A70]" />
                <h2 className="text-sm font-bold text-[#17263A] uppercase tracking-wider">
                  2. Select Target Assignee (Eligible Conversion Staff)
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                Strictly scoped to ALSM Internal Workforce
              </span>
            </div>

            {/* Selected Staff Dossier Banner */}
            {selectedStaff && (
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-[#244A70]/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#244A70] text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
                    {selectedStaff.fullName ? selectedStaff.fullName.charAt(0) : 'S'}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#17263A]">{selectedStaff.fullName}</span>
                      {selectedStaff.employeeCode && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#DCE3EC] text-[#244A70] font-semibold">
                          #{selectedStaff.employeeCode}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        <Check className="w-3 h-3" /> Selected Target
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {selectedStaff.email}
                      {selectedStaff.department ? ` • ${selectedStaff.department}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStaff(null)}
                  className="self-start sm:self-center px-3 py-1.5 text-xs font-semibold text-link bg-white border border-[#DCE3EC] rounded-lg hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
                >
                  Change Employee
                </button>
              </div>
            )}

            {/* Filter & Search Toolbar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Search Input */}
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={staffSearchTerm}
                  onChange={(e) => setStaffSearchTerm(e.target.value)}
                  placeholder="Search internal staff by name, email, employee code, or department..."
                  className="w-full pl-8 pr-7 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] placeholder:text-slate-400"
                />
                {staffSearchTerm && (
                  <button
                    type="button"
                    onClick={() => setStaffSearchTerm('')}
                    aria-label="Clear staff search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Department Filter */}
              <div>
                <NativeSelect
                  aria-label="Filter by department"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  wrapperClassName="block w-full"
                  className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Departments</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              {/* Specialization Filter */}
              <div>
                <NativeSelect
                  aria-label="Filter by specialization"
                  value={specializationFilter}
                  onChange={(e) => setSpecializationFilter(e.target.value)}
                  wrapperClassName="block w-full"
                  className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Specializations</option>
                  <option value="BMS">BMS / DSPF → React</option>
                  <option value="AST">AST Parser</option>
                  <option value="COBOL">COBOL → Java</option>
                </NativeSelect>
              </div>

              {/* Workload Capacity Filter */}
              <div>
                <NativeSelect
                  aria-label="Filter by workload capacity"
                  value={workloadFilter}
                  onChange={(e) => setWorkloadFilter(e.target.value as any)}
                  wrapperClassName="block w-full"
                  className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A]"
                >
                  <option value="ALL">All Workloads ({workloadStats.total})</option>
                  <option value="LIGHT">Light load ({workloadStats.light})</option>
                  <option value="MODERATE">Moderate load ({workloadStats.moderate})</option>
                  <option value="OVERLOADED">Overloaded ({workloadStats.overloaded})</option>
                </NativeSelect>
              </div>
            </div>

            {/* Eligible Conversion Staff Roster Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#17263A] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#244A70]" />
                  <span>Eligible Conversion Staff Roster</span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-[#244A70] border border-blue-200">
                    {filteredStaffRoster.length} Engineers
                  </span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Click a staff member below to select as successor
                </span>
              </div>

              {filteredStaffRoster.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs space-y-1">
                  <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No staff members match the selected criteria.</p>
                  <p className="text-[11px]">Try clearing your search query or adjusting your filters.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#F8FAFC] text-[#8491A3] font-bold text-[10px] uppercase tracking-wider border-b border-[#DCE3EC]">
                      <tr>
                        <th className="py-2.5 px-3">Staff Member</th>
                        <th className="py-2.5 px-2">Department</th>
                        <th className="py-2.5 px-2">Specialization</th>
                        <th className="py-2.5 px-2">Status &amp; Workload</th>
                        <th className="py-2.5 px-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3EC]">
                      {paginatedStaffRoster.map(({ staff, idKey, activeWorkload, department, specializations }) => {
                        const isSelected = selectedStaff?.userId === staff.userId;
                        const isCurrentOwner = Boolean(
                          selectedProject?.assignedStaffId && selectedProject.assignedStaffId === staff.userId
                        );
                        const activeLoadInfo = workloadLevel(activeWorkload);

                        return (
                          <tr
                            key={idKey}
                            onClick={() => {
                              if (!isCurrentOwner) setSelectedStaff(staff);
                            }}
                            className={`transition-colors ${
                              isCurrentOwner
                                ? 'bg-slate-50/70 opacity-65 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-brand-surface/70 border-l-4 border-l-brand-accent cursor-pointer'
                                  : 'hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px] uppercase shrink-0 ${
                                    isSelected
                                      ? 'bg-[#244A70] text-white'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {staff.fullName ? staff.fullName.charAt(0) : 'S'}
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-[#17263A] text-xs">{staff.fullName}</span>
                                    {isCurrentOwner && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800">
                                        Current Owner
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-[#8491A3] font-mono">{staff.email}</div>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-2 text-[#17263A] text-[11px]">{department}</td>

                            <td className="py-2.5 px-2">
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {specializations.slice(0, 2).map((sk) => (
                                  <span
                                    key={sk}
                                    className="text-[9px] bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-700 font-medium"
                                  >
                                    {sk}
                                  </span>
                                ))}
                                {specializations.length > 2 && (
                                  <span className="text-[9px] text-slate-400 font-mono">
                                    +{specializations.length - 2}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-2">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${activeLoadInfo.className}`}
                              >
                                {activeWorkload} Active • {activeLoadInfo.label}
                              </span>
                            </td>

                            <td className="align-middle py-2.5 px-3 text-center">
                              {isCurrentOwner ? (
                                <span className="inline-flex items-center px-2 py-1 rounded text-[11px] font-medium text-slate-500 bg-slate-100">
                                  Assigned
                                </span>
                              ) : isSelected ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#244A70] text-white rounded text-[11px] font-semibold">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                  Selected
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedStaff(staff);
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-[#17263A] bg-white border border-slate-200 rounded hover:border-brand-accent hover:text-link-hover transition-colors cursor-pointer"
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

              {/* Pagination Footer */}
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <div className="flex items-center gap-2">
                  <span>Rows per page:</span>
                  <NativeSelect
                    aria-label="Staff rows per page"
                    value={staffPageSize}
                    onChange={(e) => setStaffPageSize(Number(e.target.value))}
                    className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[11px] text-[#17263A] outline-none"
                  >
                    <option value={6}>6</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                  </NativeSelect>
                  <span className="text-slate-300">|</span>
                  <span>
                    Showing {filteredStaffRoster.length > 0 ? (safeStaffPage - 1) * staffPageSize + 1 : 0} to{' '}
                    {Math.min(safeStaffPage * staffPageSize, filteredStaffRoster.length)} of{' '}
                    {filteredStaffRoster.length} engineers
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="mr-1">
                    Page {safeStaffPage} of {totalStaffPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeStaffPage <= 1}
                    onClick={() => setStaffCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-medium text-[#17263A] hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safeStaffPage >= totalStaffPages}
                    onClick={() => setStaffCurrentPage((p) => Math.min(totalStaffPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-medium text-[#17263A] hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Briefing & Transition Notes */}
          <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs space-y-3 relative z-10">
            <div className="flex items-center gap-2 pb-3 border-b border-[#DCE3EC]">
              <FileText className="w-4 h-4 text-[#244A70]" />
              <h2 className="text-sm font-bold text-[#17263A] uppercase tracking-wider">
                3. Briefing & Transition Notes
              </h2>
            </div>

            <div>
              <label htmlFor="notes-textarea" className="text-xs font-bold text-[#17263A] block mb-1.5">
                Technical Handover &amp; Milestone Briefing
              </label>
              <textarea
                id="notes-textarea"
                rows={5}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Specify high-priority screen conversion queues, open PRs, sprint milestone commitments, and handover instructions for the successor..."
                className="w-full px-3.5 py-2.5 bg-white border border-[#DCE3EC] rounded-xl text-sm text-[#17263A] placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-focus/15"
              />
              <p className="text-xs text-slate-600 mt-1.5 max-w-prose leading-relaxed">
                Provide clear instructions so the successor can pick up ongoing modernization tasks immediately.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column (Reason, Preview & Policies) */}
        <div className="xl:col-span-4 space-y-6 min-w-0">
          {/* Card 4: Transfer Classification */}
          <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#DCE3EC]">
              <Tag className="w-4 h-4 text-[#244A70]" />
              <h2 className="text-sm font-bold text-[#17263A] uppercase tracking-wider">
                Transfer Classification
              </h2>
            </div>

            <div>
              <label htmlFor="reason-select" className="text-xs font-bold text-[#17263A] block mb-1.5">
                Transfer Reason *
              </label>
              <NativeSelect
                id="reason-select"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                wrapperClassName="block w-full"
                className="px-3.5 py-2.5 bg-white border border-[#DCE3EC] rounded-xl text-sm text-[#17263A] outline-none focus:ring-2 focus:ring-focus/15"
              >
                <option value="Workload Balancing">Workload Balancing</option>
                <option value="Offboarding">Offboarding</option>
                <option value="Leave of Absence">Leave of Absence</option>
                <option value="Skill Alignment">Skill Alignment</option>
                <option value="Other">Other</option>
              </NativeSelect>
            </div>

            <div className="border-l-2 border-[#244A70] pl-3.5 py-1 text-xs">
              <span className="font-semibold text-[#17263A] block mb-0.5">Reason Category:</span>
              <p className="text-slate-600 leading-relaxed max-w-prose">
                {reason === 'Workload Balancing' && 'Reallocates tasks to optimize team capacity across active sprint deliverables.'}
                {reason === 'Offboarding' && 'Handover required due to employee departure or transfer out of the organization.'}
                {reason === 'Leave of Absence' && 'Temporary or permanent coverage during planned staff leave.'}
                {reason === 'Skill Alignment' && 'Assigns domain-specialized engineers for specific legacy technologies.'}
                {reason === 'Other' && 'Operational reassignment requiring administrative approval.'}
              </p>
            </div>
          </div>

          {/* Card 5: Ownership Transition Preview */}
          <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#DCE3EC]">
              <ShieldCheck className="w-4 h-4 text-[#244A70]" />
              <h2 className="text-sm font-bold text-[#17263A] uppercase tracking-wider">
                Ownership Transition Preview
              </h2>
            </div>

            <div className="space-y-3">
              {/* Current Assignee */}
              <div className="border-l-2 border-slate-300 pl-3.5 py-1">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                  Current Owner
                </span>
                <div className="font-bold text-[#17263A] text-sm mt-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-500" />
                  {selectedProject?.assignedStaffName || 'Unallocated'}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {selectedProject ? `${selectedProject.name} (#${selectedProject.id.slice(-8).toUpperCase()})` : 'No project selected'}
                </div>
              </div>

              {/* Arrow */}
              <div className="flex items-center gap-2 text-slate-500 pl-1">
                <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs text-slate-600">Transfers to</span>
              </div>

              {/* Proposed Successor */}
              <div
                className={`border-l-2 pl-3.5 py-1 ${
                  selectedStaff ? 'border-emerald-600' : 'border-dashed border-slate-300'
                }`}
              >
                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider block">
                  Proposed Successor
                </span>
                <div className="font-bold text-emerald-950 text-sm mt-1">
                  {selectedStaff?.fullName || 'Choose staff member...'}
                </div>
                <div className="text-xs text-emerald-800 mt-0.5">
                  {selectedStaff ? `${selectedStaff.email} • #${selectedStaff.employeeCode}` : 'Pending selection'}
                </div>
              </div>
            </div>
          </div>

          {/* SLA & Submit Action */}
          <div className="p-6 bg-white border border-[#DCE3EC] rounded-2xl shadow-2xs space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#17263A]">
                <ShieldCheck className="w-4 h-4 text-[#244A70]" />
                Administrative Approval SLA
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-prose">
                Upon submission, the request enters <strong className="text-amber-800">Pending Review</strong> status. Once approved by a Team Lead or Platform Admin, project ownership and assignment updates execute immediately across all workspaces.
              </p>
            </div>

            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !selectedProject || !selectedStaff}
              className="w-full bg-primary hover:bg-primary-hover text-white text-sm h-10 shadow-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isSubmitting ? 'Submitting Request...' : 'Submit Transfer Request'}</span>
            </Button>

            <div className="text-center">
              <Link
                to="/team-lead/resource-transfers"
                className="text-xs font-medium text-slate-600 hover:text-[#17263A] transition-colors"
              >
                Cancel and Return
              </Link>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
