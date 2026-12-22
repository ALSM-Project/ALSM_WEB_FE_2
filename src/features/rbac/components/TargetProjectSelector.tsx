import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  FolderKanban,
  Globe,
  Check,
  Star,
  Building2,
  Cpu,
  User,
  Calendar,
  ArrowUpDown,
} from 'lucide-react';
import { Button, Pagination, StatusBadge } from '@/shared/ui';

export interface ProjectOption {
  id: string;
  name: string;
  description?: string;
  partnerId?: string;
  partnerName?: string;
  organizationId?: string;
  conversionType?: string;
  targetFramework?: string;
  status?: string;
  assignedTeamLeadId?: string;
  assignedTeamLeadName?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  screensTotal?: number;
  screensCompleted?: number;
  programsTotal?: number;
  programsCompleted?: number;
  createdAt?: string;
  lastUpdated?: string;
}

export interface TargetProjectSelectorProps {
  projects: ProjectOption[];
  value: string;
  onChange: (projectId: string, project: ProjectOption | null) => void;
  disabled?: boolean;
  label?: string;
  globalLabel?: string;
  globalDescription?: string;
  highlightUserId?: string;
  highlightUserLabel?: string;
}

const DEFAULT_ITEMS_PER_PAGE = 5;
const PROJECT_PAGE_SIZE_OPTIONS = [5, 10, 25, 50] as const;

type ProjectSortOption = 'newest' | 'oldest' | 'updated' | 'name';

