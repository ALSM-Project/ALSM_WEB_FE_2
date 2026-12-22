import { apiClient } from '@/services/api/apiClient';
import {
  LeadDto, LeadInteraction, LeadDemo,
  LeadQuote, LeadContract, LegalContractRecord, ContractInvitationRecord, SalesReportsDto, PendingDiscountDto,
  ApprovedContractTemplateVersion,
} from '../types/crm.types';
import { crmStore } from '../services/crm-store';
import type { SalesPipelineDto } from '../types/crm.types';

export * from '../types/crm.types';

export const crmApi = {
  getSalesPipeline: async (params?: { stage?: string; search?: string }): Promise<SalesPipelineDto> =>
    apiClient.get<SalesPipelineDto>('/sales/crm/pipeline', { params }),

  getLeads: async (
    params?: { stage?: string; search?: string; assignedTo?: string },
    signal?: AbortSignal,
  ): Promise<LeadDto[]> => apiClient.get<LeadDto[]>('/sales/crm/leads', { params, signal }),

  getLeadsPaginated: async (
    params: {
      stage?: string;
      search?: string;
      page?: number;
      pageSize?: number;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    },
    signal?: AbortSignal,
  ): Promise<{
    items: LeadDto[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  }> => {
    const res = await apiClient.get<any>('/sales/crm/leads', { params, signal });
    if (Array.isArray(res)) {
      const page = params.page || 1;
      const pageSize = params.pageSize || 10;
      const total = res.length;
      return {
        items: res.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      };
    }
    return res;
  },

  getLeadById: async (id: string, signal?: AbortSignal): Promise<LeadDto> =>
    apiClient.get<LeadDto>('/sales/crm/leads/' + encodeURIComponent(id), { signal }),

  sendLeadEmail: async (
    leadId: string,
    data: { to?: string; subject: string; content: string; html?: string },
  ): Promise<{ success: boolean; recipient: string; deliveryStatus: string }> =>
    apiClient.post('/sales/crm/leads/' + encodeURIComponent(leadId) + '/send-email', data),

  updateLead: async (id: string, data: Partial<LeadDto>): Promise<LeadDto> =>
    apiClient.patch<LeadDto>('/sales/crm/leads/' + encodeURIComponent(id), data),

  createLead: async (data: {
    company: string;
    contactName: string;
    email: string;
    phone?: string;
    source?: string;
    score?: number;
    dealValue?: number;
    assignedTo?: string;
    assignedToName?: string;
    notes?: string;
  }): Promise<LeadDto> => apiClient.post<LeadDto>('/sales/crm/leads', data),

  adoptLegacyLead: async (leadId: string): Promise<LeadDto> =>
    apiClient.post<LeadDto>(`/sales/crm/leads/${encodeURIComponent(leadId)}/adopt`, {}),

  updateLeadStage: async (
    id: string,
    data: { stage: LeadDto['stage']; notes?: string; nextFollowUpAt?: string },
  ): Promise<LeadDto> => apiClient.patch<LeadDto>('/sales/crm/leads/' + encodeURIComponent(id) + '/stage', data),

  logInteraction: async (
    leadId: string,
    data: {
      type: LeadInteraction['type'];
      durationMinutes?: number;
      outcome?: string;
      summary: string;
      actionItems?: string;
      details?: string;
    }
  ): Promise<LeadInteraction> => {
    const lead = await apiClient.post<LeadDto>('/sales/crm/leads/' + encodeURIComponent(leadId) + '/interactions', data);
    const interaction = lead.interactions[lead.interactions.length - 1];
    if (!interaction) throw new Error('The server did not return the saved interaction.');
    return interaction;
  },

  scheduleDemo: async (
    leadId: string,
    data: {
      topic: string;
      scheduledAt: string;
      durationMinutes?: number;
      attendees?: string[];
      agenda?: string;
      notes?: string;
    }
  ): Promise<LeadDemo> => {
    const payload = {
      ...data,
      title: data.topic,
      description: [data.agenda, data.notes].filter(Boolean).join('\n') || undefined,
    };
    const lead = await apiClient.post<{ demos: Array<LeadDemo & { title?: string; meetLink?: string; scheduledBy?: string }> }>(
      '/sales/crm/leads/' + encodeURIComponent(leadId) + '/demos', payload,
    );
    const demo = lead.demos[lead.demos.length - 1];
    if (!demo?.id) throw new Error('The server did not return the scheduled demo.');
    return {
      ...demo,
      topic: demo.title || demo.topic,
      meetingLink: demo.meetLink || demo.meetingLink || '',
      createdBy: demo.scheduledBy || demo.createdBy,
    };
  },

  createQuote: async (
    leadId: string,
    data: {
      plan: string;
      projectScope?: string;
      basePrice: number;
      discountPercent?: number;
      discountReason?: string;
    }
  ): Promise<LeadQuote> => {
    const lead = await apiClient.post<LeadDto>(`/sales/crm/leads/${encodeURIComponent(leadId)}/quotes`, {
      planName: data.plan,
      projectScope: data.projectScope,
      amount: data.basePrice,
      discountPercent: data.discountPercent,
      discountReason: data.discountReason,
    });
    const saved = lead.quotes?.[lead.quotes.length - 1] as unknown as ({
      id?: string;
      quoteNumber?: string;
      plan?: string;
      planName?: string;
      projectScope?: string;
      amount?: number;
      basePrice?: number;
      discountPercent?: number;
      approvalStatus?: LeadQuote['approvalStatus'];
      status: string;
      discountApproved?: boolean;
      discountReason?: string;
      approvedBy?: string;
      approvedAt?: string;
      rejectionReason?: string;
      sentAt?: string;
      createdAt?: string;
    } | undefined);
    if (!saved?.id) throw new Error('The quote was not returned by the server. Refresh the lead and try again.');
    const amount = Number(saved.amount ?? saved.basePrice ?? data.basePrice);
    const discountPercent = Number(saved.discountPercent ?? data.discountPercent ?? 0);
    return {
      ...saved,
      quoteNumber: saved.quoteNumber || saved.id,
      plan: saved.plan || saved.planName || data.plan,
      basePrice: amount,
      finalPrice: Math.round(amount * (1 - discountPercent / 100)),
      discountPercent,
      requiresApproval: saved.status === 'PENDING_APPROVAL',
      approvalStatus: saved.approvalStatus || (saved.status === 'PENDING_APPROVAL' ? 'PENDING' : 'APPROVED'),
      status: (saved.status === 'PENDING_APPROVAL' ? 'DRAFT' : saved.status) as LeadQuote['status'],
      createdAt: saved.createdAt || new Date().toISOString(),
    } as LeadQuote;
  },

  acceptQuote: async (leadId: string, quoteId: string): Promise<LeadQuote> => {
    if (!import.meta.env.VITEST) throw new Error('Quote acceptance is unavailable in CRM.');
    return crmStore.acceptQuote(leadId, quoteId);
  },

  createContract: async (
    leadId: string,
    requestId: string,
    data: {
      title: string;
      plan: string;
      quoteId?: string;
      annualValue: number;
      effectiveDate?: string;
      approvedTemplateVersionId: string;
    }
  ): Promise<LeadContract> => {
    const res = await apiClient.post<LegalContractRecord>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts`,
      data,
      { headers: { 'Idempotency-Key': requestId } },
    );
    return {
      id: res.contract.id,
      contractNumber: res.contract.contractNumber,
      title: res.version.title,
      plan: res.version.plan,
      quoteId: res.version.quoteId,
      annualValue: res.version.annualValue,
      status: 'DRAFT',
      effectiveDate: res.version.effectiveDate,
      createdAt: res.contract.createdAt,
      workflowStatus: res.contract.lifecycleStatus,
      reviewStatus: res.contract.reviewStatus,
      versionId: res.version.id,
      documentAvailable: res.documentAvailable,
      signingAvailable: res.signingAvailable,
      signingBlockedReason: res.signingBlockedReason,
      signingReadiness: res.signingReadiness,
      approvedTemplateVersionId: res.version.approvedTemplateVersionId,
      approvedTemplateSnapshot: res.version.approvedTemplateSnapshot,
    };
  },

  listLegalContracts: async (leadId: string): Promise<LegalContractRecord[]> =>
    apiClient.get<LegalContractRecord[]>(`/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts`),

  downloadLegalContractReviewPdf: async (leadId: string, contractId: string): Promise<Blob> =>
    apiClient.get<Blob>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/review-pdf`,
      { responseType: 'blob' },
    ),

  downloadCanonicalContractPdf: async (leadId: string, contractId: string): Promise<Blob> =>
    apiClient.get<Blob>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/contract-pdf`,
      { responseType: 'blob' },
    ),

  listApprovedContractTemplates: async (): Promise<ApprovedContractTemplateVersion[]> =>
    apiClient.get<ApprovedContractTemplateVersion[]>('/sales/contract-templates/approved'),

  listContractTemplateVersions: async (): Promise<ApprovedContractTemplateVersion[]> =>
    apiClient.get<ApprovedContractTemplateVersion[]>('/admin/contract-templates'),

  createContractTemplateVersion: async (data: {
    templateId: string;
    title: string;
    locale: 'vi' | 'en' | 'vi-en';
    sections: Array<{ heading: string; body: string }>;
  }): Promise<ApprovedContractTemplateVersion> =>
    apiClient.post<ApprovedContractTemplateVersion>('/admin/contract-templates', data),

  createNextContractTemplateVersion: async (templateId: string, data: {
    title: string;
    locale: 'vi' | 'en' | 'vi-en';
    sections: Array<{ heading: string; body: string }>;
  }): Promise<ApprovedContractTemplateVersion> =>
    apiClient.post<ApprovedContractTemplateVersion>(`/admin/contract-templates/${encodeURIComponent(templateId)}/versions`, data),

  approveContractTemplateVersion: async (versionId: string): Promise<ApprovedContractTemplateVersion> =>
    apiClient.post<ApprovedContractTemplateVersion>(`/admin/contract-template-versions/${encodeURIComponent(versionId)}/approve`, {}),

  rejectContractTemplateVersion: async (versionId: string, reason: string): Promise<ApprovedContractTemplateVersion> =>
    apiClient.post<ApprovedContractTemplateVersion>(`/admin/contract-template-versions/${encodeURIComponent(versionId)}/reject`, { reason }),

  submitLegalContractForReview: async (leadId: string, contractId: string): Promise<LegalContractRecord> =>
    apiClient.post<LegalContractRecord>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/submit-review`,
      {},
    ),

  reviseLegalContract: async (
    leadId: string,
    contractId: string,
    requestId: string,
    data: { title: string; plan: string; quoteId?: string; annualValue: number; effectiveDate?: string; approvedTemplateVersionId: string },
  ): Promise<LegalContractRecord> =>
    apiClient.post<LegalContractRecord>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/versions`,
      data,
      { headers: { 'Idempotency-Key': requestId } },
    ),

  reviewLegalContract: async (
    leadId: string,
    contractId: string,
    action: 'APPROVE' | 'RETURN' | 'REJECT',
    reason?: string,
  ): Promise<LegalContractRecord> =>
    apiClient.post<LegalContractRecord>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/review`,
      { action, ...(reason ? { reason } : {}) },
    ),

  initiateOnlineSigning: async (leadId: string, contractId: string): Promise<{
    envelopeReference: string;
    contractId: string;
    status: string;
  }> =>
    apiClient.post(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/signing/initiate`,
      {},
    ),

  cancelOnlineSigning: async (leadId: string, contractId: string, reason: string): Promise<{ cancelled: boolean }> =>
    apiClient.post(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/legal-contracts/${encodeURIComponent(contractId)}/signing/cancel`,
      { reason },
    ),

  listContractInvitations: async (leadId: string, signal?: AbortSignal): Promise<ContractInvitationRecord[]> =>
    apiClient.get<ContractInvitationRecord[]>(`/sales/crm/leads/${encodeURIComponent(leadId)}/contract-invitations`, { signal }),

  createContractInvitation: async (leadId: string, requestId: string): Promise<ContractInvitationRecord & { message: string }> =>
    apiClient.post<ContractInvitationRecord & { message: string }>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/contract-invitations`,
      {},
      { headers: { 'Idempotency-Key': requestId } },
    ),

  resendContractInvitation: async (leadId: string, invitationId: string, requestId: string): Promise<ContractInvitationRecord & { message: string }> =>
    apiClient.post<ContractInvitationRecord & { message: string }>(
      `/sales/crm/leads/${encodeURIComponent(leadId)}/contract-invitations/${encodeURIComponent(invitationId)}/resend`,
      {},
      { headers: { 'Idempotency-Key': requestId } },
    ),

  confirmPayment: async (leadId: string, transactionRef?: string): Promise<LeadDto> => {
    if (!import.meta.env.VITEST) throw new Error('CRM payment confirmation is unavailable in CRM.');
    return crmStore.confirmPayment(leadId, transactionRef);
  },

  setPaymentPolicy: async (leadId: string, required: boolean): Promise<LeadDto> => {
    if (!import.meta.env.VITEST) throw new Error('CRM payment policy is unavailable in CRM.');
    return crmStore.setPaymentPolicy(leadId, required);
  },

  activateCustomer: async (leadId: string): Promise<{
    lead: LeadDto;
    organizationId: string;
    adminLinked: boolean;
    replayed: boolean;
  }> => {
    return apiClient.post<{
      lead: LeadDto;
      organizationId: string;
      adminLinked: boolean;
      replayed: boolean;
    }>(`/sales/crm/leads/${encodeURIComponent(leadId)}/activate`, {});
  },

  getReports: async (filters?: {
    dateRange?: string;
  }): Promise<SalesReportsDto> => {
    const raw = await apiClient.get<any>('/sales/crm/reports', { params: filters });
    return {
      totalLeads: Number(raw?.totalLeads ?? 0),
      wonLeads: Number(raw?.wonLeads ?? 0),
      monthlyRevenue: Number(raw?.monthlyRevenue ?? raw?.totalRevenue ?? 0),
      totalRevenue: Number(raw?.totalRevenue ?? raw?.monthlyRevenue ?? 0),
      averageDealSize: Number(raw?.averageDealSize ?? raw?.avgDealSize ?? 0),
      avgDealSize: Number(raw?.avgDealSize ?? raw?.averageDealSize ?? 0),
      conversionRate: Number(raw?.conversionRate ?? 0),
      stageDistribution: raw?.stageDistribution || raw?.pipelineBreakdown || {},
      pipelineBreakdown: raw?.pipelineBreakdown || raw?.stageDistribution || {},
      sourceDistribution: raw?.sourceDistribution || raw?.leadSources || {},
      leadSources: raw?.leadSources || raw?.sourceDistribution || {},
      revenueOverTime: raw?.revenueOverTime || [],
      recentWonDeals: raw?.recentWonDeals || [],
    };
  },

  getTeamPerformance: async (filters?: {
    dateRange?: string;
    teamMember?: string;
    region?: string;
    userRole?: string;
    userEmail?: string;
  }) => {
    return apiClient.get<ReturnType<typeof crmStore.getTeamPerformance>>('/sales/crm/team-performance', { params: filters });
  },

  exportReportsCsv: async (filters?: {
    dateRange?: string;
  }): Promise<string> => {
    return apiClient.get<string>('/sales/crm/reports/export', { params: filters });
  },

  getPendingDiscounts: async (): Promise<PendingDiscountDto[]> => {
    return apiClient.get<PendingDiscountDto[]>('/sales/crm/discounts/requests');
  },

  reviewDiscount: async (data: {
    leadId: string;
    quoteId: string;
    outcome: 'APPROVE' | 'REJECT' | 'ESCALATE';
    reason?: string;
  }): Promise<{ message: string; success: boolean; replayed: boolean }> => {
    const route = data.outcome === 'APPROVE'
      ? 'approve'
      : data.outcome === 'REJECT'
        ? 'reject'
        : 'escalate';
    return apiClient.post(`/sales/crm/discounts/${route}`, {
      leadId: data.leadId,
      quoteId: data.quoteId,
      ...(data.reason ? { reason: data.reason } : {}),
    });
  },

  listQuotes: async (params?: { status?: string; search?: string; serviceType?: string }): Promise<any[]> => {
    return apiClient.get<any[]>('/sales/crm/quotes', { params });
  },

  createEnterpriseQuote: async (data: any): Promise<any> => {
    return apiClient.post<any>('/sales/crm/quotes', data);
  },

  convertQuoteToContract: async (quoteId: string): Promise<any> => {
    return apiClient.post<any>(`/sales/crm/quotes/${encodeURIComponent(quoteId)}/convert-to-contract`, {});
  },

  getServiceUsage: async (params?: { status?: string; search?: string }): Promise<any> => {
    return apiClient.get<any>('/sales/crm/service-usage', { params });
  },
};
