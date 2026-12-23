import type { AxiosProgressEvent } from 'axios';
import { apiClient } from '@/services/api/apiClient';
import { PartnerUploadError, toPartnerUploadError } from './partnerUploadError';
import { PartnerConversionError, toPartnerConversionError } from './partnerConversionError';
import { PartnerExportError, toPartnerExportError } from './partnerExportError';
import { classifyFile } from '../utils/uploadValidation';
import { PartnerApiError } from './partnerApiError';
import {
  Partner,
  PartnerProject,
  PartnerConversionItem,
  ValidationFinding,
  FieldMappingRule,
  ExportBundleInfo,
  ConversionType,
  ItemConversionStatus,
  PartnerExportOptions,
  PartnerExportPreview,
} from '../types/partner.types';
import { saveBlob } from '../utils/saveBlob';

// Browser-only data: which partner a server project belongs to (the server has no such
// field yet) and the review notes staff type in. Everything else comes from the server.
const STORAGE_LINKS_KEY = 'alsm_partner_project_links_v1';
const STORAGE_FINDINGS_KEY = 'alsm_partner_findings_v1';
const STORAGE_MAPPINGS_KEY = 'alsm_field_mappings';

const CACHE_TTL_MS = import.meta.env.MODE === 'test' ? 0 : 30_000;
const inflightRequests = new Map<string, Promise<unknown>>();
const responseCache = new Map<string, { expiresAt: number; data: unknown }>();

function cachedRequest<T>(key: string, fetcher: () => Promise<T>, ttlMs = CACHE_TTL_MS): Promise<T> {
  if (ttlMs > 0) {
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.data as T);
    }
  }
  const existing = inflightRequests.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fetcher()
    .then((data) => {
      if (ttlMs > 0) {
        responseCache.set(key, { expiresAt: Date.now() + ttlMs, data });
      }
      return data;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });
  inflightRequests.set(key, promise);
  return promise;
}

function invalidatePartnersCache(): void {
  responseCache.clear();
}

export { PartnerApiError, PartnerUploadError, PartnerConversionError, PartnerExportError };