function toTimestamp(value?: string): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function formatProjectTimestamp(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatProjectPipeline(project: ProjectOption): string {
  if (project.conversionType === 'COBOL_TO_JAVA') return 'COBOL → Java';
  if (
    project.conversionType === 'BMS_DSPF_TO_FRONTEND' ||
    project.conversionType === 'BMS_DSPF_TO_REACT'
  ) {
    return 'BMS/DSPF → React';
  }
  return 'Modernization';
}

export function formatProjectFramework(project: ProjectOption): string {
  if (project.targetFramework) return project.targetFramework;
  if (project.conversionType === 'COBOL_TO_JAVA') return 'Spring Boot 3.3 / Java 21';
  if (
    project.conversionType === 'BMS_DSPF_TO_FRONTEND' ||
    project.conversionType === 'BMS_DSPF_TO_REACT'
  ) {
    return 'React 19 + Tailwind CSS';
  }
  return 'Standard Pipeline';
}

export function formatProjectOrganization(project: ProjectOption): string {
  if (project.partnerName && project.partnerName !== 'Not linked to a partner') {
    return project.partnerName;
  }
  if (project.organizationId) {
    return `Org #${project.organizationId.slice(-6).toUpperCase()}`;
  }
  return 'Enterprise Workspace';
}

export function isProjectAssignedTo(project: ProjectOption, userId?: string): boolean {
  if (!userId) return false;
  return project.assignedStaffId === userId || project.assignedTeamLeadId === userId;
}

export const TargetProjectSelector: React.FC<TargetProjectSelectorProps> = ({
  projects,
  value,
  onChange,
  disabled = false,
  label = 'Target Project or Context (Optional)',
  globalLabel = 'Global / Not tied to a specific project',
  globalDescription = 'Applies across authorized workspace queues without restricting to a single project.',
  highlightUserId,
  highlightUserLabel,
}) => {
  const [search, setSearch] = useState('');
  const [pipelineFilter, setPipelineFilter] = useState<string>('ALL');
  const [organizationFilter, setOrganizationFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [assignmentFilter, setAssignmentFilter] = useState<'ALL' | 'ASSIGNED'>('ALL');
  const [sortBy, setSortBy] = useState<ProjectSortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_ITEMS_PER_PAGE);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === value) ?? null,
    [projects, value],
  );

  const assignedProjects = useMemo(() => {
    if (!highlightUserId) return [];
    return projects.filter((p) => isProjectAssignedTo(p, highlightUserId));
  }, [projects, highlightUserId]);

  const organizationOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      set.add(formatProjectOrganization(p));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.status) set.add(p.status);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = projects.filter((p) => {
      const org = formatProjectOrganization(p);
      const framework = formatProjectFramework(p);
      const pipeline = formatProjectPipeline(p);
      const shortId = `#${p.id.slice(-8).toUpperCase()}`;

      if (q) {
        const matchesQuery =
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          shortId.toLowerCase().includes(q) ||
          org.toLowerCase().includes(q) ||
          framework.toLowerCase().includes(q) ||
          pipeline.toLowerCase().includes(q) ||
          (p.assignedStaffName || '').toLowerCase().includes(q) ||
          (p.assignedTeamLeadName || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (pipelineFilter === 'COBOL_TO_JAVA' && p.conversionType !== 'COBOL_TO_JAVA') {
        return false;
      }
      if (
        pipelineFilter === 'BMS_DSPF' &&
        p.conversionType !== 'BMS_DSPF_TO_FRONTEND' &&
        p.conversionType !== 'BMS_DSPF_TO_REACT'
      ) {
        return false;
      }

      if (organizationFilter !== 'ALL' && org !== organizationFilter) {
        return false;
      }

      if (statusFilter !== 'ALL' && (p.status || 'ACTIVE') !== statusFilter) {
        return false;
      }

      if (assignmentFilter === 'ASSIGNED' && !isProjectAssignedTo(p, highlightUserId)) {
        return false;
      }

      return true;
    });

    // Prioritize assigned projects first, then apply selected sort order
    return [...filtered].sort((a, b) => {
      const aAssigned = isProjectAssignedTo(a, highlightUserId) ? 0 : 1;
      const bAssigned = isProjectAssignedTo(b, highlightUserId) ? 0 : 1;
      if (aAssigned !== bAssigned) return aAssigned - bAssigned;

      if (sortBy === 'newest') {
        const aTime = toTimestamp(a.createdAt || a.lastUpdated);
        const bTime = toTimestamp(b.createdAt || b.lastUpdated);
        if (bTime !== aTime) return bTime - aTime;
        return b.id.localeCompare(a.id);
      }

      if (sortBy === 'oldest') {
        const aTime = toTimestamp(a.createdAt || a.lastUpdated);
        const bTime = toTimestamp(b.createdAt || b.lastUpdated);
        if (aTime !== bTime) return aTime - bTime;
        return a.id.localeCompare(b.id);
      }

      if (sortBy === 'updated') {
        const aTime = toTimestamp(a.lastUpdated || a.createdAt);
        const bTime = toTimestamp(b.lastUpdated || b.createdAt);
        if (bTime !== aTime) return bTime - aTime;
        return b.id.localeCompare(a.id);
      }

      return a.name.localeCompare(b.name);
    });
  }, [
    projects,
    search,
    pipelineFilter,
    organizationFilter,
    statusFilter,
    assignmentFilter,
    sortBy,
    highlightUserId,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [search, pipelineFilter, organizationFilter, statusFilter, assignmentFilter, sortBy, pageSize]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedProjects = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [filteredProjects, page, pageSize]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    pipelineFilter !== 'ALL' ||
    organizationFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    assignmentFilter !== 'ALL' ||
    sortBy !== 'newest';

  const handleResetFilters = () => {
    setSearch('');
    setPipelineFilter('ALL');
    setOrganizationFilter('ALL');
    setStatusFilter('ALL');
    setAssignmentFilter('ALL');
    setSortBy('newest');
  };

  const handleSelectProject = (project: ProjectOption) => {
    if (disabled) return;
    if (value === project.id) {
      onChange('', null);
    } else {
      onChange(project.id, project);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Section Header + Scope Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block">
          {label}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {assignedProjects.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Star className="w-3 h-3 text-emerald-600 fill-emerald-600" />
              {assignedProjects.length} Assigned Project{assignedProjects.length > 1 ? 's' : ''}
            </span>
          )}

          {selectedProject ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-[#244A70] border border-blue-200">
              <span>Project: {selectedProject.name}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange('', null)}
                  className="text-link hover:text-rose-600 cursor-pointer"
                  aria-label="Clear selected project"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              <Globe className="w-3 h-3 text-slate-500" />
              {globalLabel}
            </span>
          )}
        </div>
      </div>

      {/* Quick Select Assigned Projects */}
      {assignedProjects.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 bg-emerald-50/50 border border-emerald-200/80 rounded-xl">
          <span className="text-[11px] font-semibold text-emerald-900">
            Quick select {highlightUserLabel ? `${highlightUserLabel}'s` : 'assigned'} project:
          </span>
          {assignedProjects.map((p) => {
            const isSelected = value === p.id;
            return (
              <button
                key={p.id}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectProject(p)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-primary text-white border-brand-accent'
                    : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-100/60'
                }`}
              >
                <Star
                  className={`w-3 h-3 shrink-0 ${
                    isSelected ? 'text-amber-300 fill-amber-300' : 'text-emerald-600 fill-emerald-600'
                  }`}
                />
                <span>{p.name}</span>
                <span className={`text-[10px] ${isSelected ? 'text-white/80' : 'text-slate-500'}`}>
                  [{formatProjectFramework(p)}] — {formatProjectOrganization(p)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none shrink-0" />
            <input
              type="text"
              value={search}
              disabled={disabled}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project by name, ID, organization, framework, or assignee..."
              aria-label="Search target projects"
              className="w-full h-8 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-100"
            />
            {search && !disabled && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer inline-flex items-center justify-center"
                aria-label="Clear project search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div>
            <NativeSelect
              aria-label="Filter projects by organization"
              value={organizationFilter}
              disabled={disabled}
              onChange={(e) => setOrganizationFilter(e.target.value)}
              wrapperClassName="block w-full"
              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-100"
            >
              <option value="ALL">All Organizations</option>
              {organizationOptions.map((org) => (
                <option key={org} value={org}>
                  {org}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div>
            <NativeSelect
              aria-label="Filter projects by pipeline"
              value={pipelineFilter}
              disabled={disabled}
              onChange={(e) => setPipelineFilter(e.target.value)}
              wrapperClassName="block w-full"
              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-100"
            >
              <option value="ALL">All Pipelines</option>
              <option value="COBOL_TO_JAVA">COBOL → Java / Spring Boot</option>
              <option value="BMS_DSPF">BMS/DSPF → React</option>
            </NativeSelect>
          </div>

          <div>
            <NativeSelect
              aria-label="Filter projects by status"
              value={statusFilter}
              disabled={disabled}
              onChange={(e) => setStatusFilter(e.target.value)}
              wrapperClassName="block w-full"
              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-100"
            >
              <option value="ALL">All Statuses</option>
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div>
            <NativeSelect
              aria-label="Filter projects by assignment"
              value={assignmentFilter}
              disabled={disabled || !highlightUserId}
              onChange={(e) => setAssignmentFilter(e.target.value as 'ALL' | 'ASSIGNED')}
              wrapperClassName="block w-full"
              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-100 disabled:text-slate-400"
            >
              <option value="ALL">All Scopes</option>
              <option value="ASSIGNED">Assigned Projects Only</option>
            </NativeSelect>
          </div>
        </div>
      </div>

      {/* Directory Table & Selected Project Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Table (8 cols on lg) */}
        <div className="lg:col-span-8 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#17263A]">
              Project Directory ({filteredProjects.length})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <NativeSelect
                  aria-label="Sort target projects"
                  value={sortBy}
                  disabled={disabled}
                  onChange={(e) => setSortBy(e.target.value as ProjectSortOption)}
                  className="h-7 px-2 text-[11px] font-medium bg-white border border-slate-200 rounded-md outline-none focus:border-focus text-[#17263A] disabled:bg-slate-100 cursor-pointer"
                >
                  <option value="newest">Newest to Oldest</option>
                  <option value="oldest">Oldest to Newest</option>
                  <option value="updated">Recently Updated</option>
                  <option value="name">Name (A–Z)</option>
                </NativeSelect>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[11px] font-semibold text-link hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              )}
              {value ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange('', null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-300 hover:border-brand-accent text-[11px] font-semibold text-[#17263A] cursor-pointer disabled:opacity-50"
                >
                  <Globe className="w-3 h-3 text-slate-500" />
                  Use Global Scope
                </button>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Click a project below to scope
                </span>
              )}
            </div>
          </div>

          {projects.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs space-y-1">
              <FolderKanban className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">No modernization projects available</p>
              <p className="text-[11px] text-slate-400">
                Global / workspace operational scope will be used.
              </p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs space-y-2">
              <p>No projects match the search or filter criteria.</p>
              {hasActiveFilters && (
                <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
                  Clear Filters
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F8FAFC] text-[#8491A3] font-bold text-[10px] uppercase tracking-wider border-b border-[#DCE3EC]">
                  <tr>
                    <th className="py-2.5 px-3">Project</th>
                    <th className="py-2.5 px-2">Organization</th>
                    <th className="py-2.5 px-2">Framework &amp; Pipeline</th>
                    <th className="py-2.5 px-2">Assigned Staff / Lead</th>
                    <th className="py-2.5 px-2">Created / Updated</th>
                    <th className="py-2.5 px-2">Status</th>
                    <th className="py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EC]">
                  {paginatedProjects.map((project) => {
                    const isSelected = value === project.id;
                    const isAssigned = isProjectAssignedTo(project, highlightUserId);
                    const org = formatProjectOrganization(project);
                    const framework = formatProjectFramework(project);
                    const pipeline = formatProjectPipeline(project);
                    const shortId = `#${project.id.slice(-8).toUpperCase()}`;

                    return (
                      <tr
                        key={project.id}
                        onClick={() => handleSelectProject(project)}
                        className={`transition-colors ${
                          disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                        } ${
                          isSelected
                            ? 'bg-brand-surface/70 border-l-4 border-l-brand-accent'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                                isSelected
                                  ? 'bg-[#244A70] text-white border-[#244A70]'
                                  : 'bg-[#EEF1F6] text-[#244A70] border-[#DCE3EC]'
                              }`}
                            >
                              <FolderKanban className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-[#17263A] text-xs">
                                  {project.name}
                                </span>
                                {isAssigned && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                    <Star className="w-2.5 h-2.5 text-emerald-600 fill-emerald-600" />
                                    Assigned
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-[#8491A3]">
                                {shortId}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[#17263A]">
                          <div className="font-medium text-xs">{org}</div>
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="font-semibold text-[#17263A] text-[11px]">
                            {framework}
                          </div>
                          <div className="text-[10px] text-[#8491A3]">{pipeline}</div>
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="text-[#17263A] text-[11px] font-medium">
                            {project.assignedStaffName || 'Unassigned'}
                          </div>
                          {project.assignedTeamLeadName && (
                            <div className="text-[10px] text-[#8491A3]">
                              Lead: {project.assignedTeamLeadName}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="text-[#17263A] text-[11px] font-medium">
                            {formatProjectTimestamp(project.createdAt)}
                          </div>
                          {project.lastUpdated && project.lastUpdated !== project.createdAt && (
                            <div className="text-[10px] text-[#8491A3]">
                              Upd: {formatProjectTimestamp(project.lastUpdated)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <StatusBadge status={project.status || 'ACTIVE'} className="text-[10px]" />
                        </td>
                        <td className="align-middle py-2.5 px-3 text-center">
                          {isSelected ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#244A70] text-white rounded text-[11px] font-semibold">
                              <Check className="w-3 h-3" />
                              Selected
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectProject(project);
                              }}
                              className="px-2 py-0.5 bg-white border border-[#DCE3EC] hover:border-brand-accent text-[#17263A] hover:text-link-hover rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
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
          {filteredProjects.length > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              total={filteredProjects.length}
              totalPages={totalPages}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              pageSizeOptions={PROJECT_PAGE_SIZE_OPTIONS}
              itemLabel="projects"
              className="bg-[#F8FAFC]"
            />
          )}
        </div>

        {/* Selected Scope Dossier Card (4 cols on lg) */}
        <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="font-bold text-xs text-[#17263A] flex items-center gap-1.5 pb-2 border-b border-slate-200">
            {selectedProject ? (
              <FolderKanban className="w-4 h-4 text-[#244A70]" />
            ) : (
              <Globe className="w-4 h-4 text-[#244A70]" />
            )}
            <span>Selected Scope Profile</span>
          </div>

          {selectedProject ? (
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#17263A] text-sm">{selectedProject.name}</div>
                  <StatusBadge status={selectedProject.status || 'ACTIVE'} className="text-[10px]" />
                </div>
                <div className="text-[10px] font-mono text-[#244A70] font-bold mt-0.5">
                  ID: {selectedProject.id}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1 shrink-0">
                    <Building2 className="w-3 h-3" /> Organization:
                  </span>
                  <span className="font-medium text-[#17263A] text-right">
                    {formatProjectOrganization(selectedProject)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1 shrink-0">
                    <Cpu className="w-3 h-3" /> Stack:
                  </span>
                  <span className="font-medium text-[#17263A] text-right">
                    {formatProjectFramework(selectedProject)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1 shrink-0">
                    <User className="w-3 h-3" /> Assigned Staff:
                  </span>
                  <span className="font-medium text-[#17263A] text-right">
                    {selectedProject.assignedStaffName || 'Unassigned'}
                  </span>
                </div>
                {selectedProject.assignedTeamLeadName && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">Team Lead:</span>
                    <span className="font-medium text-[#17263A] text-right">
                      {selectedProject.assignedTeamLeadName}
                    </span>
                  </div>
                )}
                {((selectedProject.screensTotal ?? 0) > 0 ||
                  (selectedProject.programsTotal ?? 0) > 0) && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">Workload:</span>
                    <span className="font-medium text-[#17263A] text-right">
                      {selectedProject.screensCompleted ?? 0}/{selectedProject.screensTotal ?? 0}{' '}
                      screens · {selectedProject.programsCompleted ?? 0}/
                      {selectedProject.programsTotal ?? 0} programs
                    </span>
                  </div>
                )}
                {(selectedProject.createdAt || selectedProject.lastUpdated) && (
                  <>
                    {selectedProject.createdAt && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 inline-flex items-center gap-1 shrink-0">
                          <Calendar className="w-3 h-3" /> Created:
                        </span>
                        <span className="font-medium text-[#17263A] text-right">
                          {formatProjectTimestamp(selectedProject.createdAt)}
                        </span>
                      </div>
                    )}
                    {selectedProject.lastUpdated && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Last Updated:</span>
                        <span className="font-medium text-[#17263A] text-right">
                          {formatProjectTimestamp(selectedProject.lastUpdated)}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {!disabled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onChange('', null)}
                  className="w-full text-xs bg-white"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>Clear (Use Global Scope)</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              <div className="font-bold text-[#17263A] text-sm">{globalLabel}</div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{globalDescription}</p>
              <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 text-[#244A70] text-[11px]">
                Select any project in the directory to tie this temporary elevation to a specific
                organization and project scope.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
