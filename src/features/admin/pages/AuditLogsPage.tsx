import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  FileSearch, Download, RefreshCw, User,
  FileText, CheckCircle2, Eye, AlertCircle
} from 'lucide-react';
import { adminApi, AuditLogDto } from '../api/admin.api';
import { Button, Pagination } from '@/shared/ui';
import { AuditDetailModal } from '../components/AuditDetailModal';
import { formatIpAddress } from '@/shared/utils/network';



export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogDto | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [dateRangeFilter, setDateRangeFilter] = useState<'ALL' | 'TODAY' | 'LAST_7D' | 'LAST_30D'>('ALL');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'actor_asc'>('date_desc');

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await adminApi.getAuditLogs({
        actor: searchTerm || undefined,
        action: actionFilter || undefined,
        resourceType: resourceFilter || undefined,
        limit: 100,
      });

      setLogs(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to load audit logs:', err);
      const msg = err?.response?.data?.message || err?.message;
      if (err?.response?.status === 403 || err?.response?.status === 401) {
        setErrorMsg('Access Denied: Platform Administrator authority is required to view system audit logs.');
      } else {
        setErrorMsg(msg || 'Failed to connect to audit log service');
      }
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter, resourceFilter]);

  // Filter & Sort
  const filteredLogs = useMemo(() => {
    return logs
      .filter((log) => {
        const term = searchTerm.toLowerCase();
        const matchesSearch =
          !term ||
          log.actor.toLowerCase().includes(term) ||
          log.action.toLowerCase().includes(term) ||
          (log.resourceId && log.resourceId.toLowerCase().includes(term)) ||
          (log.ipAddress && log.ipAddress.toLowerCase().includes(term)) ||
          formatIpAddress(log.ipAddress).toLowerCase().includes(term) ||
          JSON.stringify(log.metadata || {}).toLowerCase().includes(term);

        const matchesAction = !actionFilter || log.action === actionFilter;
        const matchesResource =
          !resourceFilter || log.resourceType?.toUpperCase() === resourceFilter.toUpperCase();

        // Date range filter
        const logTime = new Date(log.timestamp).getTime();
        const now = Date.now();
        let matchesDate = true;
        if (dateRangeFilter === 'TODAY') {
          matchesDate = now - logTime <= 24 * 60 * 60 * 1000;
        } else if (dateRangeFilter === 'LAST_7D') {
          matchesDate = now - logTime <= 7 * 24 * 60 * 60 * 1000;
        } else if (dateRangeFilter === 'LAST_30D') {
          matchesDate = now - logTime <= 30 * 24 * 60 * 60 * 1000;
        }

        return matchesSearch && matchesAction && matchesResource && matchesDate;
      })
      .sort((a, b) => {
        if (sortBy === 'date_asc') return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
        if (sortBy === 'actor_asc') return a.actor.localeCompare(b.actor);
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });
  }, [logs, searchTerm, actionFilter, resourceFilter, dateRangeFilter, sortBy]);

  // Pagination slicing
  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  const handleExportCsv = async () => {
    try {
      setExportingCsv(true);
      const csvHeader = 'Timestamp,Actor,Action,Target Resource,Resource ID,IP Address,Details\n';
      const csvRows = filteredLogs
        .map((log) =>
          [
            `"${log.timestamp}"`,
            `"${log.actor}"`,
            `"${log.action}"`,
            `"${(log.resourceType || '').toUpperCase()}"`,
            `"${log.resourceId || ''}"`,
            `"${formatIpAddress(log.ipAddress)}"`,
            `"${JSON.stringify(log.metadata || {}).replace(/"/g, '""')}"`,
          ].join(',')
        )
        .join('\n');

      const blob = new Blob([csvHeader + csvRows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `alsm-simulated-audit-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setExportNotice('Simulated audit log exported to CSV successfully.');
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Failed to export audit logs:', err);
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportPdf = async () => {
    try {
      setExportingPdf(true);
      const blob = await adminApi.exportAuditLogsPdf({
        action: actionFilter || undefined,
        resourceType: resourceFilter || undefined,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `alsm-audit-logs-${new Date().toISOString().slice(0, 10)}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportNotice('Audit logs PDF exported successfully.');
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.warn('Backend PDF export failed, falling back to print-to-PDF:', err);
      window.print();
    } finally {
      setExportingPdf(false);
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setActionFilter('');
    setResourceFilter('');
    setDateRangeFilter('ALL');
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">
            Audit Logs
          </h1>
        </div>

        {/* Action Controls: Refresh, Export CSV, Export PDF */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchLogs}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] text-[#17263A] rounded-xl text-xs font-semibold hover:bg-[#F8FAFC] transition-colors shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#244A70] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            disabled={exportingCsv}
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-[#244A70] text-link rounded-xl text-xs font-semibold hover:bg-[#EEF1F6] transition-colors shadow-xs cursor-pointer"
            title="Download filtered audit records in CSV format"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv ? 'Exporting...' : 'Export CSV'}
          </button>

          <button
            disabled={exportingPdf}
            onClick={handleExportPdf}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] text-[#17263A] rounded-xl text-xs font-semibold hover:bg-[#F8FAFC] transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            title="Download authoritative audit logs in PDF format"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            {exportingPdf ? 'Exporting PDF...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 font-bold">&times;</button>
        </div>
      )}

      {exportNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{exportNotice}</span>
          </div>
          <button onClick={() => setExportNotice(null)} className="text-emerald-500 font-bold">&times;</button>
        </div>
      )}

      {/* Filter / Search Bar (Requirement H) */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] p-4 shadow-xs space-y-3">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative w-full xl:w-80">
            <input
              type="text"
              placeholder="Search by actor, action, IP or target..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-8 pl-9 pr-4 bg-white border border-[#DCE3EC] rounded-xl text-xs focus:ring-2 focus:ring-focus outline-none"
            />
            <FileSearch className="w-4 h-4 text-[#526071] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
            {/* Date Range Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#526071]">Date:</span>
              <NativeSelect
                value={dateRangeFilter}
                onChange={(e) => {
                  setDateRangeFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="h-8 px-2.5 rounded-xl border border-[#DCE3EC] text-xs bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
              >
                <option value="ALL">All Time</option>
                <option value="TODAY">Today (24h)</option>
                <option value="LAST_7D">Last 7 Days</option>
                <option value="LAST_30D">Last 30 Days</option>
              </NativeSelect>
            </div>

            {/* Action Type Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#526071]">Action:</span>
              <NativeSelect
                className="h-8 px-2.5 rounded-xl border border-[#DCE3EC] text-xs bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">All Actions</option>
                <option value="LOGIN">LOGIN</option>
                <option value="IMPERSONATE">IMPERSONATE</option>
                <option value="USER_LOCKED">USER_LOCKED</option>
                <option value="USER_OFFBOARDED">USER_OFFBOARDED</option>
                <option value="ROLE_GRANTED">ROLE_GRANTED</option>
                <option value="ROLE_REVOKED">ROLE_REVOKED</option>
                <option value="CONTRACT_SIGNED">CONTRACT_SIGNED</option>
                <option value="DISCOUNT_APPROVED">DISCOUNT_APPROVED</option>
                <option value="PROJECT_ASSIGNED">PROJECT_ASSIGNED</option>
                <option value="CONVERSION_EXPORT">CONVERSION_EXPORT</option>
              </NativeSelect>
            </div>

            {/* Target Resource Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#526071]">Target:</span>
              <NativeSelect
                className="h-8 px-2.5 rounded-xl border border-[#DCE3EC] text-xs bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
                value={resourceFilter}
                onChange={(e) => {
                  setResourceFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">All Targets</option>
                <option value="ORGANIZATION">ORGANIZATION</option>
                <option value="USER">USER</option>
                <option value="PROJECT">PROJECT</option>
                <option value="ROLE">ROLE</option>
                <option value="PERMISSION">PERMISSION</option>
                <option value="QUOTE">QUOTE</option>
                <option value="CONVERSION">CONVERSION</option>
              </NativeSelect>
            </div>

            {/* Sort Order */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#526071]">Sort:</span>
              <NativeSelect
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-[#DCE3EC] text-xs bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
              >
                <option value="date_desc">Newest to Oldest</option>
                <option value="date_asc">Oldest to Newest</option>
                <option value="actor_asc">Actor (A-Z)</option>
              </NativeSelect>
            </div>
          </div>
        </div>
      </div>

      {/* Audit Log Table (Requirement H) */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] overflow-hidden shadow-xs">
        <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-[#526071] uppercase tracking-wider">
                <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Timestamp</th>
                <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Actor</th>
                <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Action</th>
                <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Target Resource</th>
                <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap hidden @[1280px]:table-cell">IP Address</th>
                <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Audit Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EC]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#526071]">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin" />
                      <span>Reading simulated audit records...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#526071]">
                    <FileSearch className="w-8 h-8 mx-auto text-[#526071]/40 mb-2" />
                    <div>No audit records match the selected parameters.</div>
                    <Button variant="outline" size="sm" onClick={resetFilters} className="mt-3 text-xs">
                      Reset Filters
                    </Button>
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                  >
                    {/* Timestamp */}
                    <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle font-mono text-[11px] text-[#526071] whitespace-nowrap tabular-nums">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>

                    {/* Actor */}
                    <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle font-semibold text-[#17263A] whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#244A70] shrink-0" />
                        <span className="truncate max-w-[140px]" title={log.actor}>{log.actor}</span>
                      </div>
                    </td>

                    {/* Action */}
                    <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle whitespace-nowrap">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded font-semibold bg-[#F8FAFC] border border-[#DCE3EC] text-[#17263A] group-hover:border-[#244A70]/30 transition-colors inline-flex items-center whitespace-nowrap">
                        {log.action}
                      </span>
                    </td>

                    {/* Target Resource (ObjectId moved to Details modal) */}
                    <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-[#17263A]">
                      <div className="font-semibold text-xs whitespace-nowrap" title={log.resourceId || undefined}>{log.resourceType?.toUpperCase()}</div>
                    </td>

                    {/* IP Address (Requirement H) */}
                    <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums hidden @[1280px]:table-cell">
                      {formatIpAddress(log.ipAddress)}
                    </td>

                    {/* Context / Metadata */}
                    <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-[#526071] font-mono text-[11px]">
                      <div className="flex items-center justify-between gap-2 max-w-[190px] @[1280px]:max-w-[260px]">
                        <span className="truncate text-slate-700">
                          {log.metadata && Object.keys(log.metadata).length > 0
                            ? Object.entries(log.metadata)
                                .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                                .join(' | ')
                            : '-'}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                          className="shrink-0 text-link hover:text-link-hover hover:bg-blue-100/70 p-1 rounded-md transition-colors cursor-pointer opacity-70 group-hover:opacity-100"
                          title="View audit details"
                          aria-label="View audit details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar (Requirement H) */}
        {!loading && (
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            total={filteredLogs.length}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setCurrentPage(1);
            }}
            itemLabel="records"
            className="border-[#DCE3EC]"
          />
        )}
      </div>

      {/* Audit Log Detail Modal */}
      <AuditDetailModal
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        log={selectedLog}
      />
    </div>
  );
};

export default AuditLogsPage;
