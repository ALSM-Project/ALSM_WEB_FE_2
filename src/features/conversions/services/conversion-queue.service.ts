import { apiClient } from '@/services/api/apiClient';
import type { SupportPatchRule } from '../utils/supportPatchRules';

export type JobStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'DEAD' | 'CANCELLED';
export type OperationalServiceModel = 'PLATFORM_BASED' | 'MANAGED_SERVICES';
export type FailureCategory = 'INFRASTRUCTURE' | 'SOURCE_OR_VALIDATION' | 'UNKNOWN';
export type MonitoringScopeKind = 'PLATFORM' | 'ASSIGNED' | 'ORGANIZATION';

export interface QueueProject { id: string; name: string; organizationId: string }
export interface QueueJob {
  id: string;
  organizationId: string;
  projectId: string;
  screenId?: string;
  status: JobStatus;
  conversionType: string;
  priority: string;
  attemptCount: number;
  maxAttempts: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  errorCode?: string;
  errorMessage?: string;
  toolVersion?: string;
}

export interface OperationalJobSummary {
  id: string;
  correlationId: string;
  organizationId: string;
  organizationName: string;
  projectId: string;
  projectName: string;
  serviceMode: OperationalServiceModel;
  screenId?: string;
  conversionType: string;
  status: JobStatus;
  priority: string;
  attemptCount: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  durationMs: number | null;
  errorCode?: string;
  errorMessage?: string;
  failureCategory: FailureCategory;
  responsibility: 'ALSM_OPERATIONS' | 'CUSTOMER_OR_STAFF';
  toolVersion?: string;
}

export interface OperationalStatusCounts {
  total: number;
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  dead: number;
  cancelled: number;
}

export interface OperationalMonitoringListResponse {
  items: OperationalJobSummary[];
  total: number;
  page: number;
  limit: number;
  metrics: OperationalStatusCounts;
  scope: MonitoringScopeKind;
  organizations: { id: string; name: string; serviceMode: OperationalServiceModel }[];
  projects: { id: string; name: string; organizationId: string; serviceMode: OperationalServiceModel }[];
}

export interface OperationalJobDetail extends OperationalJobSummary {
  statusHistory: { status: string; timestamp?: string; note: string }[];
}

export interface OperationalWorkerHealth {
  workerEnabled: boolean;
  queueConnected: boolean;
  workerAvailable: boolean;
  workerCount: number;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  checkedAt: string;
  lastCompletedAt: string | null;
}

export interface LiveQueueOrderItem {
  position: number | null;
  state: 'RUNNING' | 'WAITING';
  deliveryId: string;
  visible: boolean;
  organizationId: string | null;
  organizationName: string;
  projectName: string | null;
  programCount: number;
  programs: string[];
  tier: string;
  fairnessRank: number;
  queuePriority: number;
  enqueuedAt: string | null;
  startedAt: string | null;
}

export interface LiveQueueOrder {
  fairQueueing: boolean;
  running: number;
  waiting: number;
  organizationsWaiting: number;
  items: LiveQueueOrderItem[];
  checkedAt: string;
}

