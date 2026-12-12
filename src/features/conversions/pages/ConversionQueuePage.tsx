import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { Button, Card, Modal, PageHeader } from '@/shared/ui';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  conversionError,
  conversionQueueService,
  type JobStatus,
  type OperationalJobSummary,
  type OperationalServiceModel,
} from '../services/conversion-queue.service';
import { tokenStore } from '@/services/api/tokenStore';
import { ConversionTroubleshootingWorkspace } from '../components/ConversionTroubleshootingWorkspace';
import { LiveQueueOrderPanel } from '../components/LiveQueueOrderPanel';

const STATUS_OPTIONS: JobStatus[] = [
  'QUEUED',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'DEAD',
  'CANCELLED',
];

const STATUS_STYLES: Record<JobStatus, string> = {
  QUEUED: 'bg-slate-100 text-slate-700 border-slate-200',
  PROCESSING: 'bg-amber-50 text-amber-800 border-amber-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  FAILED: 'bg-rose-50 text-rose-800 border-rose-200',
  DEAD: 'bg-rose-100 text-rose-900 border-rose-300',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
};

const SERVICE_MODEL_LABELS: Record<OperationalServiceModel, string> = {
  PLATFORM_BASED: 'Platform-Based Modernization',
  MANAGED_SERVICES: 'Managed Modernization Services',
};

const SCOPE_LABELS = {
  PLATFORM: 'Platform-Wide Operations',
  ASSIGNED: 'Assigned Conversion Scope',
  ORGANIZATION: 'Organization Scope',
} as const;

