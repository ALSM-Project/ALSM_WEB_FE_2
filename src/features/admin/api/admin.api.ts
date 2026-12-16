import { apiClient } from '@/services/api/apiClient';

export interface OrganizationDto {
  id: string;
  name: string;
  domain?: string;
  contactEmail?: string;
  type?: 'SELF_SERVICE' | 'ENTERPRISE' | 'INTERNAL' | 'STANDARD' | 'PARTNER';
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  engagementType?: string;
  serviceMode?: 'ALSM_MANAGED' | 'CUSTOMER_SELF_SERVICE' | 'WE_CONVERT_FOR_YOU';
  tier?: string;
  activeContractNumber?: string;
  contractId?: string;
  memberCount?: number;
  trialExpiresAt?: string;
  aiPrivacyPolicy?: 'RULE_BASED_ONLY' | 'EXTERNAL_AI_ALLOWED';
  aiPolicyUpdatedAt?: string;
  aiPolicyUpdatedBy?: string;
  limits?: {
    maxScreens?: number;
    maxPrograms?: number;
    maxProjects: number;
    maxConversionsPerMonth: number;
    maxStorageGb: number;
    aiValidationEnabled: boolean;
    aiSuggestedFixEnabled?: boolean;
    trialScreens?: number;
    trialPrograms?: number;
    trialStorageGb?: number;
    usageScreens?: number;
    usagePrograms?: number;
    usageStorageGb?: number;
  };
  usageStats?: {
    totalScreensConverted: number;
    activeProjects: number;
    storageUsedGb: number;
    conversionsThisMonth: number;
  };
  billingHistory?: Array<{
    id: string;
    invoiceNumber: string;
    date: string;
    plan: string;
    amount: number;
    paymentMethod: string;
    status: 'PAID' | 'PENDING' | 'OVERDUE';
  }>;
  members?: Array<{
    userId: string;
    fullName?: string;
    email: string;
    role: string;
    joinedDate?: string;
    isActive?: boolean;
    status?: 'ACTIVE' | 'INVITED' | 'INACTIVE';
  }>;
  projectCount?: number;
  conversionJobCount?: number;
  projects?: Array<{
    id: string;
    name: string;
    conversionType: string;
    status: string;
    isDemo?: boolean;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementTypeDto {
  id: string;
  name: string;
  code: string;
  description?: string;
  price?: number;
  trialLimits?: { maxScreens: number; maxPrograms: number; maxStorageGb: number };
  usageLimits?: { maxScreens: number; maxPrograms: number; maxStorageGb: number };
  features: string[];
  includesCobolConversion?: boolean;
  supportTier: string;
  slaHours: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type OrganizationInvitationStatus = 'PENDING' | 'SENT' | 'FAILED' | 'NOT_REQUIRED';

export type UpdateEngagementTypeRequest = Partial<Pick<EngagementTypeDto,
  'name' | 'code' | 'description' | 'price' | 'trialLimits' | 'usageLimits' |
  'features' | 'includesCobolConversion' | 'supportTier' | 'slaHours' | 'isActive'
>>;

export interface RevenueTransactionDto {
  id: string;
  client: string;
  organizationId?: string;
  engagementType: string;
  contractValue: number;
  paymentMethod: 'BANK_TRANSFER' | 'CORPORATE_WIRE' | 'PURCHASE_ORDER' | 'DIRECT_DEBIT' | string;
  settlementDate: string;
  status: 'CONFIRMED' | 'SETTLED';
  bankReference?: string;
}

export interface RevenueSummaryDto {
  totalRevenue: number;
  annualRecurringRevenue: number;
  activeContractsCount: number;
  revenueByEngagementType: Record<string, number>;
  breakdownByPaymentMethod?: Record<string, number>;
  bankTransferVolume?: number;
  bankTransferCount?: number;
  topClients: Array<{
    organizationId: string;
    organizationName: string;
    annualValue: number;
    plan: string;
  }>;
}

export interface AuditLogDto {
  id: string;
  actor: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, any>;
  timestamp: string;
  ipAddress?: string;
}

export const adminApi = {
  getOrganizations: async (): Promise<OrganizationDto[]> => {
    return apiClient.get<OrganizationDto[]>('/admin/organizations');
  },

  getOrganizationById: async (id: string): Promise<OrganizationDto> => {
    return apiClient.get<OrganizationDto>(`/admin/organizations/${id}`);
  },

  deleteOrganization: async (id: string): Promise<{ success: boolean; message: string }> => {
    return apiClient.delete<{ success: boolean; message: string }>(`/admin/organizations/${id}`);
  },

  createEnterpriseOrganization: async (data: {
    name: string;
    domain?: string;
    contactEmail: string;
    engagementType: string;
    trialDays?: number;
    requestId: string;
  }): Promise<{ organization: OrganizationDto; invitationStatus: OrganizationInvitationStatus; replayed: boolean }> => {
    return apiClient.post<{ organization: OrganizationDto; invitationStatus: OrganizationInvitationStatus; replayed: boolean }>(
      '/admin/organizations/enterprise',
      data
    );
  },

  updateEngagement: async (
    id: string,
    data: {
      engagementType?: string;
      status?: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
      trialExpiresAt?: string;
      aiPrivacyPolicy?: 'RULE_BASED_ONLY' | 'EXTERNAL_AI_ALLOWED';
      limits?: Partial<NonNullable<OrganizationDto['limits']>>;
    }
  ): Promise<OrganizationDto> => {
    return apiClient.patch<OrganizationDto>(`/admin/organizations/${id}/engagement`, data);
  },

  getEngagementTypes: async (): Promise<EngagementTypeDto[]> => {
    return apiClient.get<EngagementTypeDto[]>('/admin/engagement-types');
  },

  createEngagementType: async (data: {
    name: string;
    code: string;
    description?: string;
    price: number;
    trialLimits: { maxScreens: number; maxPrograms: number; maxStorageGb: number };
    usageLimits: { maxScreens: number; maxPrograms: number; maxStorageGb: number };
    features?: string[];
    includesCobolConversion: boolean;
    supportTier?: string;
    slaHours?: number;
    requestId: string;
  }): Promise<{ engagementType: EngagementTypeDto; replayed: boolean }> => {
    return apiClient.post<{ engagementType: EngagementTypeDto; replayed: boolean }>('/admin/engagement-types', data);
  },

  updateEngagementType: async (
    id: string,
    data: UpdateEngagementTypeRequest
  ): Promise<EngagementTypeDto> => {
    return apiClient.patch<EngagementTypeDto>(`/admin/engagement-types/${id}`, data);
  },

  getRevenueTransactions: async (params?: { dateRange?: string }): Promise<RevenueTransactionDto[]> => {
    return apiClient.get<RevenueTransactionDto[]>('/admin/revenue/transactions', { params });
  },

  getRevenueSummary: async (params?: { dateRange?: string }): Promise<RevenueSummaryDto> => {
    return apiClient.get<RevenueSummaryDto>('/admin/revenue/summary', { params });
  },

  lockUserAccount: async (userId: string, reason: string): Promise<{ ok: boolean; message: string }> => {
    return apiClient.post<{ ok: boolean; message: string }>(`/admin/users/${userId}/lock`, { reason });
  },

  unlockUserAccount: async (userId: string): Promise<{ ok: boolean; message: string }> => {
    return apiClient.post<{ ok: boolean; message: string }>(`/admin/users/${userId}/unlock`, {});
  },

  offboardUser: async (
    userId: string,
    data: { transferToUserId: string; reason: string }
  ): Promise<{ ok: boolean; message: string }> => {
    return apiClient.post<{ ok: boolean; message: string }>(`/admin/users/${userId}/offboard`, data);
  },

  transferResource: async (data: {
    fromUserId: string;
    toUserId: string;
    resourceType: 'PROJECT' | 'JOB';
    resourceId: string;
  }): Promise<{ ok: boolean; message: string }> => {
    return apiClient.post<{ ok: boolean; message: string }>('/admin/resources/transfer', data);
  },

  getAuditLogs: async (params?: {
    actor?: string;
    action?: string;
    resourceType?: string;
    resourceId?: string;
    limit?: number;
  }): Promise<AuditLogDto[]> => {
    const res = await apiClient.get<any>('/admin/audit-logs', { params });
    const rawItems: any[] = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
    return rawItems.map((log: any) => ({
      id: log._id?.toString() || log.id || String(Math.random()),
      actor: typeof log.actorUserId === 'object' && log.actorUserId !== null
        ? (log.actorUserId.fullName || log.actorUserId.email || 'System')
        : (log.actor || 'System'),
      action: log.action || 'Unknown Action',
      resourceType: (log.resourceType || 'SYSTEM').toUpperCase(),
      resourceId: log.resourceId,
      metadata: log.metadata,
      timestamp: log.createdAt || log.timestamp || new Date().toISOString(),
      ipAddress: log.ipAddress || log.metadata?.ip || '',
    }));
  },

  exportAuditLogsCsv: async (): Promise<string> => {
    return apiClient.get<string>('/admin/audit-logs/export');
  },

  exportAuditLogsPdf: async (params?: { action?: string; resourceType?: string; startDate?: string; endDate?: string }): Promise<Blob> => {
    return apiClient.get('/admin/audit-logs/export/pdf', {
      params,
      responseType: 'blob',
    });
  },

  createDemoProject: async (data: {
    name: string;
    organizationId: string;
    sourcePlatform: string;
    targetPlatform: string;
  }): Promise<{ id: string; name: string; isDemo: boolean }> => {
    return apiClient.post<{ id: string; name: string; isDemo: boolean }>('/projects/demo', data);
  },

  allocateProject: async (projectId: string, data: { teamLeadId: string; teamLeadName?: string }): Promise<{ success: boolean }> => {
    return apiClient.post<{ success: boolean }>(`/projects/${projectId}/assign-team-lead`, {
      teamLeadId: data.teamLeadId,
      teamLeadUserId: data.teamLeadId,
    });
  },

  assignTeamLead: async (projectId: string, teamLeadUserId: string, note?: string): Promise<{ success: boolean }> => {
    return apiClient.post<{ success: boolean }>(`/projects/${projectId}/assign-team-lead`, {
      teamLeadId: teamLeadUserId,
      note,
    });
  },

  reviewProject: async (
    projectId: string,
    data: { action: 'APPROVE' | 'REQUEST_INFO' | 'REJECT'; notes?: string },
  ): Promise<any> => {
    return apiClient.post<any>(`/projects/${projectId}/admin-review`, data);
  },

  updateProjectStage: async (
    projectId: string,
    data: { stage: string; note?: string },
  ): Promise<any> => {
    return apiClient.patch<any>(`/projects/${projectId}/stage`, data);
  },

  getAssignableTeamLeads: async (): Promise<any[]> => {
    return apiClient.get<any[]>('/projects/assignable-team-leads');
  },
};

/**
 * Checks whether an organization qualifies as a Web 3 Managed Modernization Services organization.
 * Strictly excludes Personal Workspaces, self-service orgs, and uncontracted accounts.
 */
export function isManagedModernizationOrg(org?: OrganizationDto | null): boolean {
  if (!org) return false;
  const name = org.name || '';
  if (name === 'Personal Workspace' || name.toLowerCase().includes('personal')) return false;
  if (org.type === 'SELF_SERVICE') return false;
  if (org.type === 'PARTNER') return true;
  if (org.serviceMode === 'CUSTOMER_SELF_SERVICE') return false;
  if (org.serviceMode === 'WE_CONVERT_FOR_YOU' || org.serviceMode === 'ALSM_MANAGED') return true;
  if (org.engagementType && (org.engagementType.toLowerCase().includes('modernization') || org.engagementType.toLowerCase().includes('managed'))) return true;
  if (org.tier === 'ENTERPRISE') return true;
  if (org.type === 'ENTERPRISE' && org.engagementType !== 'Trial') return true;
  return false;
}

/**
 * Checks whether a project belongs to a Web 3 organization with Managed Modernization Services.
 */
export function isManagedModernizationProject(
  project: { serviceType?: string; serviceMode?: string; contractNumber?: string; partnerName?: string },
  org?: OrganizationDto | null,
  hasLoadedOrgs = true,
): boolean {
  // Strictly exclude SELF_SERVICE projects (Contract 1)
  if (project.serviceType === 'SELF_SERVICE') return false;
  if (project.serviceMode === 'CUSTOMER_SELF_SERVICE' || project.serviceMode === 'SELF_SERVICE_CONVERSION') return false;

  // Explicitly submitted MANAGED projects (Contract 2) are always shown
  if (project.serviceType === 'MANAGED') return true;

  if (hasLoadedOrgs) {
    if (!org) return false;
    if (!isManagedModernizationOrg(org)) return false;
  } else {
    if (project.partnerName === 'Personal Workspace' || project.partnerName?.toLowerCase().includes('personal')) return false;
    if (project.partnerName === 'Not linked to a partner') return false;
  }
  return true;
}
