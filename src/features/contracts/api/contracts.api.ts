import { apiClient } from '@/services/api/apiClient';

// ─── Contract list cache ─────────────────────────────────────────────────────
// Several staff pages (quotes, partner projects, resource transfer, team-lead projects) request the
// same `/enterprise-contracts?limit=100` list on every navigation. Contract documents are large, so
// each call is expensive; share one in-flight request and reuse the result for a short time.
const CONTRACT_LIST_TTL_MS = 15_000;
const contractListCache = new Map<string, { at: number; data: any }>();
const contractListInflight = new Map<string, Promise<any>>();

export const invalidateContractListCache = () => {
  contractListCache.clear();
  contractListInflight.clear();
};

// Every write through contractsApi drops the cached lists so the next read is fresh.
const mutate = {
  post: <T,>(url: string, body?: any, config?: any): Promise<T> =>
    apiClient.post<T>(url, body, config).finally(invalidateContractListCache),
  put: <T,>(url: string, body?: any, config?: any): Promise<T> =>
    apiClient.put<T>(url, body, config).finally(invalidateContractListCache),
  patch: <T,>(url: string, body?: any, config?: any): Promise<T> =>
    apiClient.patch<T>(url, body, config).finally(invalidateContractListCache),
  delete: <T,>(url: string, config?: any): Promise<T> =>
    apiClient.delete<T>(url, config).finally(invalidateContractListCache),
};import { contractPdf } from '@/shared/utils/documentBlob';

export type ServiceMode = 'SELF_SERVICE_CONVERSION' | 'SELF_SERVICE' | 'WE_CONVERT_FOR_YOU' | 'HYBRID';

export type ContractType =
  | 'SELF_SERVICE_SUBSCRIPTION'
  | 'MANAGED_CONVERSION_SOW'
  | 'ENTERPRISE_HYBRID_MSA'
  | 'NON_DISCLOSURE_AGREEMENT'
  | 'ORDER_FORM'
  | 'CONTRACT_AMENDMENT';

export interface CustomerDetails {
  companyName: string;
  taxId: string;
  businessAddress: string;
  representativeName: string;
  representativeTitle: string;
  contactEmail: string;
  contactPhone?: string;
  contactPerson?: string;
  powerOfAttorneyRef?: string;
}

export interface ServiceScope {
  screensQuota: number;
  programsQuota: number;
  storageGb: number;
  targetTechnology?: string;
  sourceCodeType?: string;
  supportTier?: string;
  slaCommitment?: string;
  deliverables?: string[];
}

export interface CommercialTerms {
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  vatRate: number;
  vatAmount: number;
  totalValue: number;
  currency: string;
  paymentStructure: 'ONE_TIME' | 'MILESTONE_BASED' | 'MONTHLY_SUBSCRIPTION';
  bankAccountInfo?: string;
  paymentTermsDays?: string;
}

export interface ContractClause {
  category: string;
  title: string;
  description: string;
  titleEn?: string;
  titleVi?: string;
  descriptionEn?: string;
  descriptionVi?: string;
  legalReference?: string;
  isMandatory?: boolean;
}

export interface ContractMilestone {
  id?: string;
  title: string;
  description: string;
  targetDate: string;
  paymentPercentage: number;
  deliverables: string[];
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'APPROVED';
}

export interface PaymentScheduleItem {
  installment: string;
  title: string;
  dueDate: string;
  percentage: number;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
}

export interface ContractSigner {
  name: string;
  title: string;
  email: string;
  signedAt: string;
  signatureHash: string;
  ipAddress?: string;
  certificateReference?: string;
  authMethod?: string;
}

export interface ContractSigningProcess {
  providerSigningStatus: 'NOT_SIGNED' | 'SIGNED';
  customerSigningStatus: 'NOT_SIGNED' | 'SIGNED';
  providerName?: string;
  documentSha256?: string;
  alsmSigner?: ContractSigner | null;
  customerSigner?: ContractSigner | null;
}

export interface ContractAuditLogItem {
  id: string;
  action: string;
  actorUserId?: string;
  actorName?: string;
  timestamp: string;
  details: string;
}

export interface ContractAmendmentItem {
  id: string;
  amendmentNumber: string;
  title: string;
  effectiveDate: string;
  changesSummary: string;
  additionalValue?: number;
  additionalScreensQuota?: number;
  status: string;
  createdAt: string;
}

