import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Globe,
  FolderGit2,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { Badge, Button, BadgeProps } from '@/shared/ui';

export interface ProjectDirectoryItem {
  id: string;
  name: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  status?: string;
  targetFramework?: string;
  partnerName?: string;
}

export interface ProjectScopeDirectoryProps {
  projects: ProjectDirectoryItem[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  disabled?: boolean;
  title?: string;
  globalOptionLabel?: string;
  globalOptionDescription?: string;
  assignedProjectIds?: Set<string>;
  pageSize?: number;
  compact?: boolean;
}

function getShortProjectId(id: string): string {
  if (!id) return '';
  return id.length > 10 ? `...${id.slice(-8)}` : id;
}

function getStatusVariant(status?: string): BadgeProps['variant'] {
  const normalized = (status || '').toUpperCase();
  if (normalized === 'COMPLETED' || normalized === 'ACTIVE' || normalized === 'APPROVED') {
    return 'success';
  }
  if (normalized === 'PROCESSING' || normalized === 'IN_PROGRESS') {
    return 'info';
  }
  if (normalized === 'REVIEW_REQUIRED' || normalized === 'PENDING') {
    return 'warning';
  }
  if (normalized === 'FAILED' || normalized === 'DEAD_LETTER' || normalized === 'SUSPENDED') {
    return 'danger';
  }
  return 'neutral';
}

export const ProjectScopeDirectory: React.FC<ProjectScopeDirectoryProps> = ({
  projects,
  selectedProjectId,
  onSelectProject,
  disabled = false,
  title = 'Target Project Directory',
  globalOptionLabel = 'Global / Not tied to a specific project',
  globalOptionDescription = 'Applies elevation across general platform operations without restricting to a single project.',
  assignedProjectIds,
  pageSize,
  compact = false,
}) => {
  const rowsPerPage = pageSize ?? (compact ? 4 : 5);
  const [search, setSearch] = useState<string>('');
  const [frameworkFilter, setFrameworkFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [assignmentFilter, setAssignmentFilter] = useState<'ALL' | 'ASSIGNED'>('ALL');
  const [page, setPage] = useState<number>(1);

  const hasAssignedScope = Boolean(assignedProjectIds && assignedProjectIds.size > 0);
  const isGlobalSelected = !selectedProjectId;

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const frameworkOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const p of projects) {
      if (p.targetFramework && p.targetFramework.trim()) {
        unique.add(p.targetFramework.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const statusOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const p of projects) {
      if (p.status && p.status.trim()) {
        unique.add(p.status.trim().toUpperCase());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (assignmentFilter === 'ASSIGNED' && hasAssignedScope && !assignedProjectIds?.has(p.id)) {
        return false;
      }
      if (frameworkFilter !== 'ALL' && (p.targetFramework || '').trim() !== frameworkFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && (p.status || '').trim().toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        p.name,
        p.id,
        p.partnerName || '',
        p.targetFramework || '',
        p.assignedStaffName || '',
        p.status || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [projects, search, frameworkFilter, statusFilter, assignmentFilter, hasAssignedScope, assignedProjectIds]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [search, frameworkFilter, statusFilter, assignmentFilter]);

  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredProjects.slice(start, start + rowsPerPage);
  }, [filteredProjects, currentPage, rowsPerPage]);

  const hasActiveFilters =
    search.trim() !== '' ||
    frameworkFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    assignmentFilter !== 'ALL';

  const resetFilters = () => {
    setSearch('');
    setFrameworkFilter('ALL');
    setStatusFilter('ALL');
    setAssignmentFilter('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-3" data-testid="project-scope-directory">
      {/* Pinned Global / Untied Scope Option */}
      <button
        type="button"
        disabled={disabled}
        aria-pressed={isGlobalSelected}
        onClick={() => {
          if (!disabled) onSelectProject('');
        }}
        className={`w-full text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border transition-all ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        } ${
          isGlobalSelected
            ? 'bg-blue-50/70 border-[#244A70] ring-1 ring-[#244A70]/20'
            : 'bg-[#F8FAFC] border-[#DCE3EC] hover:border-slate-300'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              isGlobalSelected ? 'bg-[#244A70] text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            <Globe className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#17263A] truncate">{globalOptionLabel}</div>
            {!compact && (
              <div className="text-[11px] text-slate-600 truncate">{globalOptionDescription}</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {selectedProject ? (
            <span className="text-[11px] text-slate-600 hidden md:inline">
              Currently scoped to <strong className="text-[#17263A]">{selectedProject.name}</strong>
            </span>
          ) : null}
          {isGlobalSelected ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#244A70] text-white rounded text-xs font-semibold">
              <Check className="w-3 h-3" />
              Selected
            </span>
          ) : (
            <span className="px-2.5 py-1 bg-white border border-[#DCE3EC] hover:border-[#244A70] text-[#17263A] hover:text-[#244A70] rounded text-xs font-medium transition-colors">
              Use Global Scope
            </span>
          )}
        </div>
      </button>

      {/* Filter Toolbar (Matches Internal Staff Directory) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          hasAssignedScope ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        } gap-2.5`}
      >
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none shrink-0" />
          <input
            type="text"
            disabled={disabled}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project by name, ID, client, or stack..."
            aria-label="Search projects"
            className="w-full h-8 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-50"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear project search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer inline-flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div>
          <NativeSelect
            aria-label="Filter projects by target stack"
            disabled={disabled}
            value={frameworkFilter}
            onChange={(e) => setFrameworkFilter(e.target.value)}
            wrapperClassName="block w-full"
            className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-50"
          >
            <option value="ALL">All Target Stacks</option>
            {frameworkOptions.map((fw) => (
              <option key={fw} value={fw}>
                {fw}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div>
          <NativeSelect
            aria-label="Filter projects by status"
            disabled={disabled}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            wrapperClassName="block w-full"
            className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-50"
          >
            <option value="ALL">All Statuses</option>
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </NativeSelect>
        </div>

        {hasAssignedScope && (
          <div>
            <NativeSelect
              aria-label="Filter projects by assignment"
              disabled={disabled}
              value={assignmentFilter}
              onChange={(e) => setAssignmentFilter(e.target.value as 'ALL' | 'ASSIGNED')}
              wrapperClassName="block w-full"
              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-focus text-[#17263A] disabled:bg-slate-50"
            >
              <option value="ALL">All Projects</option>
              <option value="ASSIGNED">Assigned to Me</option>
            </NativeSelect>
          </div>
        )}
      </div>

      {/* Directory Table */}
      <div className="border-t border-b border-slate-200 overflow-hidden bg-white">
        <div className="py-2.5 px-1 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#17263A]">
              {title} ({filteredProjects.length})
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-link hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>
          <span className="text-xs text-slate-600">
            Click a project row below to scope privilege
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="p-6 text-center text-slate-600 text-xs">
            No projects available yet. Elevation will apply to global platform scope.
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-slate-600">No projects match the selected criteria.</p>
            <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F8FAFC] text-slate-600 font-semibold text-xs uppercase tracking-wider border-b border-[#DCE3EC]">
                <tr>
                  <th className="py-2.5 px-3">Project</th>
                  {!compact && <th className="py-2.5 px-2">Partner / Client</th>}
                  <th className="py-2.5 px-2">Target Stack</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]">
                {paginatedProjects.map((project) => {
                  const isSelected = selectedProjectId === project.id;
                  const isAssigned = Boolean(assignedProjectIds?.has(project.id));
                  return (
                    <tr
                      key={project.id}
                      onClick={() => {
                        if (!disabled) onSelectProject(project.id);
                      }}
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
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-[#244A70] text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            <FolderGit2 className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[#17263A] text-xs">
                                {project.name}
                              </span>
                              {isAssigned && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Assigned
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              ID: {getShortProjectId(project.id)}
                              {compact && project.partnerName ? ` • ${project.partnerName}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      {!compact && (
                        <td className="py-2.5 px-2 text-[#17263A]">
                          {project.partnerName || (
                            <span className="text-slate-500">Internal / Direct</span>
                          )}
                        </td>
                      )}

                      <td className="py-2.5 px-2">
                        {project.targetFramework ? (
                          <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-700 font-semibold">
                            {project.targetFramework}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-2">
                        <Badge variant={getStatusVariant(project.status)}>
                          {project.status || 'ACTIVE'}
                        </Badge>
                      </td>

                      <td className="align-middle py-2.5 px-3 text-center">
                        {isSelected ? (
                          <button
                            type="button"
                            disabled={disabled}
                            aria-pressed="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!disabled) onSelectProject('');
                            }}
                            title="Click to clear selection and return to Global scope"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary text-white rounded text-xs font-semibold cursor-pointer hover:bg-[#1c3957] disabled:opacity-60"
                          >
                            <Check className="w-3 h-3" />
                            Selected
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!disabled) onSelectProject(project.id);
                            }}
                            className="px-2.5 py-1 bg-white border border-[#DCE3EC] hover:border-brand-accent text-[#17263A] hover:text-link-hover rounded text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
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
        {totalPages > 1 && (
          <div className="flex items-center justify-between py-2.5 px-1 border-t border-[#DCE3EC]">
            <span className="text-xs text-slate-600">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3 h-3 shrink-0" />
                <span>Prev</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