const formatDuration = (durationMs: number | null): string => {
  if (durationMs === null || durationMs < 0) return '—';
  if (durationMs < 1000) return `${durationMs}ms`;
  const secs = Math.round(durationMs / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ${secs % 60}s`;
};

const isForbiddenError = (error: unknown): boolean =>
  (error as { response?: { status?: number } })?.response?.status === 403;

export default function ConversionQueuePage({ reviewOnly = false }: { reviewOnly?: boolean }) {
  const { user, isLoading, hasPermission } = useAuth();
  const session = useSyncExternalStore(tokenStore.subscribe, tokenStore.epoch);
  const [searchParams] = useSearchParams();
  if (isLoading) return <p role="status" className="text-xs text-slate-500">Loading session...</p>;
  if (!user || !tokenStore.getRefreshToken() || tokenStore.isLogoutPending()) {
    return <p role="alert" className="text-xs text-rose-600">Sign in to view the conversion queue.</p>;
  }
  if (!hasPermission(reviewOnly ? 'quality-review.manage' : 'conversions.queue.view')) {
    return <p role="alert" className="text-xs text-rose-600">You do not have permission to view this queue.</p>;
  }
  const identity = `${user.id}:${session}:${user.effectivePermissions?.join(',')}:${user.isPlatformAdmin}`;
  return (
    <ScopedConversionQueue
      key={`${identity}:${searchParams.get('projectId') || ''}:${reviewOnly}`}
      identity={identity}
      reviewOnly={reviewOnly}
    />
  );
}

function ScopedConversionQueue({ identity, reviewOnly }: { identity: string; reviewOnly: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProjectId = searchParams.get('projectId') || '';

  const [activePageTab, setActivePageTab] = useState<'queue' | 'troubleshoot' | 'worker' | 'dataMigration'>(
    searchParams.get('tab') === 'troubleshoot' ? 'troubleshoot' : 'queue',
  );
  const [serviceModeFilter, setServiceModeFilter] = useState<'' | OperationalServiceModel>('');
  const [organizationFilter, setOrganizationFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [statusFilter, setStatusFilter] = useState<JobStatus | ''>(reviewOnly ? 'COMPLETED' : '');
  const [typeFilter, setTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  const [selectedJobId, setSelectedJobId] = useState('');
  const [troubleshootTargetJobId, setTroubleshootTargetJobId] = useState('');
  const [retryTargetJob, setRetryTargetJob] = useState<OperationalJobSummary | null>(null);
  const [retryReason, setRetryReason] = useState('');
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionFailed, setActionFailed] = useState(false);
  const retryInFlight = useRef(false);

  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobileView(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { hasPermission } = useAuth();
  const canRetry = hasPermission('conversions.retry');
  const canTroubleshoot = hasPermission('conversions.troubleshoot.view');

  const queryParams = {
    organizationId: organizationFilter || undefined,
    projectId: projectFilter || undefined,
    serviceMode: serviceModeFilter || undefined,
    status: statusFilter || undefined,
    conversionType: typeFilter || undefined,
    from: fromDate || undefined,
    to: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    search: searchQuery.trim() || undefined,
    page,
    limit,
  };

  const jobsQuery = useQuery({
    queryKey: ['conversion-monitoring', identity, queryParams],
    queryFn: ({ signal }) => conversionQueueService.listOperationalJobs(queryParams, signal),
    refetchInterval: 10000,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['conversion-monitoring-detail', identity, selectedJobId],
    queryFn: ({ signal }) => conversionQueueService.getOperationalJobDetail(selectedJobId, signal),
    enabled: Boolean(selectedJobId),
    refetchInterval: 10000,
    retry: false,
  });

  const workerHealthQuery = useQuery({
    queryKey: ['conversion-worker-health', identity],
    queryFn: ({ signal }) => conversionQueueService.getWorkerHealth(signal),
    enabled: activePageTab === 'worker',
    refetchInterval: activePageTab === 'worker' ? 10000 : false,
    retry: false,
  });

  const dataMigrationJobsQuery = useQuery({
    queryKey: ['data-migration-monitoring', identity],
    queryFn: ({ signal }) => conversionQueueService.listOperationalDataMigrationJobs(signal),
    enabled: activePageTab === 'dataMigration',
    refetchInterval: activePageTab === 'dataMigration' ? 10000 : false,
    retry: false,
  });

  const monitoringData = jobsQuery.data;
  const items = monitoringData?.items ?? [];
  const total = monitoringData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const metrics = monitoringData?.metrics ?? {
    total: 0,
    queued: 0,
    processing: 0,
    completed: 0,
    failed: 0,
    dead: 0,
    cancelled: 0,
  };

  const organizations = monitoringData?.organizations ?? [];
  const availableOrganizations = serviceModeFilter
    ? organizations.filter((org) => org.serviceMode === serviceModeFilter)
    : organizations;
  const projects = monitoringData?.projects ?? [];
  const availableProjects = projects.filter(
    (proj) =>
      (!serviceModeFilter || proj.serviceMode === serviceModeFilter) &&
      (!organizationFilter || proj.organizationId === organizationFilter),
  );

  const failedItems = items.filter((job) => job.status === 'FAILED' || job.status === 'DEAD');
  const detailJob = detailQuery.data;
  const hasActiveFilters = Boolean(
    serviceModeFilter ||
      organizationFilter ||
      projectFilter ||
      statusFilter ||
      typeFilter ||
      fromDate ||
      toDate ||
      searchQuery.trim(),
  );

  const handleResetFilters = () => {
    setServiceModeFilter('');
    setOrganizationFilter('');
    setProjectFilter('');
    setStatusFilter(reviewOnly ? 'COMPLETED' : '');
    setTypeFilter('');
    setFromDate('');
    setToDate('');
    setSearchQuery('');
    setPage(1);
    const next = new URLSearchParams(searchParams);
    next.delete('projectId');
    setSearchParams(next, { replace: true });
  };

  const handleConfirmRetryJob = async () => {
    if (
      !retryTargetJob ||
      !canRetry ||
      retryInFlight.current ||
      !['FAILED', 'DEAD'].includes(retryTargetJob.status)
    ) {
      return;
    }
    retryInFlight.current = true;
    const targetId = retryTargetJob.id;
    const targetOrgId = retryTargetJob.organizationId;
    const reason = retryReason.trim();
    setRetryTargetJob(null);
    setRetryReason('');
    setRetryingJobId(targetId);
    setActionMessage(null);
    try {
      await conversionQueueService.retryJob(targetId, targetOrgId, reason || undefined);
      const refreshed = await jobsQuery.refetch();
      const refreshedDetail = selectedJobId === targetId ? await detailQuery.refetch() : undefined;
      const refreshFailed = refreshed.error || refreshedDetail?.error;
      setActionFailed(Boolean(refreshFailed));
      setActionMessage(
        refreshFailed
          ? 'Retry accepted, but the queue could not be refreshed. Refresh to see the current state.'
          : `Retry accepted for job ${targetId}. Queue refreshed from the server.`,
      );
    } catch (err: unknown) {
      setActionFailed(true);
      setActionMessage(`Failed to retry job: ${conversionError(err)}`);
      await jobsQuery.refetch();
      if (selectedJobId === targetId) await detailQuery.refetch();
    } finally {
      retryInFlight.current = false;
      setRetryingJobId(null);
    }
  };

  const handleOpenTroubleshooting = (job: OperationalJobSummary) => {
    setSelectedJobId(job.id);
    setTroubleshootTargetJobId(job.id);
    setActivePageTab('troubleshoot');
  };

  const reportingPeriodLabel =
    fromDate || toDate
      ? `Reporting window: ${fromDate || 'Beginning'} to ${toDate || 'Present'}`
      : 'Reporting window: All recorded jobs in authorized scope';

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Top Header */}
      <PageHeader
        title={reviewOnly ? 'Conversion Quality Reviews' : 'Conversion Queue & Operations'}
        badge={
          jobsQuery.data?.scope ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200">
              {SCOPE_LABELS[jobsQuery.data.scope]}
            </span>
          ) : undefined
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void jobsQuery.refetch();
              if (activePageTab === 'worker') void workerHealthQuery.refetch();
            }}
            disabled={jobsQuery.isFetching}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${jobsQuery.isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        }
      />

      {/* Top Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 text-xs sm:text-sm" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activePageTab === 'queue'}
          onClick={() => setActivePageTab('queue')}
          className={`px-4 py-2.5 font-medium transition-all border-b-2 cursor-pointer whitespace-nowrap ${
            activePageTab === 'queue'
              ? 'border-[#244A70] text-[#244A70] font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          Queue Monitoring
        </button>

        {canTroubleshoot && (
          <button
            type="button"
            role="tab"
            aria-selected={activePageTab === 'troubleshoot'}
            onClick={() => setActivePageTab('troubleshoot')}
            className={`px-4 py-2.5 font-medium transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activePageTab === 'troubleshoot'
                ? 'border-[#244A70] text-[#244A70] font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>Troubleshooting &amp; Error Investigation</span>
            {metrics.dead > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                {metrics.dead}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activePageTab === 'worker'}
          onClick={() => setActivePageTab('worker')}
          className={`px-4 py-2.5 font-medium transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activePageTab === 'worker'
              ? 'border-[#244A70] text-[#244A70] font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <Server className="w-3.5 h-3.5 shrink-0" />
          <span>Worker Health</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activePageTab === 'dataMigration'}
          onClick={() => setActivePageTab('dataMigration')}
          className={`px-4 py-2.5 font-medium transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activePageTab === 'dataMigration'
              ? 'border-[#244A70] text-[#244A70] font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Data Migration Queue</span>
        </button>
      </div>

      {/* Status / Action Feedback */}
      {actionMessage && (
        <div
          role={actionFailed ? 'alert' : 'status'}
          className={`p-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
            actionFailed
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{actionMessage}</span>
          <button type="button" onClick={() => setActionMessage(null)} className="cursor-pointer shrink-0" aria-label="Dismiss message">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Data Migration Queue Monitoring Tab (Sanitized metadata only) */}
      {activePageTab === 'dataMigration' && (
        <Card className="p-4 sm:p-5 border border-slate-200 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#17263A]">Legacy Data Migration Jobs</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sanitized BullMQ data-migration job statuses and record counters (zero raw business records exposed).
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void dataMigrationJobsQuery.refetch()}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataMigrationJobsQuery.isFetching ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>
          {dataMigrationJobsQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading data migration queue…</p>
          ) : dataMigrationJobsQuery.isError ? (
            <p className="text-xs text-rose-600">{conversionError(dataMigrationJobsQuery.error)}</p>
          ) : (dataMigrationJobsQuery.data ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No data migration jobs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-2.5 px-3">Organization / Project</th>
                    <th className="py-2.5 px-3">Datasets</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Prepared / Source</th>
                    <th className="py-2.5 px-3 text-right">Rejected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(dataMigrationJobsQuery.data ?? []).map((dm) => (
                    <tr key={dm.id}>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-[#17263A]">{dm.projectName}</div>
                        <div className="text-[11px] text-slate-500">{dm.organizationName}</div>
                      </td>
                      <td className="py-2 px-3 font-mono">{dm.datasetCount}</td>
                      <td className="py-2 px-3 font-semibold">{dm.status} ({dm.progressPct}%)</td>
                      <td className="py-2 px-3 text-right font-mono">{dm.preparedRecordCount} / {dm.sourceRecordCount}</td>
                      <td className="py-2 px-3 text-right font-mono text-amber-700">{dm.rejectedRecordCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Worker Health Tab */}
      {activePageTab === 'worker' && (
        <Card className="p-4 sm:p-5 border border-slate-200 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#17263A] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#244A70]" />
                <span>Conversion Worker &amp; BullMQ Health</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live queue connectivity and worker availability reported by the backend queue adapter.
              </p>
            </div>
            {workerHealthQuery.data && (
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  workerHealthQuery.data.queueConnected && workerHealthQuery.data.workerAvailable
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {workerHealthQuery.data.queueConnected
                  ? workerHealthQuery.data.workerAvailable
                    ? `Worker Online (${workerHealthQuery.data.workerCount})`
                    : 'Queue Connected · No Active Worker'
                  : 'Queue Disconnected'}
              </span>
            )}
          </div>

          {workerHealthQuery.isLoading ? (
            <p role="status" className="text-xs text-slate-500 py-4">Checking live worker &amp; Redis health...</p>
          ) : workerHealthQuery.isError ? (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              Unable to retrieve worker health: {conversionError(workerHealthQuery.error)}
            </div>
          ) : workerHealthQuery.data ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <dt className="text-[11px] font-semibold text-slate-500 uppercase">Queue Connection</dt>
                  <dd className="text-sm font-bold text-[#17263A] mt-1">
                    {workerHealthQuery.data.queueConnected ? 'Connected' : 'Unavailable'}
                  </dd>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <dt className="text-[11px] font-semibold text-slate-500 uppercase">Active Workers</dt>
                  <dd className="text-sm font-bold text-[#17263A] mt-1">{workerHealthQuery.data.workerCount}</dd>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <dt className="text-[11px] font-semibold text-slate-500 uppercase">Waiting</dt>
                  <dd className="text-sm font-bold text-[#17263A] mt-1">{workerHealthQuery.data.waiting}</dd>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <dt className="text-[11px] font-semibold text-slate-500 uppercase">Active</dt>
                  <dd className="text-sm font-bold text-amber-700 mt-1">{workerHealthQuery.data.active}</dd>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <dt className="text-[11px] font-semibold text-slate-500 uppercase">Failed (Queue)</dt>
                  <dd className="text-sm font-bold text-rose-700 mt-1">{workerHealthQuery.data.failed}</dd>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <dt className="text-[11px] font-semibold text-slate-500 uppercase">Last Completed</dt>
                  <dd className="text-xs font-semibold text-[#17263A] mt-1">
                    {workerHealthQuery.data.lastCompletedAt
                      ? new Date(workerHealthQuery.data.lastCompletedAt).toLocaleString()
                      : 'No completed jobs'}
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}
        </Card>
      )}

      {/* Queue Monitoring & Troubleshooting Content */}
      {activePageTab !== 'worker' && (
        <div className="space-y-5">
          {/* Operational Overview */}
          <section aria-label="Operational monitoring overview" className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#244A70]" />
                <h2 className="text-xs font-bold text-[#17263A] uppercase tracking-wider">
                  Operational Overview
                </h2>
              </div>
              <span className="text-[11px] text-slate-500 font-medium">{reportingPeriodLabel}</span>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
                <dt className="text-[10px] font-bold text-slate-500 uppercase">Total Jobs</dt>
                <dd aria-label="Total jobs" className="text-xl font-extrabold text-[#17263A] mt-0.5">{metrics.total}</dd>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-white">
                <dt className="text-[10px] font-bold text-slate-500 uppercase">Queued</dt>
                <dd aria-label="Waiting jobs" className="text-xl font-extrabold text-[#17263A] mt-0.5">{metrics.queued}</dd>
              </div>
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/30">
                <dt className="text-[10px] font-bold text-amber-800 uppercase">Processing</dt>
                <dd aria-label="Processing jobs" className="text-xl font-extrabold text-amber-700 mt-0.5">{metrics.processing}</dd>
              </div>
              <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/30">
                <dt className="text-[10px] font-bold text-emerald-800 uppercase">Completed</dt>
                <dd aria-label="Completed jobs" className="text-xl font-extrabold text-emerald-700 mt-0.5">{metrics.completed}</dd>
              </div>
              <div className="p-3 rounded-lg border border-rose-200 bg-rose-50/30">
                <dt className="text-[10px] font-bold text-rose-800 uppercase">Failed</dt>
                <dd aria-label="Failed jobs" className="text-xl font-extrabold text-rose-700 mt-0.5">{metrics.failed}</dd>
              </div>
              <div className="p-3 rounded-lg border border-rose-300 bg-rose-50/60">
                <dt className="text-[10px] font-bold text-rose-900 uppercase">Dead Letter</dt>
                <dd aria-label="Dead letter jobs" className="text-xl font-extrabold text-rose-800 mt-0.5">{metrics.dead}</dd>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/40">
                <dt className="text-[10px] font-bold text-slate-500 uppercase">Cancelled</dt>
                <dd aria-label="Cancelled jobs" className="text-xl font-extrabold text-slate-600 mt-0.5">{metrics.cancelled}</dd>
              </div>
            </dl>
          </section>

          {activePageTab === 'queue' && <LiveQueueOrderPanel identity={identity} />}

          {/* Filter Toolbar */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full lg:flex-1 lg:min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search conversion jobs"
                  placeholder="Search by Job ID, screen/program, or error code..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-8 pl-8 pr-3 text-xs bg-[#F8FAFC] focus:bg-white border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
                />
              </div>

              <select
                aria-label="Service Model"
                value={serviceModeFilter}
                onChange={(e) => {
                  setServiceModeFilter(e.target.value as '' | OperationalServiceModel);
                  setOrganizationFilter('');
                  setProjectFilter('');
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              >
                <option value="">All Service Models</option>
                <option value="PLATFORM_BASED">Platform-Based Modernization</option>
                <option value="MANAGED_SERVICES">Managed Modernization Services</option>
              </select>

              <select
                aria-label="Organization"
                value={organizationFilter}
                onChange={(e) => {
                  setOrganizationFilter(e.target.value);
                  setProjectFilter('');
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              >
                <option value="">All Organizations</option>
                {availableOrganizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Project"
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              >
                <option value="">All Projects</option>
                {availableProjects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as JobStatus | '');
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              >
                <option value="">All Statuses</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                aria-label="Job Type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              >
                <option value="">All Types</option>
                <option value="BMS_DSPF_TO_FRONTEND">BMS / DSPF → React</option>
                <option value="COBOL_TO_JAVA">COBOL → Java</option>
              </select>

              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              />

              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto h-8 px-2.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              />

              {hasActiveFilters && (
                <Button variant="outline" size="sm" onClick={handleResetFilters}>
                  Clear Filters
                </Button>
              )}
            </div>
          </div>

          {/* Troubleshooting Tab */}
          {activePageTab === 'troubleshoot' && canTroubleshoot && (
            <div className="space-y-4">
              {troubleshootTargetJobId && detailJob && (
                <ConversionTroubleshootingWorkspace
                  job={{
                    ...detailJob,
                    createdBy: 'redacted',
                  }}
                  projectName={detailJob.projectName}
                  onBack={() => {
                    setTroubleshootTargetJobId('');
                    setActivePageTab('queue');
                  }}
                  onRetry={canRetry ? () => setRetryTargetJob(detailJob) : undefined}
                  retrying={Boolean(retryingJobId)}
                  onPatched={() => {
                    void jobsQuery.refetch();
                    void detailQuery.refetch();
                  }}
                />
              )}

              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#17263A]">
                      Failed Conversions &amp; Dead-Letter Items ({failedItems.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Sanitized failure metadata. Infrastructure incidents are owned by ALSM Operations; source/mapping issues remain the customer&apos;s responsibility on Contract 1.
                    </p>
                  </div>
                </div>
                {failedItems.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500 text-center">No failed or dead-letter jobs in the current view.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4 text-left whitespace-nowrap">Organization / Project</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap">Job / Asset</th>
                          <th className="py-3 px-4 text-center whitespace-nowrap">Category</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap">Sanitized Failure</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {failedItems.map((job) => (
                          <tr key={job.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 align-middle">
                              <div className="font-semibold text-[#17263A]">{job.organizationName}</div>
                              <div className="text-[11px] text-slate-500">{job.projectName}</div>
                            </td>
                            <td className="py-3 px-4 align-middle font-mono">
                              <div className="font-semibold text-[#17263A] whitespace-nowrap">{job.screenId || job.id}</div>
                              <div className="text-[11px] text-slate-500 whitespace-nowrap">{job.id}</div>
                            </td>
                            <td className="py-3 px-4 align-middle text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border whitespace-nowrap ${
                                  job.failureCategory === 'INFRASTRUCTURE'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {job.failureCategory === 'INFRASTRUCTURE' ? 'Infrastructure (Ops)' : 'Source / Validation'}
                              </span>
                            </td>
                            <td className="py-3 px-4 align-middle font-mono text-[11px] text-rose-700 max-w-xs truncate" title={job.errorMessage}>
                              {job.errorMessage || job.errorCode || 'Failure recorded'}
                            </td>
                            <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                              <Button size="sm" variant="primary" onClick={() => handleOpenTroubleshooting(job)}>
                                <Wrench className="w-3 h-3" />
                                <span>Investigate</span>
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Queue Monitoring Table & States */}
          {activePageTab === 'queue' && (
            <>
              {jobsQuery.isLoading ? (
                <div role="status" className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  Loading operational conversion queue...
                </div>
              ) : jobsQuery.isError ? (
                <div role="alert" className="bg-white rounded-xl border border-rose-200 p-6 text-center space-y-3">
                  <ShieldAlert className="w-7 h-7 text-rose-600 mx-auto" />
                  <h3 className="text-sm font-bold text-[#17263A]">
                    {isForbiddenError(jobsQuery.error)
                      ? 'Access denied'
                      : 'Conversion monitoring service unavailable'}
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    {conversionError(jobsQuery.error)}
                  </p>
                  {!isForbiddenError(jobsQuery.error) && (
                    <Button size="sm" variant="primary" onClick={() => void jobsQuery.refetch()}>
                      Try Again
                    </Button>
                  )}
                </div>
              ) : organizations.length === 0 && projects.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
                  <Layers className="w-7 h-7 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-[#17263A]">No organizations or projects in your monitoring scope</h3>
                  <p className="text-xs text-slate-500">
                    Your account does not currently have assigned projects or organizations to monitor.
                  </p>
                </div>
              ) : items.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
                  <CheckCircle2 className="w-7 h-7 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-[#17263A]">
                    {hasActiveFilters ? 'No conversion jobs match the selected filters' : 'No conversion jobs have been submitted'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {hasActiveFilters
                      ? 'Adjust or clear your active filters to view jobs in your authorized scope.'
                      : 'Submitted Contract 1 and Contract 2 conversion jobs will appear here automatically.'}
                  </p>
                  {hasActiveFilters && (
                    <Button size="sm" variant="outline" onClick={handleResetFilters}>
                      Clear Filters
                    </Button>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                  {isMobileView ? (
                    <div className="divide-y divide-slate-200">
                      {items.map((job) => (
                        <div key={job.id} className="p-4 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#17263A] truncate">{job.screenId || job.id}</div>
                              <div className="text-[11px] text-slate-500 truncate">{job.organizationName} · {job.projectName}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${STATUS_STYLES[job.status]}`}>
                              {job.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span>{SERVICE_MODEL_LABELS[job.serviceMode]}</span>
                            <span>{job.attemptCount}/{job.maxAttempts} attempts · {formatDuration(job.durationMs)}</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <Button size="sm" variant="outline" onClick={() => setSelectedJobId(job.id)}>
                              View job {job.id}
                            </Button>
                            {canRetry && ['FAILED', 'DEAD'].includes(job.status) && (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => setRetryTargetJob(job)}
                                disabled={retryingJobId === job.id}
                              >
                                Retry
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                            <th className="py-3 px-4 text-left whitespace-nowrap">Job ID / Asset</th>
                            <th className="hidden md:table-cell py-3 px-4 text-left whitespace-nowrap">Organization / Project</th>
                            <th className="hidden lg:table-cell py-3 px-4 text-left whitespace-nowrap">Service Model</th>
                            <th className="hidden xl:table-cell py-3 px-4 text-left whitespace-nowrap">Type</th>
                            <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                            <th className="hidden sm:table-cell py-3 px-4 text-right whitespace-nowrap">Duration / Attempts</th>
                            <th className="hidden xl:table-cell py-3 px-4 text-left whitespace-nowrap">Submitted</th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {items.map((job) => (
                            <tr key={job.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4 align-middle">
                                <div className="font-mono font-bold text-[#17263A] whitespace-nowrap">{job.screenId || job.id}</div>
                                <div className="font-mono text-[11px] text-slate-500 whitespace-nowrap">{job.id}</div>
                              </td>
                              <td className="hidden md:table-cell py-3 px-4 align-middle text-left">
                                <div className="font-semibold text-[#17263A]">{job.organizationName}</div>
                                <div className="text-[11px] text-slate-500">{job.projectName}</div>
                              </td>
                              <td className="hidden lg:table-cell py-3 px-4 align-middle text-left whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                                    job.serviceMode === 'MANAGED_SERVICES'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-blue-50 text-[#244A70] border-blue-200'
                                  }`}
                                >
                                  {SERVICE_MODEL_LABELS[job.serviceMode]}
                                </span>
                              </td>
                              <td className="hidden xl:table-cell py-3 px-4 align-middle text-left font-mono text-[11px] text-slate-700 whitespace-nowrap">
                                {job.conversionType}
                              </td>
                              <td className="py-3 px-4 align-middle text-center whitespace-nowrap">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${STATUS_STYLES[job.status]}`}>
                                  {job.status}
                                </span>
                              </td>
                              <td className="hidden sm:table-cell py-3 px-4 align-middle text-right tabular-nums whitespace-nowrap text-slate-600">
                                <div>{formatDuration(job.durationMs)}</div>
                                <div className="text-[11px] text-slate-500">
                                  Attempt {job.attemptCount}/{job.maxAttempts}
                                </div>
                              </td>
                              <td className="hidden xl:table-cell py-3 px-4 align-middle text-left tabular-nums text-slate-600 whitespace-nowrap">
                                {new Date(job.createdAt).toLocaleString()}
                              </td>
                              <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label={`View job ${job.id}`}
                                    onClick={() => setSelectedJobId(job.id)}
                                  >
                                    Details
                                  </Button>
                                  {canRetry && ['FAILED', 'DEAD'].includes(job.status) && (
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => setRetryTargetJob(job)}
                                      disabled={retryingJobId === job.id}
                                    >
                                      {retryingJobId === job.id ? 'Retrying...' : 'Retry'}
                                    </Button>
                                  )}
                                  {canTroubleshoot && ['FAILED', 'DEAD'].includes(job.status) && (
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => handleOpenTroubleshooting(job)}
                                    >
                                      Troubleshoot
                                    </Button>
                                  )}
                                  {reviewOnly && job.status === 'COMPLETED' && (
                                    <Link
                                      to={`/admin/projects/${encodeURIComponent(job.projectId)}/conversions/${encodeURIComponent(job.id)}/quality-review?organizationId=${encodeURIComponent(job.organizationId)}`}
                                      className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#244A70] text-white text-xs font-semibold hover:bg-[#1B3856]"
                                    >
                                      Review quality
                                    </Link>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Pagination */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
                    <span>
                      Showing {(page - 1) * limit + 1} – {Math.min(page * limit, total)} of {total} jobs
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        Page {page} of {totalPages}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Sanitized Operational Job Detail Panel */}
          {selectedJobId && (
            <Card className="p-4 sm:p-5 border border-slate-200 bg-white space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#17263A]">Operational Job Detail</h3>
                  <p className="text-xs text-slate-500">
                    Sanitized operational metadata and status history (customer source code and secrets are excluded).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJobId('')}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close job detail"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {detailQuery.isLoading ? (
                <p role="status" className="text-xs text-slate-500">Loading job details...</p>
              ) : detailQuery.isError ? (
                <p role="alert" className="text-xs text-rose-600">Unable to load job: {conversionError(detailQuery.error)}</p>
              ) : detailJob ? (
                <div className="space-y-4">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <dt className="font-semibold text-slate-500">Correlation / Job ID</dt>
                      <dd className="font-mono font-bold text-[#17263A] mt-0.5 break-all">{detailJob.correlationId}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Organization &amp; Project</dt>
                      <dd className="font-semibold text-[#17263A] mt-0.5">
                        {detailJob.organizationName} / {detailJob.projectName}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Service Model</dt>
                      <dd className="font-semibold text-[#17263A] mt-0.5">{SERVICE_MODEL_LABELS[detailJob.serviceMode]}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Status &amp; Attempts</dt>
                      <dd className="font-semibold text-[#17263A] mt-0.5">
                        {detailJob.status} ({detailJob.attemptCount}/{detailJob.maxAttempts})
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Processing Duration</dt>
                      <dd className="text-[#17263A] mt-0.5">{formatDuration(detailJob.durationMs)}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Started</dt>
                      <dd className="text-[#17263A] mt-0.5">
                        {detailJob.startedAt ? new Date(detailJob.startedAt).toLocaleString() : 'Not started'}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Completed</dt>
                      <dd className="text-[#17263A] mt-0.5">
                        {detailJob.completedAt ? new Date(detailJob.completedAt).toLocaleString() : 'Not completed'}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Engine Version</dt>
                      <dd className="font-mono text-[#17263A] mt-0.5">{detailJob.toolVersion || 'Not reported'}</dd>
                    </div>
                  </dl>

                  {(detailJob.errorCode || detailJob.errorMessage) && (
                    <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1.5">
                      <div className="font-bold flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Error Code: {detailJob.errorCode || 'RECORDED_ERROR'}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-white border border-rose-200">
                          {detailJob.failureCategory === 'INFRASTRUCTURE'
                            ? 'Infrastructure Failure · ALSM Operations'
                            : 'Source / Validation · Customer or Staff'}
                        </span>
                      </div>
                      <p className="font-mono text-xs break-words">{detailJob.errorMessage}</p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#244A70]" />
                      <span>Status History</span>
                    </h4>
                    <ul className="space-y-1.5 text-xs border-l-2 border-slate-200 pl-3">
                      {detailJob.statusHistory.map((entry, idx) => (
                        <li key={idx} className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[#17263A]">
                            <strong>{entry.status}</strong> — {entry.note}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {entry.timestamp ? new Date(entry.timestamp).toLocaleString() : '—'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}
            </Card>
          )}
        </div>
      )}

      {/* Safe Retry Confirmation Modal */}
      <Modal
        isOpen={Boolean(retryTargetJob)}
        onClose={() => {
          setRetryTargetJob(null);
          setRetryReason('');
        }}
        title="Retry Conversion Job"
      >
        {retryTargetJob && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5 text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Safe Retry Confirmation</span>
              </div>
              <p>
                Job <strong className="font-mono">{retryTargetJob.id}</strong> ({retryTargetJob.organizationName} ·{' '}
                {SERVICE_MODEL_LABELS[retryTargetJob.serviceMode]}) is currently{' '}
                <strong>{retryTargetJob.status}</strong> ({retryTargetJob.attemptCount}/{retryTargetJob.maxAttempts}{' '}
                attempts).
              </p>
              <p>
                Retrying re-queues the existing job record and writes an immutable audit log entry.
              </p>
            </div>

            <div>
              <label htmlFor="retry-reason-input" className="block text-xs font-semibold text-[#17263A] mb-1">
                Operational Retry Reason (optional)
              </label>
              <input
                id="retry-reason-input"
                type="text"
                value={retryReason}
                onChange={(e) => setRetryReason(e.target.value)}
                placeholder="e.g. Redis queue recovered after transient outage"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-[#244A70]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setRetryTargetJob(null);
                  setRetryReason('');
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleConfirmRetryJob}
                className="bg-amber-600 hover:bg-amber-700 text-white"
              >
                Confirm &amp; Re-Queue Job
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