export interface EnterpriseContract {
  billingTerms?: Record<string, unknown>;
  id: string;
  contractNumber: string;
  title: string;
  organizationId: string;
  organizationName: string;
  serviceMode: ServiceMode;
  contractType: ContractType;
  status: 'ACTIVE' | 'DRAFT' | 'SIGNED' | 'SUSPENDED' | 'EXPIRED' | 'TERMINATED' | 'COMPLETED' | string;
  contractStatus?: string;
  paymentStatus?: string;
  lifecycleStatus: string;
  reviewStatus?: string;
  activationStatus?: string;
  plan: string;
  effectiveDate: string;
  endDate: string;
  signedDate?: string;
  customer: CustomerDetails;
  parties?: {
    provider: {
      legalName: string;
      brandName: string;
      taxId: string;
      headquarters: string;
      signatoryName: string;
      signatoryTitle: string;
      contactEmail: string;
    };
    customer: CustomerDetails;
  };
  scope: ServiceScope;
  commercialTerms: CommercialTerms;
  clauses: ContractClause[];
  milestones: ContractMilestone[];
  paymentSchedule: PaymentScheduleItem[];
  signingProcess: ContractSigningProcess;
  serviceUsage?: {
    screensQuota: number;
    usedScreens: number;
    remainingScreens: number;
    programsQuota: number;
    usedPrograms: number;
    storageQuotaGb: number;
    usedStorageGb: number;
  };
  screensQuota?: number;
  signingStatus?: {
    alsm: boolean;
    customer: boolean;
  };
  usedScreens?: number;
  maxScreens?: number;
  remainingScreens?: number;
  totalValue: number;
  currency: string;
  amendments: ContractAmendmentItem[];
  renewals: any[];
  auditTrail: ContractAuditLogItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ContractDashboardStats {
  total: number;
  draft: number;
  underReview: number;
  pendingSignature: number;
  active: number;
  expiringSoon: number;
  terminated: number;
  totalValueVnd: number;
}

export interface CreateContractPayload {
  title: string;
  serviceMode: ServiceMode;
  contractType: ContractType;
  organizationId: string;
  leadId?: string;
  planTier: string;
  effectiveDate: string;
  endDate: string;
  customer: CustomerDetails;
  scope: ServiceScope;
  commercialTerms: {
    totalValue: number;
    currency?: string;
    discountPercent?: number;
    vatRate?: number;
    paymentStructure?: 'ONE_TIME' | 'MILESTONE_BASED' | 'MONTHLY_SUBSCRIPTION';
    bankAccountInfo?: string;
    paymentTermsDays?: string;
  };
  clauses?: ContractClause[];
  milestones?: ContractMilestone[];
}

export const contractsApi = {
  getDashboardStats: async (): Promise<ContractDashboardStats> => {
    try {
      return await apiClient.get<ContractDashboardStats>('/enterprise-contracts/stats');
    } catch {
      return {
        total: 1,
        draft: 0,
        underReview: 0,
        pendingSignature: 0,
        active: 1,
        expiringSoon: 0,
        terminated: 0,
        totalValueVnd: 75000,
      };
    }
  },

  listContracts: async (params?: {
    tab?: string;
    serviceMode?: string;
    search?: string;
    cursor?: string;
    limit?: number;
    /** Skip the short-lived cache (e.g. explicit Refresh button). */
    force?: boolean;
  }): Promise<{ items: EnterpriseContract[]; pagination: any }> => {
    try {
      const query = new URLSearchParams();
      if (params?.tab) query.set('tab', params.tab);
      if (params?.serviceMode) query.set('serviceMode', params.serviceMode);
      if (params?.search) query.set('search', params.search);
      if (params?.cursor) query.set('cursor', params.cursor);
      if (params?.limit) query.set('limit', params.limit.toString());
      const qs = query.toString();
      const url = `/enterprise-contracts${qs ? `?${qs}` : ''}`;
      const hit = !params?.force ? contractListCache.get(url) : undefined;
      const fresh = hit && Date.now() - hit.at < CONTRACT_LIST_TTL_MS;
      // The raw response is cached and normalised below, so cache hits and misses return the same shape.
      let pending: Promise<any> | undefined = fresh
        ? Promise.resolve(hit.data)
        : !params?.force
          ? contractListInflight.get(url)
          : undefined;
      if (!pending) {
        pending = apiClient.get<any>(url);
        contractListInflight.set(url, pending);
        // Only successful responses are cached; failures fall through to the catch below.
        pending
          .then((value) => {
            if (contractListInflight.get(url) === pending) contractListCache.set(url, { at: Date.now(), data: value });
          })
          .catch(() => {})
          .finally(() => {
            if (contractListInflight.get(url) === pending) contractListInflight.delete(url);
          });
      }
      const res = await pending;
      if (res && Array.isArray(res.items)) return res;
      if (Array.isArray(res)) {
        return {
          items: res,
          pagination: { limit: 15, nextCursor: null, previousCursor: null, hasNextPage: false, hasPreviousPage: false },
        };
      }
      return {
        items: [],
        pagination: { limit: 15, nextCursor: null, previousCursor: null, hasNextPage: false, hasPreviousPage: false },
      };
    } catch {
      return {
        items: [],
        pagination: { limit: 15, nextCursor: null, previousCursor: null, hasNextPage: false, hasPreviousPage: false },
      };
    }
  },

  getContracts: async (): Promise<EnterpriseContract[]> => {
    try {
      const response = await apiClient.get<any>('/enterprise-contracts');
      if (response && Array.isArray(response.items)) return response.items;
      if (Array.isArray(response)) return response;
      return [];
    } catch (err) {
      console.error('Failed to fetch contracts:', err);
      return [];
    }
  },

  getContractById: async (contractId: string, signal?: AbortSignal): Promise<EnterpriseContract | null> => {
    try {
      const res = await apiClient.get<EnterpriseContract>(`/enterprise-contracts/${contractId}?includeMedia=false`, { signal });
      if (res && res.contractNumber) return res;
      return null;
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        throw err;
      }
      return null;
    }
  },