export interface OperationalDataMigrationJob {
  id: string;
  projectId: string;
  projectName: string;
  organizationId: string;
  organizationName: string;
  datasetCount: number;
  status: string;
  progressPct: number;
  sourceRecordCount: number;
  preparedRecordCount: number;
  rejectedRecordCount: number;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface OperationalJobsQuery {
  organizationId?: string;
  projectId?: string;
  serviceMode?: OperationalServiceModel;
  status?: JobStatus;
  conversionType?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}
export interface ConversionResult {
  conversionJobId: string;
  toolVersion?: string;
  files: { relativePath: string; content: string }[];
}

export interface SupportPatchHistoryEntry {
  id: string;
  rules: SupportPatchRule[];
  note: string;
  changedRuleCount: number;
  appliedBy: string;
  appliedAt: string;
}

/** The mapping rules saved for a job and every patch applied to it (newest first). */
export interface SupportPatchView {
  job: QueueJob;
  rules: SupportPatchRule[];
  history: SupportPatchHistoryEntry[];
}

export interface ApplySupportPatchResult {
  job: QueueJob;
  patch: SupportPatchHistoryEntry;
  warnings: string[];
}

const organizationConfig = (organizationId?: string) => organizationId
  ? { headers: { 'x-organization-id': organizationId } } : {};

export const conversionQueueService = {
  listProjects: (signal?: AbortSignal) => apiClient.get<QueueProject[]>('/conversion-queue/projects', { signal }),
  listOperationalJobs: (query: OperationalJobsQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (query.organizationId) params.set('organizationId', query.organizationId);
    if (query.projectId) params.set('projectId', query.projectId);
    if (query.serviceMode) params.set('serviceMode', query.serviceMode);
    if (query.status) params.set('status', query.status);
    if (query.conversionType) params.set('conversionType', query.conversionType);
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.search) params.set('search', query.search);
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    const qs = params.toString();
    return apiClient.get<OperationalMonitoringListResponse>(
      `/conversion-queue/jobs${qs ? `?${qs}` : ''}`,
      { signal },
    );
  },
  getOperationalJobDetail: (jobId: string, signal?: AbortSignal) =>
    apiClient.get<OperationalJobDetail>(`/conversion-queue/jobs/${encodeURIComponent(jobId)}`, { signal }),
  getLiveQueueOrder: (signal?: AbortSignal) =>
    apiClient.get<LiveQueueOrder>('/conversion-queue/live-order', { signal }),
  getWorkerHealth: (signal?: AbortSignal) =>
    apiClient.get<OperationalWorkerHealth>('/conversion-queue/worker-health', { signal }),
  listOperationalDataMigrationJobs: (signal?: AbortSignal) =>
    apiClient.get<OperationalDataMigrationJob[]>('/operations/data-migration/jobs', { signal }),
  getDataMigrationWorkerHealth: (signal?: AbortSignal) =>
    apiClient.get<OperationalWorkerHealth>('/operations/data-migration/worker-health', { signal }),
  listJobs: (projectId: string, signal?: AbortSignal, organizationId?: string) => apiClient.get<QueueJob[]>(`/projects/${encodeURIComponent(projectId)}/conversions`, { signal, ...organizationConfig(organizationId) }),
  getJob: (jobId: string, signal?: AbortSignal, organizationId?: string) => apiClient.get<QueueJob>(`/conversions/${encodeURIComponent(jobId)}`, { signal, ...organizationConfig(organizationId) }),
  getResult: (jobId: string, organizationId?: string) => apiClient.get<ConversionResult>(`/conversions/${encodeURIComponent(jobId)}/result`, organizationConfig(organizationId)),
  retryJob: (jobId: string, organizationId?: string, reason?: string) =>
    apiClient.post<QueueJob>(
      `/conversions/${encodeURIComponent(jobId)}/retry`,
      reason ? { reason } : undefined,
      organizationConfig(organizationId),
    ),
  getSupportPatch: (jobId: string, organizationId?: string, signal?: AbortSignal) =>
    apiClient.get<SupportPatchView>(`/conversions/${encodeURIComponent(jobId)}/support-patch`, { signal, ...organizationConfig(organizationId) }),
  /** Saves the rules and note, resets the job to QUEUED (attempts 0, HIGH priority) and enqueues it. */
  applySupportPatch: (jobId: string, patch: { rules: SupportPatchRule[]; note: string }, organizationId?: string) =>
    apiClient.post<ApplySupportPatchResult>(`/conversions/${encodeURIComponent(jobId)}/support-patch`, patch, organizationConfig(organizationId)),
};

export function queueError(error: unknown): string {
  const candidate = error as { response?: { status?: number; data?: { message?: string | string[] } } };
  const status = candidate?.response?.status;
  if (!status || status >= 500) return 'Conversion service is unavailable. Please try again.';
  if (status === 401) return 'Your session is no longer authorized. Please sign in again.';
  const message = candidate?.response?.data?.message;
  return (Array.isArray(message) ? message.join('; ') : message) || 'Unable to load conversion data.';
}

// Keep the existing diagnostic contract for other conversion screens.
export function conversionError(error: unknown): string {
  const candidate = error as { response?: { data?: { message?: string | string[] } }; message?: string };
  const message = candidate?.response?.data?.message;
  return (Array.isArray(message) ? message.join('; ') : message) || candidate?.message || 'Unable to load conversion data.';
}
