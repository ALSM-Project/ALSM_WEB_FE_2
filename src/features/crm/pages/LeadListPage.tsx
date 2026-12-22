import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Search, Plus, Phone, Mail, Building,
  TrendingUp, Users, ArrowUpDown, UserCheck
} from 'lucide-react';
import { crmApi, LeadDto } from '../api/crm.api';
import { Button, Pagination } from '@/shared/ui';
import { FilterToolbar, ResponsiveOptionFilter } from '@/shared/ui/FilterToolbar';
import { formatVnd } from '@/shared/utils/currency';
import { AddLeadModal } from '../components/AddLeadModal';

export const LeadListPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  type LeadSortMode = 'CREATED_ASC' | 'CREATED_DESC' | 'SCORE_DESC' | 'SCORE_ASC';
  const [sortMode, setSortMode] = useState<LeadSortMode>('CREATED_DESC');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modal State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  const sortBy = sortMode.startsWith('SCORE') ? 'score' : 'createdAt';
  const sortOrder: 'asc' | 'desc' = sortMode.endsWith('_ASC') ? 'asc' : 'desc';

  const { data: pagedData, isLoading: loading, refetch } = useQuery({
    queryKey: ['crmLeads', { page: currentPage, pageSize, stage: stageFilter, search: debouncedSearch, sortBy, sortOrder }],
    queryFn: async ({ signal }) => {
      if (typeof crmApi.getLeadsPaginated === 'function') {
        return crmApi.getLeadsPaginated(
          {
            page: currentPage,
            pageSize,
            stage: stageFilter === 'ALL' ? undefined : stageFilter,
            search: debouncedSearch || undefined,
            sortBy,
            sortOrder,
          },
          signal,
        );
      }
      const all = await crmApi.getLeads(
        {
          stage: stageFilter === 'ALL' ? undefined : stageFilter,
          search: debouncedSearch || undefined,
        },
        signal,
      );
      const sorted = [...all].sort((a, b) => {
        if (sortBy === 'score') {
          return sortOrder === 'asc' ? (a.score || 0) - (b.score || 0) : (b.score || 0) - (a.score || 0);
        }
        const ta = new Date(a.createdAt || a.lastContactAt || a.updatedAt || 0).getTime() || 0;
        const tb = new Date(b.createdAt || b.lastContactAt || b.updatedAt || 0).getTime() || 0;
        return sortOrder === 'asc' ? ta - tb : tb - ta;
      });
      const total = sorted.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(currentPage, totalPages);
      return {
        items: sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
        page: safePage,
        pageSize,
        total,
        totalPages,
      };
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const fetchLeads = () => {
    void refetch();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedSearch(searchTerm.trim());
    setCurrentPage(1);
  };

  const sortedLeads = pagedData?.items ?? [];
  const totalLeadsCount = pagedData?.total ?? sortedLeads.length;
  const totalPages = pagedData?.totalPages ?? Math.max(1, Math.ceil(totalLeadsCount / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedLeads = sortedLeads;

  const cycleSortMode = () => {
    setSortMode((prev) => {
      if (prev === 'CREATED_ASC') return 'CREATED_DESC';
      if (prev === 'CREATED_DESC') return 'SCORE_DESC';
      if (prev === 'SCORE_DESC') return 'SCORE_ASC';
      return 'CREATED_ASC';
    });
  };

  const sortLabel =
    sortMode === 'CREATED_ASC'
      ? 'Oldest to Newest'
      : sortMode === 'CREATED_DESC'
        ? 'Newest to Oldest'
        : sortMode === 'SCORE_DESC'
          ? 'Score: High-to-Low'
          : 'Score: Low-to-High';

  // Reset to first page when filtering or searching
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, stageFilter, sortMode]);

  const getStageBadge = (stage: LeadDto['stage']) => {
    const baseClass =
      'inline-flex items-center justify-center h-6 min-w-[96px] px-2.5 rounded-full text-xs font-medium border whitespace-nowrap';
    switch (stage) {
      case 'NEW':
        return <span className={`${baseClass} bg-slate-100 text-slate-700 border-slate-200`}>New</span>;
      case 'CONTACTED':
        return <span className={`${baseClass} bg-blue-50 text-blue-700 border-blue-200`}>Contacted</span>;
      case 'QUALIFIED':
        return <span className={`${baseClass} bg-indigo-50 text-indigo-700 border-indigo-200`}>Qualified</span>;
      case 'PROPOSAL':
        return <span className={`${baseClass} bg-amber-50 text-amber-700 border-amber-200`}>Proposal</span>;
      case 'NEGOTIATION':
        return <span className={`${baseClass} bg-sky-50 text-sky-700 border-sky-200`}>Negotiation</span>;
      case 'WON':
        return <span className={`${baseClass} bg-emerald-50 text-emerald-700 border-emerald-200`}>Won</span>;
      case 'LOST':
        return <span className={`${baseClass} bg-rose-50 text-rose-700 border-rose-200`}>Lost</span>;
      default:
        return <span className={`${baseClass} bg-slate-100 text-slate-800 border-slate-200`}>{stage}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">
            Leads
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/sales/pipeline')}
            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-[#DCE3EC] text-[#17263A] rounded-xl text-xs font-semibold hover:bg-[#F8FAFC] transition-colors shadow-xs cursor-pointer"
          >
            <TrendingUp className="w-4 h-4 text-[#244A70]" />
            Pipeline Kanban
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary-hover transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          Add lead
          </button>
        </div>
      </div>

      {/* Filter / Search Bar (Container-Aware: Segmented buttons on wide screens, Dropdown on narrow) */}
      <FilterToolbar
        compactBelow={1120}
        hasActiveFilters={Boolean(searchTerm || stageFilter !== 'ALL' || sortMode !== 'CREATED_DESC')}
        onResetFilters={() => {
          setSearchTerm('');
          setStageFilter('ALL');
          setSortMode('CREATED_DESC');
          setCurrentPage(1);
        }}
        actions={
          <button
            type="button"
            onClick={cycleSortMode}
            className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-semibold border border-[#DCE3EC] bg-white text-[#17263A] hover:bg-slate-50 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            title="Change lead sort order"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>{sortLabel}</span>
          </button>
        }
      >
        <form noValidate onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px]">
          <input
            type="text"
            placeholder="Search by company, contact, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-8 pl-9 pr-4 bg-white border border-[#DCE3EC] rounded-xl text-xs focus:ring-2 focus:ring-focus outline-none"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
        </form>

        <ResponsiveOptionFilter
          label="Stage"
          ariaLabel="Stage filter"
          collapseBelow={1800}
          value={stageFilter}
          onChange={(st) => {
            setStageFilter(st);
            setCurrentPage(1);
          }}
          options={[
            { value: 'ALL', label: 'All', dropdownLabel: 'All stages' },
            { value: 'NEW', label: 'New' },
            { value: 'CONTACTED', label: 'Contacted' },
            { value: 'QUALIFIED', label: 'Qualified' },
            { value: 'PROPOSAL', label: 'Proposal' },
            { value: 'NEGOTIATION', label: 'Negotiation' },
            { value: 'WON', label: 'Won' },
            { value: 'LOST', label: 'Lost' },
          ]}
        />
      </FilterToolbar>

      {/* Leads Table */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-3 text-left whitespace-nowrap">Contact & Company</th>
                <th className="py-3 px-3 text-left whitespace-nowrap">Contact Info</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Deal Value</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Stage</th>
                <th className="py-3 px-3 text-left whitespace-nowrap">Assigned Rep</th>
                <th className="py-3 px-3 text-left whitespace-nowrap">Last Activity</th>
                <th className="py-3 px-3 text-center whitespace-nowrap w-[140px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EC] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="align-middle py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin" />
                      <span>Loading ...</span>
                    </div>
                  </td>
                </tr>
              ) : sortedLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="align-middle py-12 text-center text-slate-500">
                    <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    No leads found matching your criteria.
                  </td>
                </tr>
              ) : (
                paginatedLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => navigate(`/sales/leads/${lead.id}`)}
                    className="hover:bg-[#F8FAFC] cursor-pointer transition-colors group"
                    title="Click to view lead details"
                  >
                    <td className="py-2.5 px-3 align-middle max-w-[200px]">
                      <div className="font-semibold text-xs text-[#17263A] group-hover:text-[#244A70] transition-colors truncate" title={lead.contactName}>
                        {lead.contactName}
                      </div>
                      <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 mt-0.5 min-w-0">
                        <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate" title={lead.company}>{lead.company}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-middle max-w-[200px]">
                      <div className="text-xs text-slate-700 font-medium flex items-center gap-1.5 min-w-0">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate" title={lead.email}>{lead.email}</span>
                      </div>
                      {lead.phone && (
                        <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 mt-0.5 tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{lead.phone}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap tabular-nums font-semibold text-xs text-slate-800">
                      {formatVnd(lead.dealValue || 0)}
                    </td>
                    <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap">
                      {getStageBadge(lead.stage)}
                    </td>
                    <td className="py-2.5 px-3 align-middle text-left text-xs text-slate-700 max-w-[150px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate" title={lead.assignedToName || 'Unassigned'}>
                          {lead.assignedToName || 'Unassigned'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-middle text-left whitespace-nowrap tabular-nums text-xs text-slate-500 font-medium">
                      {lead.lastContactAt
                        ? new Date(lead.lastContactAt).toLocaleDateString()
                        : 'No activity'}
                    </td>
                    <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap w-[140px]">
                      <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-[116px] h-8 text-xs font-medium justify-center"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/sales/leads/${lead.id}`);
                          }}
                        >
                          View Details
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <Pagination
          page={safeCurrentPage}
          pageSize={pageSize}
          total={totalLeadsCount}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setCurrentPage(1);
          }}
          itemLabel="leads"
          className="border-[#DCE3EC]"
        />
      </div>

      {/* Add Lead Modal */}
      <AddLeadModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={(created) => {
          fetchLeads();
          navigate(`/sales/leads/${created.id}`);
        }}
      />
    </div>
  );
};
