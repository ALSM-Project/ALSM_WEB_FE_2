import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Plus,
  Search,
  Building2,
  FolderKanban,
  CheckCircle2,
  Filter,
  RefreshCw,
  X,
} from 'lucide-react';
import { partnersApi } from '../../api/partners.api';
import { Partner } from '../../types/partner.types';
import { PartnerStatusBadge } from '../../components/PartnerStatusBadge';
import { RegisterPartnerModal } from '../../components/RegisterPartnerModal';
import { CreatePartnerProjectModal } from '../../components/CreatePartnerProjectModal';
import { Button, Pagination } from '@/shared/ui';
import { useAuth } from '@/features/auth/hooks/useAuth';

export interface PartnerListPageProps {
  openCreateModalOnInit?: boolean;
}

export const PartnerListPage: React.FC<PartnerListPageProps> = ({
  openCreateModalOnInit = false,
}) => {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [specialFilter, setSpecialFilter] = useState<'ALL' | 'ACTIVE' | 'HAS_PROJECTS' | 'HAS_EXPORTS'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(openCreateModalOnInit);
  const [selectedProjectPartner, setSelectedProjectPartner] = useState<Partner | null>(null);
  const [isCreateProjectModalOpen, setIsCreateProjectModalOpen] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await partnersApi.getPartners();
      setPartners(data);
    } catch (err) {
      setPartners([]);
      setLoadError(err instanceof Error ? err.message : 'The partner list could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = partners.filter((p) => {
    const matchSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.domain && p.domain.toLowerCase().includes(searchTerm.toLowerCase())) ||
      p.contactEmail.toLowerCase().includes(searchTerm.toLowerCase());

    const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;

    let matchSpecial = true;
    if (specialFilter === 'ACTIVE') {
      matchSpecial = p.status === 'ACTIVE';
    } else if (specialFilter === 'HAS_PROJECTS') {
      matchSpecial = (p.projectCount || 0) > 0;
    } else if (specialFilter === 'HAS_EXPORTS') {
      matchSpecial = (p.completedExportCount || 0) > 0;
    }

    return matchSearch && matchStatus && matchSpecial;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, specialFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPartners = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const totalPartners = partners.length;
  const activePartners = partners.filter((p) => p.status === 'ACTIVE').length;
  const totalProjects = partners.reduce((sum, p) => sum + (p.projectCount || 0), 0);
  const totalCompletedExports = partners.reduce((sum, p) => sum + (p.completedExportCount || 0), 0);

  return (
    <div className="space-y-5">
      {loadError && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center justify-between">
          <span>{loadError}</span>
          <Button variant="ghost" size="sm" onClick={loadData} className="text-red-700 hover:text-red-900 text-xs">
            Retry
          </Button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1 border-b border-slate-200/80">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Partner Directory</h1>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
            {partners.length} Total
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            className="flex items-center gap-1.5 text-xs text-slate-700 border-slate-200 hover:bg-slate-50 h-8"
            title="Refresh partners"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          {hasPermission('partner.create') && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsRegisterModalOpen(true)}
              className="flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-medium h-8 shadow-xs"
            >
              <Plus className="w-4 h-4" /> Add Partner
            </Button>
          )}
        </div>
      </div>

      {successNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {successNotice}
          </span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Metric Summary Cards - Filter Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Partners */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setSpecialFilter('ALL');
            setStatusFilter('ALL');
          }}
          className={`p-4 rounded-lg bg-white border shadow-xs space-y-1.5 cursor-pointer transition-all hover:border-slate-300 group ${
            specialFilter === 'ALL' && statusFilter === 'ALL'
              ? 'border-[#244A70] ring-1 ring-[#244A70] bg-blue-50/20'
              : 'border-slate-200'
          }`}
          title="Click to view all partner accounts"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-600 group-hover:text-[#244A70] transition-colors">Total Partners</span>
            <Building2 className="w-4 h-4 text-slate-400 group-hover:text-[#244A70] transition-colors" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">{totalPartners}</div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
            <span>Managed Modernization accounts</span>
            <span className="text-[#244A70] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">View all →</span>
          </div>
        </div>

        {/* Card 2: Active Modernization */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setSpecialFilter('ACTIVE');
            setStatusFilter('ACTIVE');
          }}
          className={`p-4 rounded-lg bg-white border shadow-xs space-y-1.5 cursor-pointer transition-all hover:border-emerald-300 group ${
            specialFilter === 'ACTIVE' || statusFilter === 'ACTIVE'
              ? 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-50/20'
              : 'border-slate-200'
          }`}
          title="Click to view active modernization partners"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-600 group-hover:text-emerald-700 transition-colors">Active Modernization</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 tracking-tight">{activePartners}</div>
          <div className="flex items-center justify-between text-[11px] text-emerald-700 pt-0.5">
            <span>Under active conversion SLA</span>
            <span className="font-semibold opacity-0 group-hover:opacity-100 transition-opacity">Filter active →</span>
          </div>
        </div>

        {/* Card 3: Total Projects */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setSpecialFilter('HAS_PROJECTS');
            setStatusFilter('ALL');
          }}
          className={`p-4 rounded-lg bg-white border shadow-xs space-y-1.5 cursor-pointer transition-all hover:border-indigo-300 group ${
            specialFilter === 'HAS_PROJECTS'
              ? 'border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50/20'
              : 'border-slate-200'
          }`}
          title="Click to view partners with active projects"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-600 group-hover:text-indigo-700 transition-colors">Total Projects</span>
            <FolderKanban className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">{totalProjects}</div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
            <span>Across BMS & COBOL domains</span>
            <span className="text-indigo-600 font-semibold opacity-0 group-hover:opacity-100 transition-opacity">With projects →</span>
          </div>
        </div>

        {/* Card 4: Completed Exports */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setSpecialFilter('HAS_EXPORTS');
            setStatusFilter('ALL');
          }}
          className={`p-4 rounded-lg bg-white border shadow-xs space-y-1.5 cursor-pointer transition-all hover:border-teal-300 group ${
            specialFilter === 'HAS_EXPORTS'
              ? 'border-teal-500 ring-1 ring-teal-500 bg-teal-50/20'
              : 'border-slate-200'
          }`}
          title="Click to view partners with delivered export bundles"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-600 group-hover:text-teal-700 transition-colors">Completed Exports</span>
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-bold text-teal-600 tracking-tight">{totalCompletedExports}</div>
          <div className="flex items-center justify-between text-[11px] text-teal-700 pt-0.5">
            <span>Delivered code bundles</span>
            <span className="font-semibold opacity-0 group-hover:opacity-100 transition-opacity">With exports →</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, domain, email..."
            className="w-full h-8 pl-9 pr-3 text-xs bg-slate-50/60 focus:bg-white border border-slate-200 focus:border-focus rounded-md text-slate-900 placeholder-slate-400 outline-none focus:ring-1 focus:ring-focus transition-colors"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <span className="text-xs text-slate-500 flex items-center gap-1 font-medium">
            <Filter className="w-3.5 h-3.5 text-slate-400" /> Status:
          </span>
          <NativeSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 text-xs bg-slate-50/60 focus:bg-white border border-slate-200 focus:border-focus rounded-md px-2.5 text-slate-700 outline-none focus:ring-1 focus:ring-focus font-medium transition-colors"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="SUSPENDED">Suspended</option>
          </NativeSelect>
        </div>
      </div>

      {/* Partner Data Table */}
      <div className="alsm-table-container rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
        <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Partner</th>
              <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap hidden @[1120px]:table-cell">Engagement Tier</th>
              <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap hidden @[1280px]:table-cell">Conversion Lead</th>
              <th className="py-3 px-2.5 @[1120px]:px-3.5 text-right whitespace-nowrap">Projects</th>
              <th className="py-3 px-2.5 @[1120px]:px-3.5 text-center whitespace-nowrap">Status</th>
              <th className="py-3 px-2.5 @[1120px]:px-3.5 text-center whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="align-middle py-12 text-center text-slate-500">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#244A70]" />
                    <span className="text-xs">Loading partner accounts...</span>
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="align-middle py-12 text-center text-slate-500">
                  <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-sm text-slate-800">No partner organizations found</p>
                  <p className="text-xs text-slate-500 mt-1">Try adjusting your search criteria or register a new partner.</p>
                </td>
              </tr>
            ) : (
              paginatedPartners.map((partner) => (
                <tr
                  key={partner.id}
                  onClick={() => navigate(`/partners/${partner.id}`)}
                  className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                >
                  <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle max-w-[180px]">
                    <div className="min-w-0">
                      <button
                        onClick={() => navigate(`/partners/${partner.id}`)}
                        className="font-semibold text-sm text-slate-900 group-hover:text-link-hover hover:underline text-left block transition-colors cursor-pointer truncate max-w-full"
                        title={partner.name}
                      >
                        {partner.name}
                      </button>
                      <div className="text-xs text-slate-500 font-medium mt-0.5 truncate" title={partner.contactEmail || partner.domain}>
                        {partner.contactEmail || partner.domain || '—'}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-left whitespace-nowrap font-medium text-slate-700 hidden @[1120px]:table-cell max-w-[165px]">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 truncate max-w-full" title={partner.engagementType || 'Dedicated Modernization'}>
                      {partner.engagementType || 'Dedicated Modernization'}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-left whitespace-nowrap hidden @[1280px]:table-cell">
                    <div className="font-semibold text-slate-800 text-xs truncate max-w-[150px]">
                      {partner.assignedStaffName || 'Not assigned'}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-right whitespace-nowrap tabular-nums">
                    <span className="font-bold text-sm text-slate-900">{partner.projectCount}</span>
                  </td>
                  <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-center whitespace-nowrap">
                    <PartnerStatusBadge status={partner.status} type="partner" />
                  </td>
                  <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/partners/${partner.id}`)}
                      className="w-[116px] h-8 justify-center text-xs font-medium"
                      title="View partner profile and projects"
                    >
                      View Details
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
        {!loading && (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            total={filtered.length}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setCurrentPage(1);
            }}
            itemLabel="partners"
          />
        )}
      </div>

      {/* Centered Register Partner Modal */}
      <RegisterPartnerModal
        isOpen={isRegisterModalOpen}
        onClose={() => {
          setIsRegisterModalOpen(false);
          if (openCreateModalOnInit) {
            navigate('/partners', { replace: true });
          }
        }}
        onSuccess={async (partner) => {
          setSuccessNotice(`Partner "${partner.name}" was created successfully.`);
          await loadData();
        }}
      />

      {/* Centered Create Partner Project Modal */}
      <CreatePartnerProjectModal
        isOpen={isCreateProjectModalOpen}
        onClose={() => {
          setIsCreateProjectModalOpen(false);
          setSelectedProjectPartner(null);
        }}
        partner={selectedProjectPartner}
        partnersList={partners}
        onSuccess={async () => {
          await loadData();
        }}
      />
    </div>
  );
};