  createContract: async (payload: CreateContractPayload): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>('/enterprise-contracts', payload);
  },

  updateContract: async (contractId: string, updates: Partial<CreateContractPayload>): Promise<EnterpriseContract> => {
    return mutate.put<EnterpriseContract>(`/enterprise-contracts/${contractId}`, updates);
  },

  submitForReview: async (contractId: string): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/submit-review`, {});
  },

  reviewContract: async (contractId: string, action: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT', reason?: string): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/review`, { action, reason });
  },

  sendToCustomer: async (contractId: string): Promise<{ success: boolean; signingLink: string }> => {
    return mutate.post<{ success: boolean; signingLink: string }>(`/enterprise-contracts/${contractId}/send`, {});
  },

  customerDecision: async (contractId: string, action: 'ACCEPT' | 'REQUEST_CHANGES' | 'DECLINE', comments?: string): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/decision`, { action, comments });
  },

  signContract: async (contractId: string, payload: {
    signerRole: 'ALSM_PROVIDER' | 'CUSTOMER';
    signerName: string;
    signerTitle: string;
    signerEmail: string;
    authMethod?: string;
  }): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/sign`, payload);
  },

  retryProvisioning: async (contractId: string): Promise<any> => {
    return mutate.post(`/enterprise-contracts/${contractId}/retry-provisioning`, {});
  },

  getContractInvoice: async (contractId: string): Promise<any> => {
    return apiClient.get(`/enterprise-contracts/${contractId}/invoice`);
  },

  activateContract: async (contractId: string): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/activate`, {});
  },

  amendContract: async (contractId: string, payload: {
    amendmentTitle: string;
    effectiveDate: string;
    changesSummary: string;
    additionalValue?: number;
    additionalScreensQuota?: number;
  }): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/amend`, payload);
  },

  renewContract: async (contractId: string, renewalMonths: number = 12): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/renew`, { renewalMonths });
  },

  terminateContract: async (contractId: string, payload: {
    reason: string;
    effectiveTerminationDate: string;
  }): Promise<EnterpriseContract> => {
    return mutate.post<EnterpriseContract>(`/enterprise-contracts/${contractId}/terminate`, payload);
  },

  getTemplatesAndClauses: async (): Promise<{ templates: any[]; clauses: ContractClause[] }> => {
    return apiClient.get<{ templates: any[]; clauses: ContractClause[] }>('/enterprise-contracts/templates');
  },

  getSelectableCustomers: (selection: { leadId?: string; organizationId?: string } = {}) => {
    const query = new URLSearchParams();
    if (selection.leadId) query.set('leadId', selection.leadId);
    if (selection.organizationId) query.set('organizationId', selection.organizationId);
    const search = query.toString();
    return apiClient.get<{ organizations: any[]; leads: any[]; recommendedOrganizationId?: string }>(
      `/enterprise-contracts/customers${search ? `?${search}` : ''}`,
    );
  },

  getPdf: (contractId: string, download = false): Promise<Blob> => {
    const path = `/enterprise-contracts/${encodeURIComponent(contractId)}/pdf`;
    return contractPdf(apiClient.get<Blob>(download ? `${path}?download=true` : path, { responseType: 'blob' }));
  },
};