/** Real backend projects have Mongo ObjectId ids (24 hex) or UUIDs (36 chars with dashes); the demo/seed ones created in the browser do not. */
const BACKEND_PROJECT_ID = /^([a-f0-9]{24}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i;

export function isServerProject(projectId: string): boolean {
  if (!projectId) return false;
  if (projectId.startsWith('demo-') || projectId.startsWith('local-') || projectId.startsWith('proj-')) return false;
  return BACKEND_PROJECT_ID.test(projectId) || projectId.length >= 20;
}

const LOCAL_PROJECT_EXPORT_MESSAGE =
  'This demo project exists only in this browser, so it has no converted code to export. Exports run for projects stored on the server.';

const LOCAL_PROJECT_CONVERSION_MESSAGE =
  'This demo project exists only in this browser, so its files cannot be converted. Conversions run for projects stored on the server.';

interface ScreenDto {
  id: string;
  projectId: string;
  name: string;
  sourceType: string;
  updatedAt: string;
}

type ConversionJobStatusDto = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'DEAD' | 'CANCELLED';

interface ConversionJobDto {
  id: string;
  screenId?: string;
  status: ConversionJobStatusDto;
  attemptCount: number;
  maxAttempts: number;
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
}

interface BulkStartResponse {
  jobs: ConversionJobDto[];
  skipped: { screenId: string; code: string; message: string }[];
}

/** A queued job is already in flight from the user's point of view. */
const ITEM_STATUS_BY_JOB_STATUS: Record<ConversionJobStatusDto, ItemConversionStatus> = {
  QUEUED: 'PROCESSING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  DEAD: 'DEAD_LETTER',
  CANCELLED: 'FAILED',
};

/** Job error codes mapped to user-safe text; a job's raw errorMessage can hold tool output. */
const SAFE_JOB_ERRORS: Record<string, string> = {
  COPYBOOK_DEPENDENCY_BLOCKED:
    'Missing copybooks: upload the copybooks this program uses, then retry.',
  CONVERSION_QUEUE_UNAVAILABLE: 'The conversion queue was unavailable. Please retry.',
  CONVERSION_ENGINE_UNAVAILABLE:
    'The converter could not convert this file. Check the source file, then retry.',
};

function toServerItem(
  projectId: string,
  screen: ScreenDto,
  conversionType: ConversionType,
  latest?: ConversionJobDto,
): PartnerConversionItem {
  const status: ItemConversionStatus = latest ? ITEM_STATUS_BY_JOB_STATUS[latest.status] : 'PENDING';
  const failed = status === 'FAILED' || status === 'DEAD_LETTER';
  return {
    id: screen.id,
    projectId,
    name: screen.name.replace(/\.[^/.]+$/, '').toUpperCase(),
    type: classifyFile(screen.name, conversionType),
    sourceFile: screen.name,
    status,
    validationStatus: 'PENDING',
    progress: status === 'COMPLETED' ? 100 : 0,
    attemptCount: latest?.attemptCount ?? 0,
    maxAttempts: latest?.maxAttempts ?? 3,
    safeErrorMessage: failed
      ? SAFE_JOB_ERRORS[latest?.errorCode ?? ''] ?? 'The conversion failed. Please retry.'
      : undefined,
    updatedAt: latest?.updatedAt ?? screen.updatedAt,
  };
}

/** A released bundle as returned by /projects/:id/partner-export (UC-48). */
interface ExportBundleDto {
  id: string;
  projectId: string;
  partnerId?: string;
  partnerEmail: string;
  packageName: string;
  format: 'ZIP';
  fileSizeBytes: number;
  screensIncluded: number;
  programsIncluded: number;
  excludedItems: Array<{ name: string; reason: string }>;
  customNotes?: string;
  exportedAt: string;
  notificationStatus: 'PENDING' | 'SENT' | 'FAILED';
  notificationError?: string;
  downloadUrl: string;
}

interface ExportPreviewDto {
  packageName: string;
  summary: {
    targetFramework: 'React 19' | 'Spring Boot 3.3';
    screensIncluded: number;
    programsIncluded: number;
    excludedItems: Array<{ name: string; reason: string }>;
  };
  metrics: { totalFiles: number; estimatedSizeKb: number };
}

function toExportBundleInfo(dto: ExportBundleDto, project: PartnerProject | null): ExportBundleInfo {
  return {
    id: dto.id,
    projectId: dto.projectId,
    projectName: project?.name ?? '',
    partnerId: project?.partnerId ?? dto.partnerId ?? '',
    partnerName: project?.partnerName ?? '',
    partnerContactEmail: dto.partnerEmail,
    conversionType:
      project?.conversionType ?? (dto.programsIncluded > 0 ? 'COBOL_TO_JAVA' : 'BMS_DSPF_TO_FRONTEND'),
    packageName: dto.packageName,
    format: 'ZIP',
    screensIncluded: dto.screensIncluded,
    programsIncluded: dto.programsIncluded,
    totalItems: dto.screensIncluded + dto.programsIncluded,
    excludedItems: dto.excludedItems,
    exportedAt: dto.exportedAt,
    downloadUrl: dto.downloadUrl,
    notificationStatus: dto.notificationStatus,
    notificationError: dto.notificationError,
    customNotes: dto.customNotes,
    fileSizeBytes: dto.fileSizeBytes,
  };
}

function requireServerProjectForExport(projectId: string): void {
  if (!isServerProject(projectId)) throw new PartnerExportError(LOCAL_PROJECT_EXPORT_MESSAGE);
}

export interface SourceUploadResult {
  registered: string[];
  /** ZIP entries the server skipped because they are not source files for the project. */
  ignoredEntries: string[];
}

interface ConversionSourceUploadResponse {
  inputReference: string;
  files: { name: string; sizeBytes: number }[];
  screens: { id: string; name: string; sourceType: string }[];
  ignoredEntries?: string[];
}

/** Shape returned by the backend's POST/GET /partners. */
interface PartnerRecordDto {
  id: string;
  name: string;
  contactEmail: string;
  contactName: string;
  primaryDomain: string;
  engagementType?: string;
  assignedStaffName?: string;
  status: 'ACTIVE' | 'INACTIVE';
  completedExportCount?: number;
  latestActivity?: string;
  createdAt: string;
  updatedAt: string;
}

function toPartner(
  dto: PartnerRecordDto,
  counts: { projectCount: number; activeConversionCount: number },
): Partner {
  return {
    id: dto.id,
    name: dto.name,
    companyName: dto.name,
    contactName: dto.contactName,
    contactEmail: dto.contactEmail,
    domain: dto.primaryDomain,
    engagementType: dto.engagementType,
    assignedStaffName: dto.assignedStaffName,
    status: dto.status === 'INACTIVE' ? 'SUSPENDED' : 'ACTIVE',
    projectCount: counts.projectCount,
    activeConversionCount: counts.activeConversionCount,
    completedExportCount: dto.completedExportCount ?? 0,
    latestActivity: dto.latestActivity,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

/** Turns an axios error into a user-safe PartnerApiError (no stack traces or internals). */
function toPartnerApiError(err: unknown, action: 'create' | 'load' = 'create'): PartnerApiError {
  const response = (err as { response?: { status?: number; data?: { code?: string; message?: unknown } } })
    ?.response;
  if (!response) {
    return new PartnerApiError(
      action === 'load'
        ? 'Cannot reach the server. Please try again.'
        : 'Cannot reach the server. The partner was not created - please try again.',
    );
  }
  const { status } = response;
  const code = response.data?.code;
  const raw = response.data?.message;
  const serverMessage = Array.isArray(raw) ? raw.join('; ') : typeof raw === 'string' ? raw : undefined;
  if (action === 'load') {
    return new PartnerApiError(
      status === 403
        ? 'You do not have permission to view partners'
        : 'The partner list could not be loaded. Please try again later.',
      status,
      code,
    );
  }
  if (status === 409) {
    return new PartnerApiError(serverMessage || 'A partner with this contact email already exists', status, code);
  }
  if (status === 400) {
    return new PartnerApiError(serverMessage || 'Some partner details are invalid', status, code);
  }
  if (status === 403) {
    return new PartnerApiError('You do not have permission to create partners', status, code);
  }
  return new PartnerApiError('The partner could not be created. Please try again later.', status, code);
}

function toPartnerProjectError(
  err: unknown,
  action: 'create' | 'load' | 'assign' = 'create',
): PartnerApiError {
  const response = (err as { response?: { status?: number; data?: { code?: string; message?: unknown } } })
    ?.response;
  if (!response) {
    return new PartnerApiError(
      action === 'create'
        ? 'Cannot reach the server. The project was not created - please try again.'
        : 'Cannot reach the server. Please try again.',
    );
  }
  const { status } = response;
  const raw = response.data?.message;
  const serverMessage = Array.isArray(raw) ? raw.join('; ') : typeof raw === 'string' ? raw : undefined;
  if (status === 400) {
    return new PartnerApiError(serverMessage || 'Some project details are invalid', status, response.data?.code);
  }
  const code = response.data?.code;
  if (status === 403) {
    const what = action === 'create' ? 'create projects' : action === 'assign' ? 'assign this project' : 'view projects';
    return new PartnerApiError(`You do not have permission to ${what}`, status, code);
  }
  const failed =
    action === 'create'
      ? 'The project could not be created'
      : action === 'assign'
        ? 'The project could not be assigned'
        : 'The projects could not be loaded';
  return new PartnerApiError(`${failed}. Please try again later.`, status, code);
}

// Helper to access LocalStorage safely
function loadStore<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}

function saveStore<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[partners.api] Failed to save key ${key} to storage`, err);
  }
}

interface ProjectLink {
  partnerId: string;
  partnerName: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  assignedTeamLeadName?: string;
}

function loadLinks(): Record<string, ProjectLink> {
  return loadStore<Record<string, ProjectLink>>(STORAGE_LINKS_KEY, {});
}

function saveLink(projectId: string, patch: Partial<ProjectLink>): void {
  const links = loadLinks();
  const current: ProjectLink = links[projectId] ?? { partnerId: '', partnerName: '' };
  links[projectId] = { ...current, ...patch };
  saveStore(STORAGE_LINKS_KEY, links);
}

/** A project as the backend stores it (GET /projects, GET /projects/:id). */
interface ProjectDto {
  id: string;
  name: string;
  description?: string;
  organizationId: string;
  conversionType: ConversionType;
  status: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  assignedTeamLeadId?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  staffAssignmentNote?: string;
  isExported?: boolean;
  exportedAt?: string;
  exportedBundleName?: string;
  createdAt: string;
  updatedAt: string;
}

const TARGET_FRAMEWORK: Record<ConversionType, string> = {
  BMS_DSPF_TO_FRONTEND: 'React 19 + Tailwind CSS',
  BMS_DSPF_TO_REACT: 'React 19 + Tailwind CSS',
  COBOL_TO_JAVA: 'Spring Boot 3.3 / Java',
};

function resolveConversionType(dto: any): ConversionType {
  if (dto?.conversionType === 'COBOL_TO_JAVA' || dto?.conversionType === 'BMS_DSPF_TO_FRONTEND') {
    return dto.conversionType;
  }
  const text = `${dto?.name || ''} ${dto?.description || ''} ${dto?.targetFramework || ''}`.toLowerCase();
  if (text.includes('cobol') && text.includes('java')) return 'COBOL_TO_JAVA';
  if (text.includes('cobol') && !text.includes('bms') && !text.includes('dspf')) return 'COBOL_TO_JAVA';
  return 'BMS_DSPF_TO_FRONTEND';
}

/** Project fields that need no extra request; item counts are filled in separately. */
function toProject(dto: any): PartnerProject {
  const link = loadLinks()[dto.id];
  const convType = resolveConversionType(dto);
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description,
    partnerId: link?.partnerId || dto.organizationId || '',
    partnerName: link?.partnerName || dto.organizationName || 'Not linked to a partner',
    partnerContactEmail: dto.partnerContactEmail,
    organizationId: dto.organizationId,
    conversionType: convType,
    targetFramework: dto.targetFramework || TARGET_FRAMEWORK[convType] || 'React 19 + TypeScript',
    status: (dto.status || (dto.status === 'COMPLETED' ? 'COMPLETED' : 'NOT_STARTED')) as any,
    screensTotal: 0,
    screensCompleted: 0,
    programsTotal: 0,
    programsCompleted: 0,
    lastUpdated: dto.updatedAt,
    createdAt: dto.createdAt,
    assignedTeamLeadId: dto.assignedTeamLeadId,
    assignedTeamLeadName: dto.assignedTeamLeadName || link?.assignedTeamLeadName,
    assignedTeamLeadStatus: dto.assignedTeamLeadStatus,
    // The allocation is stored on the server (UC-86), so every Team Lead and the engineer see the same one.
    assignedStaffId: dto.assignedStaffId,
    assignedStaffName: dto.assignedStaffName,
    staffAssignmentNote: dto.staffAssignmentNote,
    isExported: dto.isExported ?? false,
    exportedAt: dto.exportedAt,
    exportedBundleName: dto.exportedBundleName,
    contractNumber: dto.contractNumber,
    contractId: dto.contractId,
    serviceType: dto.serviceType,
    currentStage: dto.currentStage,
    stageIndex: dto.stageIndex,
    progressPct: dto.progressPct,
    submittedAt: dto.submittedAt,
    submittedBy: dto.submittedBy,
    businessRequirements: dto.businessRequirements,
    adminReviewNotes: dto.adminReviewNotes,
    reviewedBy: dto.reviewedBy,
    reviewedAt: dto.reviewedAt,
    teamLeadAssignedBy: dto.teamLeadAssignedBy,
    teamLeadAssignedByName: dto.teamLeadAssignedByName,
    teamLeadAssignedAt: dto.teamLeadAssignedAt,
    teamLeadAssignmentNote: dto.teamLeadAssignmentNote,
    teamLeadAssignmentStatus: dto.teamLeadAssignmentStatus,
    files: dto.files,
    acceptance: dto.acceptance,
  };
}

/** Totals and status derived from the project's real screens/programs and conversion jobs. */
export function withItemCounts(project: PartnerProject, items: PartnerConversionItem[]): PartnerProject {
  const screens = items.filter((i) => i.type === 'SCREEN');
  const programs = items.filter((i) => i.type === 'PROGRAM');
  const done = (list: PartnerConversionItem[]) => list.filter((i) => i.status === 'COMPLETED').length;
  const relevant = project.conversionType === 'COBOL_TO_JAVA' ? programs : screens;
  let status = project.status;
  if (status !== 'COMPLETED') {
    if (relevant.length > 0 && done(relevant) === relevant.length) status = 'READY_FOR_EXPORT';
    else if (items.some((i) => i.status !== 'PENDING')) status = 'IN_PROGRESS';
  }
  return {
    ...project,
    status,
    screensTotal: screens.length,
    screensCompleted: done(screens),
    programsTotal: programs.length,
    programsCompleted: done(programs),
  };
}

export const partnersApi = {
  invalidateCache(): void {
    invalidatePartnersCache();
  },

  // 1. Get Partners List - Partner organizations with Contract Type 2: MANAGED MODERNIZATION SERVICES
  async getPartners(): Promise<Partner[]> {
    let records: PartnerRecordDto[] = [];
    let partnersError: unknown = null;
    type OrgSummary = {
      id: string;
      name: string;
      domain?: string;
      primaryDomain?: string;
      contactEmail?: string;
      serviceMode?: string;
      engagementType?: string;
      status?: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
      activeContractNumber?: string;
      type?: string;
      tier?: string;
      createdAt?: string;
      updatedAt?: string;
    };

    const [recordsRes, projects, orgs, contractsList] = await Promise.all([
      cachedRequest('partners:list', () => apiClient.get<PartnerRecordDto[]>('/partners')).catch((err) => {
        partnersError = err;
        return [] as PartnerRecordDto[];
      }),
      this.listProjectsWithoutCounts().catch(() => [] as PartnerProject[]),
      cachedRequest('admin:organizations', () => apiClient.get<OrgSummary[]>('/admin/organizations')).catch(
        () => [] as OrgSummary[],
      ),
      cachedRequest('contracts:all', async () => {
        const items: any[] = [];
        let page = 1;
        let totalPages = 1;
        do {
          const contractsRes = await apiClient.get<any>(`/enterprise-contracts?limit=100&page=${page}`);
          items.push(...(Array.isArray(contractsRes) ? contractsRes : (contractsRes?.items || [])));
          totalPages = contractsRes?.pagination?.totalPages ?? 1;
          page += 1;
        } while (page <= totalPages);
        return items;
      }).catch((error) => {
        throw toPartnerApiError(error, 'load');
      }),
    ]);

    records = recordsRes;

    // Throw if /partners failed and /admin/organizations could not provide any fallback records.
    if (records.length === 0 && orgs.length === 0 && partnersError) {
      throw toPartnerApiError(partnersError, 'load');
    }

    // Identify Contract Type 2: Managed Modernization Services (WE_CONVERT_FOR_YOU / MANAGED_CONVERSION_SOW / MANAGED)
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

    // Managed projects: only projects matching Contract Type 2
    const managedProjects = projects.filter((p: any) => {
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

      if (
        p.serviceType === 'MANAGED' ||
        pMode === 'WE_CONVERT_FOR_YOU' ||
        pMode === 'ALSM_MANAGED' ||
        pMode === 'MANAGED'
      ) {
        return true;
      }

      if (p.contractNumber && managedContractNumbers.has(p.contractNumber)) {
        return true;
      }

      if (p.organizationId && managedContractOrgIds.has(String(p.organizationId))) {
        return true;
      }

      return false;
    });

    const partnerList: Partner[] = [];

    // Map any valid partner records from /partners (if mocked in test fixtures or created via UC-44)
    if (Array.isArray(records)) {
      records.forEach((r) => {
        const eng = (r.engagementType || '').toUpperCase();
        if (eng.includes('SELF') || r.name === 'Personal Workspace' || r.name?.toLowerCase().includes('personal')) {
          return;
        }
        const own = (managedProjects.length > 0 ? managedProjects : projects).filter(
          (p) =>
            p.partnerId === r.id ||
            p.organizationId === r.id ||
            (p.partnerName && r.name && p.partnerName.toLowerCase().trim() === r.name.toLowerCase().trim())
        );
        partnerList.push(
          toPartner(r, {
            projectCount: own.length,
            activeConversionCount: own.filter((p) => !p.isExported && p.status !== 'COMPLETED').length,
          })
        );
      });
    }

    // Now strictly populate organizations with Contract Type 2: MANAGED MODERNIZATION SERVICES
    if (Array.isArray(orgs)) {
      orgs.forEach((org) => {
        if (!org.id) return;
        const name = org.name || '';
        if (name === 'Personal Workspace' || name.toLowerCase().includes('personal')) return;
        if (org.type === 'SELF_SERVICE') return;

        const mode = (org.serviceMode || '').toUpperCase();
        const eng = (org.engagementType || '').toUpperCase();

        const isManagedMode =
          mode === 'WE_CONVERT_FOR_YOU' ||
          mode === 'ALSM_MANAGED' ||
          mode === 'MANAGED' ||
          eng.includes('MANAGED') ||
          eng.includes('MODERNIZATION');

        const hasManagedContract =
          managedContractOrgIds.has(String(org.id)) ||
          (org.activeContractNumber && managedContractNumbers.has(org.activeContractNumber));

        // Skip if org is explicitly customer self-service and lacks a managed contract
        if (org.serviceMode === 'CUSTOMER_SELF_SERVICE' && !hasManagedContract) {
          return;
        }

        // STRICT REQUIREMENT: Only show organizations that have Contract Type 2 (MANAGED MODERNIZATION SERVICES)
        if (!isManagedMode && !hasManagedContract) {
          return;
        }

        const alreadyInList = partnerList.some(
          (pl) =>
            pl.id === org.id ||
            (org.contactEmail && pl.contactEmail && pl.contactEmail.toLowerCase().trim() === org.contactEmail.toLowerCase().trim()) ||
            pl.name.toLowerCase().trim() === org.name.toLowerCase().trim()
        );

        if (!alreadyInList) {
          const orgProjects = (managedProjects.length > 0 ? managedProjects : projects).filter(
            (p) =>
              p.organizationId === org.id ||
              p.partnerId === org.id ||
              (p.partnerName && p.partnerName.toLowerCase().trim() === org.name.toLowerCase().trim())
          );

          partnerList.push({
            id: org.id,
            name: org.name,
            companyName: org.name,
            domain: org.primaryDomain || org.domain || `${org.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
            contactEmail: org.contactEmail || `contact@${org.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
            contactName: org.name,
            status: org.status === 'SUSPENDED' ? 'SUSPENDED' : org.status === 'TRIAL' ? 'TRIAL' : 'ACTIVE',
            completedExportCount: orgProjects.filter((p) => p.isExported || p.status === 'COMPLETED').length,
            projectCount: orgProjects.length,
            activeConversionCount: orgProjects.filter((p) => !p.isExported && p.status !== 'COMPLETED').length,
            engagementType: 'Managed Modernization Services',
            createdAt: org.createdAt || new Date().toISOString(),
            updatedAt: org.updatedAt || new Date().toISOString(),
          });
        }
      });
    }

    // For non-admin roles (e.g. TEAM_LEAD) that cannot query /admin/organizations,
    // derive partner entries from authorized managed projects returned by /projects.
    if (managedProjects.length > 0) {
      const grouped = new Map<string, PartnerProject[]>();
      managedProjects.forEach((p) => {
        const key = p.organizationId || p.partnerId;
        if (!key) return;
        const alreadyInList = partnerList.some((pl) => pl.id === key);
        if (alreadyInList) return;
        const bucket = grouped.get(key) ?? [];
        bucket.push(p);
        grouped.set(key, bucket);
      });

      grouped.forEach((orgProjects, orgId) => {
        const sample = orgProjects[0];
        const rawName =
          sample.partnerName && sample.partnerName !== 'Not linked to a partner'
            ? sample.partnerName
            : `Partner ${orgId.slice(-6)}`;
        const slug = rawName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'partner';
        partnerList.push({
          id: orgId,
          name: rawName,
          companyName: rawName,
          domain: `${slug}.com`,
          contactEmail: `contact@${slug}.com`,
          contactName: rawName,
          status: 'ACTIVE',
          completedExportCount: orgProjects.filter((p) => p.isExported || p.status === 'COMPLETED').length,
          projectCount: orgProjects.length,
          activeConversionCount: orgProjects.filter((p) => !p.isExported && p.status !== 'COMPLETED').length,
          engagementType: 'Managed Modernization Services',
          createdAt: sample.createdAt || new Date().toISOString(),
          updatedAt: sample.createdAt || new Date().toISOString(),
        });
      });
    }

    return partnerList;
  },

  // 2. Get Single Partner
  async getPartnerById(partnerId: string): Promise<Partner | null> {
    const list = await this.getPartners();
    return list.find((p) => p.id === partnerId) || null;
  },

  // 3. Create Partner (UC-44) - persisted by the backend; throws PartnerApiError on failure.
  // Nothing is stored locally when the request fails, so a rejected or unreachable create
  // never shows up as a partner that does not really exist.
  async createPartner(data: {
    name: string;
    domain: string;
    contactName: string;
    contactEmail: string;
    engagementType?: string;
    assignedStaffName?: string;
  }): Promise<Partner> {
    let record: PartnerRecordDto;
    try {
      record = await apiClient.post<PartnerRecordDto>('/partners', {
        name: data.name.trim(),
        contactEmail: data.contactEmail.trim(),
        contactName: data.contactName.trim(),
        primaryDomain: data.domain.trim(),
        engagementType: data.engagementType || undefined,
        assignedStaffName: data.assignedStaffName || undefined,
      });
    } catch (err) {
      throw toPartnerApiError(err);
    }
    invalidatePartnersCache();
    return toPartner(record, { projectCount: 0, activeConversionCount: 0 });
  },

  // 4. Get Partner Projects - every project stored on the server, with real item counts.
  async getProjects(partnerId?: string): Promise<PartnerProject[]> {
    return cachedRequest(`projects:withCounts:${partnerId || 'all'}`, async () => {
      const projects = await this.listProjectsWithoutCounts();
      const scoped = partnerId
        ? projects.filter((p) => p.partnerId === partnerId || p.organizationId === partnerId)
        : projects;
      if (!partnerId && scoped.length > 10) return scoped;
      return Promise.all(
        scoped.map(async (p) => {
          try {
            return withItemCounts(p, await this.getServerProjectItems(p.id, p.conversionType));
          } catch {
            return p;
          }
        }),
      );
    });
  },

  async listProjectsWithoutCounts(): Promise<PartnerProject[]> {
    let dtos: ProjectDto[];
    let orgs: Array<{ id: string; name: string }> = [];
    try {
      const [fetchedProjects, fetchedOrgs] = await Promise.all([
        cachedRequest('projects:list', () => apiClient.get<ProjectDto[]>('/projects')),
        cachedRequest('admin:organizations', () =>
          apiClient.get<Array<{ id: string; name: string }>>('/admin/organizations'),
        ).catch(() => [] as Array<{ id: string; name: string }>),
      ]);
      dtos = fetchedProjects;
      orgs = fetchedOrgs;
    } catch (err) {
      throw toPartnerProjectError(err, 'load');
    }
    const projects = dtos.map(toProject);

    // Enrich projects with real organization names if partnerName is unlinked
    try {
      if (Array.isArray(orgs) && orgs.length > 0) {
        const orgMap = new Map(orgs.map((o) => [o.id, o.name]));
        projects.forEach((p) => {
          if (p.organizationId && orgMap.has(p.organizationId)) {
            if (!p.partnerName || p.partnerName === 'Not linked to a partner') {
              p.partnerName = orgMap.get(p.organizationId)!;
              p.partnerId = p.organizationId;
            }
          }
        });
      }
    } catch {
      // ignore
    }

    return projects;
  },

  // 5. Get Project by ID
  async getProjectById(projectId: string): Promise<PartnerProject | null> {
    const project = await this.fetchProject(projectId);
    if (!project) return null;
    try {
      return withItemCounts(project, await this.getServerProjectItems(projectId));
    } catch {
      return project;
    }
  },

  /** The project without item counts (also what getServerProjectItems uses, to avoid a loop). */
  async fetchProject(projectId: string): Promise<PartnerProject | null> {
    if (!isServerProject(projectId)) return null;
    try {
      const p = toProject(await apiClient.get<ProjectDto>(`/projects/${projectId}`));
      if (p.organizationId && (!p.partnerName || p.partnerName === 'Not linked to a partner')) {
        try {
          const org = await apiClient.get<{ id: string; name: string }>(`/admin/organizations/${p.organizationId}`).catch(() => null);
          if (org?.name) {
            p.partnerName = org.name;
            p.partnerId = org.id;
          }
        } catch {
          // ignore
        }
      }
      return p;
    } catch {
      return null;
    }
  },

  // 6. Create Partner Project - created on the server; the partner link is kept in this browser.
  async createProject(data: {
    partnerId: string;
    partnerName: string;
    name: string;
    description?: string;
    conversionType: ConversionType;
    targetFramework: string;
  }): Promise<PartnerProject> {
    let created: ProjectDto;
    try {
      created = await apiClient.post<ProjectDto>('/projects', {
        name: data.name.trim(),
        description: data.description?.trim() || undefined,
        conversionType: data.conversionType,
      });
    } catch (err) {
      throw toPartnerProjectError(err, 'create');
    }
    saveLink(created.id, { partnerId: data.partnerId, partnerName: data.partnerName });
    invalidatePartnersCache();
    return toProject(created);
  },

  // 7. Get Items in Project Workspace - the screens/programs uploaded to the server.
  async getProjectItems(projectId: string): Promise<PartnerConversionItem[]> {
    if (!isServerProject(projectId)) return [];
    return this.getServerProjectItems(projectId);
  },

  // 8. Get Single Item
  async getItemById(projectId: string, itemId: string): Promise<PartnerConversionItem | null> {
    const items = await this.getProjectItems(projectId);
    return items.find((i) => i.id === itemId) || null;
  },

  // 9. Retry / Convert Item
  async retryItemConversion(projectId: string, itemId: string): Promise<PartnerConversionItem> {
    if (!isServerProject(projectId)) {
      throw new PartnerConversionError(LOCAL_PROJECT_CONVERSION_MESSAGE);
    }
    try {
      await apiClient.post<ConversionJobDto>(`/projects/${projectId}/conversions/jobs`, {
        screenId: itemId,
      });
    } catch (err) {
      throw toPartnerConversionError(err);
    }
    const refreshed = await this.getServerProjectItems(projectId);
    const item = refreshed.find((i) => i.id === itemId);
    if (!item) throw new PartnerConversionError('This file is no longer part of the project');
    return item;
  },

  // 10. Run All Conversions in Workspace
  async runAllConversions(projectId: string): Promise<PartnerConversionItem[]> {
    if (!isServerProject(projectId)) {
      throw new PartnerConversionError(LOCAL_PROJECT_CONVERSION_MESSAGE);
    }
    const current = await this.getServerProjectItems(projectId);
    // Completed items keep their result and running ones are already in the queue.
    const screenIds = current
      .filter((i) => i.status !== 'COMPLETED' && i.status !== 'PROCESSING')
      .map((i) => i.id);
    if (screenIds.length === 0) return current;

    let result: BulkStartResponse;
    try {
      result = await apiClient.post<BulkStartResponse>(
        `/projects/${projectId}/conversions/jobs/bulk`,
        { screenIds },
      );
    } catch (err) {
      throw toPartnerConversionError(err);
    }
    const skippedById = new Map(result.skipped.map((s) => [s.screenId, s.message]));
    const refreshed = await this.getServerProjectItems(projectId);
    return refreshed.map((i) =>
      skippedById.has(i.id) ? { ...i, lastSkipReason: skippedById.get(i.id) } : i,
    );
  },

  /** Workspace items of a server project: one per uploaded screen/program, with the status
   * and attempts of its most recent conversion job. */
  async getServerProjectItems(projectId: string, conversionTypeHint?: ConversionType): Promise<PartnerConversionItem[]> {
    const [screens, jobs, project] = await Promise.all([
      apiClient.get<ScreenDto[]>(`/projects/${projectId}/screens`).catch(() => [] as ScreenDto[]),
      apiClient.get<ConversionJobDto[]>(`/projects/${projectId}/conversions`).catch(() => [] as ConversionJobDto[]),
      conversionTypeHint ? Promise.resolve(null) : this.fetchProject(projectId),
    ]);
    const conversionType = conversionTypeHint ?? project?.conversionType ?? 'BMS_DSPF_TO_FRONTEND';
    const latestByScreen = new Map<string, ConversionJobDto>();
    for (const job of [...jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      if (job.screenId && !latestByScreen.has(job.screenId)) latestByScreen.set(job.screenId, job);
    }
    return screens.map((screen) =>
      toServerItem(projectId, screen, conversionType, latestByScreen.get(screen.id)),
    );
  },

  async createUploadSession(
    projectId: string,
    files: { clientFileId: string; fileName: string; relativePath?: string; sizeBytes: number }[],
  ): Promise<import('../utils/resilientUpload').UploadSessionState> {
    return apiClient.post(`/projects/${projectId}/conversion-sources/sessions`, { files });
  },

  async getUploadSession(
    projectId: string,
    sessionId: string,
  ): Promise<import('../utils/resilientUpload').UploadSessionState> {
    return apiClient.get(`/projects/${projectId}/conversion-sources/sessions/${encodeURIComponent(sessionId)}`);
  },

  async getActiveUploadSession(
    projectId: string,
  ): Promise<import('../utils/resilientUpload').UploadSessionState | null> {
    return apiClient.get(`/projects/${projectId}/conversion-sources/sessions/active`);
  },

  async finalizeUploadSession(
    projectId: string,
    sessionId: string,
  ): Promise<import('../utils/resilientUpload').UploadSessionState> {
    return apiClient.post(`/projects/${projectId}/conversion-sources/sessions/${encodeURIComponent(sessionId)}/finalize`);
  },

  async cancelUploadSession(projectId: string, sessionId: string): Promise<void> {
    await apiClient.post(`/projects/${projectId}/conversion-sources/sessions/${encodeURIComponent(sessionId)}/cancel`);
  },

  // 11b. Upload source files (UC-46). Real backend projects get a multipart POST to
  // /projects/:id/conversion-sources (all files in one request so COBOL copybooks resolve
  // against the whole bundle). Browser-only demo projects are registered locally and the
  // result says so. Throws PartnerUploadError with a user-safe message on failure.
  async uploadSourceFiles(
    projectId: string,
    files: File[],
    onProgress?: (percent: number) => void,
    options?: {
      sessionId?: string;
      batchId?: string;
      idempotencyKey?: string;
      deferDependencyAnalysis?: boolean;
      signal?: AbortSignal;
      timeout?: number;
    },
  ): Promise<SourceUploadResult> {
    if (!isServerProject(projectId)) {
      throw new PartnerUploadError(
        'This project is not stored on the server, so files cannot be uploaded to it. Create a new project and upload there.',
      );
    }

    const form = new FormData();
    files.forEach((f) => form.append('files', f, f.name));
    const url = options?.deferDependencyAnalysis
      ? `/projects/${projectId}/conversion-sources?deferDependencyAnalysis=true`
      : `/projects/${projectId}/conversion-sources`;
    const uploadTimeoutMs = options?.timeout ?? Number(import.meta.env.VITE_UPLOAD_TIMEOUT_MS ?? 180000);
    let response: ConversionSourceUploadResponse;
    try {
      response = await apiClient.post<ConversionSourceUploadResponse>(
        url,
        form,
        {
          // apiClient defaults to application/json, and axios then serializes a FormData
          // body to JSON - the files vanish and the server sees none. Declaring multipart
          // keeps the body intact; the browser adds the boundary itself.
          headers: {
            'Content-Type': 'multipart/form-data',
            ...(options?.sessionId ? { 'x-upload-session-id': options.sessionId } : {}),
            ...(options?.batchId ? { 'x-upload-batch-id': options.batchId } : {}),
            ...(options?.idempotencyKey ? { 'x-idempotency-key': options.idempotencyKey } : {}),
          },
          timeout: uploadTimeoutMs,
          ...(options?.signal ? { signal: options.signal } : {}),
          onUploadProgress: (event: AxiosProgressEvent) => {
            if (!onProgress || !event.total) return;
            onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
          },
        },
      );
    } catch (err) {
      throw toPartnerUploadError(err);
    }

    // Server projects list their items straight from the backend (getServerProjectItems).
    onProgress?.(100);
    return {
      registered: response.screens.map((s) => s.name),
      ignoredEntries: response.ignoredEntries ?? [],
    };
  },

  // 12. Validation Findings
  async getValidationFindings(itemId: string): Promise<ValidationFinding[]> {
    const findingsStore = loadStore<Record<string, ValidationFinding[]>>(STORAGE_FINDINGS_KEY, {});
    return findingsStore[itemId] || [];
  },

  async updateFindingStatus(
    itemId: string,
    findingId: string,
    status: 'CONFIRMED' | 'REJECTED' | 'NOT_APPLICABLE'
  ): Promise<ValidationFinding[]> {
    const findingsStore = loadStore<Record<string, ValidationFinding[]>>(STORAGE_FINDINGS_KEY, {});
    const current = findingsStore[itemId] || [];
    const updated = current.map((f) => (f.id === findingId ? { ...f, status } : f));
    findingsStore[itemId] = updated;
    saveStore(STORAGE_FINDINGS_KEY, findingsStore);
    return updated;
  },

  // 13. Field Mappings
  async getFieldMappings(itemId: string): Promise<FieldMappingRule[]> {
    const mappingsStore = loadStore<Record<string, FieldMappingRule[]>>(STORAGE_MAPPINGS_KEY, {});
    return mappingsStore[itemId] || [];
  },

  async saveFieldMappings(itemId: string, mappings: FieldMappingRule[]): Promise<FieldMappingRule[]> {
    const mappingsStore = loadStore<Record<string, FieldMappingRule[]>>(STORAGE_MAPPINGS_KEY, {});
    mappingsStore[itemId] = mappings;
    saveStore(STORAGE_MAPPINGS_KEY, mappingsStore);
    return mappings;
  },

  // 14. Export Bundle History - bundles released from the partner's server projects, newest first.
  async getExportBundles(partnerId?: string): Promise<ExportBundleInfo[]> {
    const projects = await this.listProjectsWithoutCounts();
    const scoped = partnerId ? projects.filter((p) => p.partnerId === partnerId) : projects;
    const lists = await Promise.all(
      scoped.map(async (project) => {
        try {
          const dtos = await apiClient.get<ExportBundleDto[]>(`/projects/${project.id}/partner-export/bundles`);
          return dtos.map((dto) => toExportBundleInfo(dto, project));
        } catch {
          return [];
        }
      }),
    );
    return lists.flat().sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
  },

  async getExportBundleByProjectId(projectId: string): Promise<ExportBundleInfo | null> {
    if (!isServerProject(projectId)) return null;
    try {
      const [latest] = await apiClient.get<ExportBundleDto[]>(`/projects/${projectId}/partner-export/bundles`);
      return latest ? toExportBundleInfo(latest, await this.fetchProject(projectId)) : null;
    } catch {
      // No conversion_result.export permission or server unreachable: no bundle to show.
      return null;
    }
  },

  // 15. Preview what the server will package (UC-48)
  async previewExport(projectId: string, options: PartnerExportOptions): Promise<PartnerExportPreview> {
    requireServerProjectForExport(projectId);
    try {
      const dto = await apiClient.post<ExportPreviewDto>(`/projects/${projectId}/partner-export/preview`, options);
      return {
        packageName: dto.packageName,
        targetFramework: dto.summary.targetFramework,
        screensIncluded: dto.summary.screensIncluded,
        programsIncluded: dto.summary.programsIncluded,
        excludedItems: dto.summary.excludedItems,
        totalFiles: dto.metrics.totalFiles,
        estimatedSizeKb: dto.metrics.estimatedSizeKb,
      };
    } catch (err) {
      throw await toPartnerExportError(err);
    }
  },

  // 16. Download the bundle ZIP to check it before releasing (nothing is published)
  async downloadExportZip(projectId: string, options: PartnerExportOptions, filename: string): Promise<void> {
    requireServerProjectForExport(projectId);
    try {
      const blob = await apiClient.post<Blob>(`/projects/${projectId}/partner-export/download`, options, {
        responseType: 'blob',
      });
      saveBlob(blob, filename);
    } catch (err) {
      throw await toPartnerExportError(err);
    }
  },

  async getReadyToRunBuildStatus(projectId: string, payload: Record<string, unknown>) {
    requireServerProjectForExport(projectId);
    return apiClient.post<{
      readyToRunEnabled: boolean;
      supported: boolean;
      unsupportedReason?: string;
      uiStatus: string;
      currentFingerprint: string;
      artifact?: { artifactId: string; sizeBytes?: number; failureReason?: string; buildLogs?: string };
    }>(`/projects/${projectId}/export/build-status`, payload);
  },

  async triggerReadyToRunBuild(projectId: string, payload: Record<string, unknown>) {
    requireServerProjectForExport(projectId);
    return apiClient.post<{
      readyToRunEnabled: boolean;
      supported: boolean;
      uiStatus: string;
      currentFingerprint: string;
      artifact?: { artifactId: string; sizeBytes?: number; failureReason?: string; buildLogs?: string };
      cacheHit?: boolean;
    }>(`/projects/${projectId}/export/build`, payload);
  },

  async downloadReadyToRunZip(
    projectId: string,
    payload: Record<string, unknown>,
    filename: string,
  ): Promise<void> {
    requireServerProjectForExport(projectId);
    try {
      const blob = await apiClient.post<Blob>(
        `/projects/${projectId}/export/download`,
        { ...payload, exportMode: 'ready-to-run' },
        { responseType: 'blob' },
      );
      saveBlob(blob, filename);
    } catch (err) {
      throw await toPartnerExportError(err);
    }
  },

  // 17. Release the bundle and notify the partner. The server stores the ZIP, marks the project
  // exported and emails the partner; notificationStatus says whether the email really went out.
  async triggerExport(data: {
    projectId: string;
    partnerEmail: string;
    customNotes?: string;
    options: PartnerExportOptions;
  }): Promise<ExportBundleInfo> {
    requireServerProjectForExport(data.projectId);
    let dto: ExportBundleDto;
    try {
      dto = await apiClient.post<ExportBundleDto>(`/projects/${data.projectId}/partner-export/publish-and-notify`, {
        partnerEmail: data.partnerEmail.trim(),
        customNotes: data.customNotes?.trim() || undefined,
        options: data.options,
      });
    } catch (err) {
      throw await toPartnerExportError(err);
    }
    return toExportBundleInfo(dto, await this.fetchProject(data.projectId));
  },

  // 18. Re-send the notification of a released bundle
  async retryExportNotification(projectId: string, bundleId: string): Promise<ExportBundleInfo> {
    requireServerProjectForExport(projectId);
    let dto: ExportBundleDto;
    try {
      dto = await apiClient.post<ExportBundleDto>(`/projects/${projectId}/partner-export/bundles/${bundleId}/notify`);
    } catch (err) {
      throw await toPartnerExportError(err);
    }
    return toExportBundleInfo(dto, await this.fetchProject(projectId));
  },

  // 19. Download the exact ZIP that was released
  async downloadReleasedBundle(
    projectId: string,
    bundle: Pick<ExportBundleInfo, 'id' | 'packageName'>,
  ): Promise<void> {
    requireServerProjectForExport(projectId);
    try {
      const blob = await apiClient.get<Blob>(`/projects/${projectId}/partner-export/bundles/${bundle.id}/download`, {
        responseType: 'blob',
      });
      saveBlob(blob, bundle.packageName);
    } catch (err) {
      throw await toPartnerExportError(err);
    }
  },

  // 20. Assign Project to Team Lead & Staff Member. Both are saved on the server; the staff
  // allocation (UC-86) also puts the project in that engineer's work queue.
  async assignProject(
    projectId: string,
    data: {
      teamLeadId?: string;
      teamLeadName?: string;
      staffId?: string;
      staffName?: string;
      /** Technical briefing for the engineer (UC-86). */
      staffNote?: string;
      /** Reassignment / transfer reason (UC-84). */
      reason?: string;
    },
  ): Promise<PartnerProject> {
    if (!isServerProject(projectId)) {
      throw new PartnerApiError('This project is not stored on the server, so it cannot be assigned.');
    }
    if (data.teamLeadId) {
      try {
        await apiClient.post(`/projects/${projectId}/assign-team-lead`, { teamLeadId: data.teamLeadId });
      } catch (err) {
        throw toPartnerProjectError(err, 'assign');
      }
    }
    if (data.staffId) {
      // Stored on the project by the server, so the engineer's work queue picks it up at once.
      try {
        await apiClient.post(`/projects/${projectId}/assign-staff`, {
          staffId: data.staffId,
          ...(data.staffNote?.trim() ? { note: data.staffNote.trim() } : {}),
          ...(data.reason?.trim() ? { reason: data.reason.trim() } : {}),
        });
      } catch (err) {
        throw toPartnerProjectError(err, 'assign');
      }
    }
    if (data.teamLeadName) saveLink(projectId, { assignedTeamLeadName: data.teamLeadName });
    const project = await this.getProjectById(projectId);
    if (!project) throw new PartnerApiError('Project not found');
    return project;
  },

  // 21. Staff roster for assignment, with the number of projects each person is assigned to.
  async getAssignableStaff(): Promise<
    Array<{
      id: string;
      fullName: string;
      email: string;
      role: string;
      activeWorkload: number;
    }>
  > {
    // Active Conversion Staff only, each with the projects they carry, computed by the server.
    try {
      const staff = await apiClient.get<
        Array<{ id: string; fullName: string; email: string; role: string; activeWorkload: number }>
      >('/projects/assignable-staff');
      return Array.isArray(staff) ? staff : [];
    } catch {
      return [];
    }
  },

  // 22. Deliverables Management & Approval Pipeline (Web2 Staff / Lead / Admin)
  async getDeliverables(projectId?: string): Promise<PartnerDeliverableItem[]> {
    try {
      const url = projectId ? `/deliverables?projectId=${projectId}` : '/deliverables';
      const items = await apiClient.get<PartnerDeliverableItem[]>(url);
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  },

  async createDeliverableCandidate(data: {
    projectId: string;
    title: string;
    version: string;
    description: string;
    packageType: string;
    fileCount?: number;
    totalSizeFormatted?: string;
    downloadUrl?: string;
    initialStatus?: 'DRAFT' | 'IN_REVIEW';
  }): Promise<PartnerDeliverableItem> {
    return apiClient.post<PartnerDeliverableItem>('/deliverables', data);
  },

  async teamLeadReviewDeliverable(
    id: string,
    decision: 'APPROVED' | 'REVISION_REQUESTED',
    notes?: string,
  ): Promise<PartnerDeliverableItem> {
    return apiClient.post<PartnerDeliverableItem>(`/deliverables/${id}/team-lead-review`, {
      decision,
      notes,
    });
  },

  async publishDeliverable(id: string): Promise<PartnerDeliverableItem> {
    return apiClient.post<PartnerDeliverableItem>(`/deliverables/${id}/publish`);
  },

  // 23. Internal Working Files (Private to ALSM engineers, never exposed to customer)
  async getInternalWorkingFiles(projectId: string): Promise<InternalWorkingFileItem[]> {
    try {
      const items = await apiClient.get<InternalWorkingFileItem[]>(
        `/projects/${projectId}/internal-working-files`,
      );
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  },

  async createInternalWorkingFile(
    projectId: string,
    data: {
      name: string;
      category: 'WORKING_DRAFT' | 'INTERMEDIATE_CODE' | 'ANALYSIS_DOC' | 'INTERNAL_NOTE';
      sizeBytes?: number;
      content?: string;
      notes?: string;
    },
  ): Promise<InternalWorkingFileItem> {
    return apiClient.post<InternalWorkingFileItem>(
      `/projects/${projectId}/internal-working-files`,
      data,
    );
  },

  async deleteInternalWorkingFile(projectId: string, fileId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/internal-working-files/${fileId}`);
  },

  async getScreenFieldMappings(projectId: string, screenId: string): Promise<StudioFieldMapping[]> {
    const res = await apiClient.get<{ mappings?: Array<Omit<StudioFieldMapping, 'id'>> }>(
      `/projects/${projectId}/screens/${screenId}/field-mapping`,
    );
    if (res?.mappings && Array.isArray(res.mappings)) {
      return res.mappings.map((entry, index) => ({ id: `fm-${index}`, ...entry }));
    }
    return [];
  },

  async saveScreenFieldMapping(
    projectId: string,
    screenId: string,
    mappings: StudioFieldMapping[],
  ): Promise<boolean> {
    await apiClient.put(`/projects/${projectId}/screens/${screenId}/field-mapping`, {
      mappings: mappings.map(({ legacyField, componentMapping }) => ({
        legacyField,
        componentMapping,
      })),
    });
    return true;
  },

  async reconvertScreen(
    projectId: string,
    screenId: string,
    mappings: StudioFieldMapping[],
  ): Promise<{ job: { id: string; status: string }; validation?: unknown }> {
    return apiClient.post<{ job: { id: string; status: string }; validation?: unknown }>(
      `/projects/${projectId}/screens/${screenId}/reconvert`,
      {
        mappings: mappings.map(({ legacyField, componentMapping }) => ({
          legacyField,
          componentMapping,
        })),
      },
    );
  },

  async getMethodMapping(projectId: string, screenId: string): Promise<MethodMappingView> {
    return apiClient.get<MethodMappingView>(`/projects/${projectId}/screens/${screenId}/method-mapping`);
  },

  async saveMethodMapping(
    projectId: string,
    screenId: string,
    entries: MethodMappingEntry[],
  ): Promise<MethodMappingView> {
    return apiClient.put<MethodMappingView>(`/projects/${projectId}/screens/${screenId}/method-mapping`, {
      entries,
    });
  },

  async saveScreenCode(
    projectId: string,
    screenId: string,
    code: string,
    filename?: string,
  ): Promise<{ conversionJobId?: string }> {
    return apiClient.put<{ conversionJobId?: string }>(
      `/projects/${projectId}/screens/${screenId}/code`,
      { code, filename },
    );
  },
};

export interface StudioFieldMapping {
  id: string;
  legacyField: {
    name: string;
    position: string;
    length: number;
    type: string;
  };
  componentMapping: {
    componentType: string;
    labelText: string;
    placeholder?: string;
    required?: boolean;
    isRequired?: boolean;
    minLength?: number;
    maxLength?: number;
    regexPattern?: string;
    validationRule?: string;
    displayRow?: number;
    displayCol?: number;
  };
}

export interface MethodMappingEntry {
  relativePath: string;
  kind: 'CLASS' | 'METHOD';
  originalName: string;
  targetName: string;
  cobolSource?: string;
}

export interface MethodMappingView {
  entries: MethodMappingEntry[];
  hasGeneratedCode: boolean;
}

export interface PartnerDeliverableItem {
  id: string;
  projectId: string;
  projectName: string;
  organizationId: string;
  version: string;
  title: string;
  description: string;
  packageType: string;
  fileCount: number;
  totalSizeFormatted: string;
  downloadUrl?: string;
  status: 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'PUBLISHED' | 'READY_FOR_REVIEW' | 'REVISION_REQUESTED';
  uploadedByUserId?: string;
  uploadedByName?: string;
  uploadedByRole?: string;
  teamLeadReview?: {
    decision: 'APPROVED' | 'REVISION_REQUESTED';
    reviewedByUserId: string;
    reviewedByUserName: string;
    reviewedAt: string;
    feedbackNotes?: string;
  };
  publishedAt?: string;
  publishedBy?: string;
  publishedByName?: string;
  customerReview?: {
    decision: 'APPROVED' | 'REVISION_REQUESTED';
    reviewedByUserId: string;
    reviewedByUserName: string;
    reviewedAt: string;
    feedbackNotes?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface InternalWorkingFileItem {
  _id: string;
  id?: string;
  projectId: string;
  name: string;
  category: 'WORKING_DRAFT' | 'INTERMEDIATE_CODE' | 'ANALYSIS_DOC' | 'INTERNAL_NOTE';
  sizeBytes: number;
  content?: string;
  storageUrl?: string;
  uploadedByName: string;
  uploadedByRole: string;
  notes?: string;
  createdAt: string;
}
