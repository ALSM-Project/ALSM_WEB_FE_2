import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, XCircle, RefreshCw, ShieldCheck, 
  AlertTriangle, Eye, Info, Send, Plus
} from 'lucide-react';
import { crmApi, PendingDiscountDto, LeadDto } from '../api/crm.api';
import { Button, Modal, NumericInput, validateNumericDraft, type NumericDraft } from '@/shared/ui';
import { formatVnd } from '@/shared/utils/currency';
import { useAuth } from '@/features/auth/hooks/useAuth';

const discountErrorMessage = (error: any): string => {
  const status = error?.response?.status;
  const code = error?.response?.data?.code || error?.response?.data?.message?.code;
  if (status === 401) return 'Your session expired. Sign in again to continue.';
  if (status === 403) return 'Your account does not have permission for this discount action.';
  if (status === 404 && (code === 'LEAD_NOT_FOUND' || code === 'QUOTE_NOT_FOUND')) {
    return 'The discount request could not be found. Refresh the queue.';
  }
  if (status === 404) return 'The discount approval API is unavailable. Restart the latest backend and try again.';
  if (code === 'DISCOUNT_AUTHORITY_EXCEEDED') return 'Discounts above 20% require higher approval.';
  if (code === 'DISCOUNT_NOT_PENDING' || code === 'DISCOUNT_REVIEW_CONFLICT') return 'This request changed during review. Refresh the queue.';
  if (code === 'INVALID_REJECTION_REASON') return 'Enter a rejection reason between 5 and 500 characters.';
  return 'The discount request could not be processed. Refresh the queue and try again.';
};

export const DiscountApprovalPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const canApprove = Boolean(user?.isPlatformAdmin || hasPermission('sales.discounts.approve'));
  const canReject = Boolean(user?.isPlatformAdmin || hasPermission('sales.discounts.reject'));

  const [discounts, setDiscounts] = useState<PendingDiscountDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Status Filter
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'REQUIRES_HIGHER_APPROVAL' | 'APPROVED' | 'REJECTED'>('ALL');

  // Modals
  const [detailItem, setDetailItem] = useState<PendingDiscountDto | null>(null);
  const [approveItem, setApproveItem] = useState<PendingDiscountDto | null>(null);
  const [rejectItem, setRejectItem] = useState<PendingDiscountDto | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Create Discount Request Modal State
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [availableLeads, setAvailableLeads] = useState<LeadDto[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string>('');
  const [newCompanyName, setNewCompanyName] = useState<string>('');
  const [newContactEmail, setNewContactEmail] = useState<string>('');
  const [createPlan, setCreatePlan] = useState<string>('Enterprise Tier 1');
  const [createScope, setCreateScope] = useState<string>('120 COBOL CICS screens & 45 Batch jobs');
  const [createBasePrice, setCreateBasePrice] = useState<NumericDraft>(85000000);
  const [createDiscountPercent, setCreateDiscountPercent] = useState<NumericDraft>(20);
  const [createDiscountReason, setCreateDiscountReason] = useState<string>('');
  const [createLoading, setCreateLoading] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const MANAGER_LIMIT = 20; // 20% Sales Manager approval threshold

  const loadAvailableLeads = async () => {
    try {
      const leads = await crmApi.getLeads();
      setAvailableLeads(leads || []);
      if (leads?.length > 0 && !selectedLeadId) {
        setSelectedLeadId(leads[0].id);
      } else if (!leads?.length) {
        setSelectedLeadId('NEW');
      }
    } catch {
      setSelectedLeadId('NEW');
    }
  };

  const handlePlanSelection = (planName: string) => {
    setCreatePlan(planName);
    if (planName === 'Enterprise Tier 1') {
      setCreateBasePrice(85000000);
      setCreateScope('120 COBOL CICS screens & 45 Batch jobs');
    } else if (planName === 'Enterprise Tier 2') {
      setCreateBasePrice(150000000);
      setCreateScope('350 COBOL screens, 120 Batch programs, 99.9% uptime SLA');
    } else if (planName === 'Professional') {
      setCreateBasePrice(45000000);
      setCreateScope('50 BMS screens & core database validation');
    } else if (planName === 'Starter Pilot') {
      setCreateBasePrice(25000000);
      setCreateScope('Pilot project (20 BMS screens)');
    }
  };

  const handleCreateDiscountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numErr = [
      validateNumericDraft(createBasePrice, { required: true, min: 1000000, label: 'Base Price (VND)' }),
      validateNumericDraft(createDiscountPercent, { required: true, min: 1, max: 99, label: 'Requested Discount (%)' }),
    ].find(Boolean);
    if (numErr || typeof createBasePrice !== 'number' || typeof createDiscountPercent !== 'number') {
      setCreateError(numErr || 'Enter a valid base price and discount percentage.');
      return;
    }
    if (!createDiscountReason.trim() && createDiscountPercent >= 15) {
      setCreateError('A justification rationale is required for discounts of 15% or higher.');
      return;
    }

    try {
      setCreateLoading(true);
      setCreateError(null);

      let targetLeadId = selectedLeadId;
      if (targetLeadId === 'NEW' || !targetLeadId) {
        if (!newCompanyName.trim()) {
          setCreateError('Please enter a company name for the new client.');
          setCreateLoading(false);
          return;
        }
        const createdLead = await crmApi.createLead({
          company: newCompanyName.trim(),
          contactName: `${newCompanyName.trim()} Representative`,
          email: newContactEmail.trim() || `contact@${newCompanyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
          stage: 'PROPOSAL',
        } as any);
        targetLeadId = createdLead.id;
      }

      await crmApi.createQuote(targetLeadId, {
        plan: createPlan,
        projectScope: createScope.trim() || 'Modernization AST Conversion Scope',
        basePrice: Number(createBasePrice) || 85000000,
        discountPercent: Number(createDiscountPercent) || 15,
        discountReason: createDiscountReason.trim() || 'Commercial enterprise modernization discount',
      });

      setSuccessMsg('Discount request created successfully and placed in the review queue.');
      setShowCreateModal(false);
      setCreateDiscountReason('');
      await fetchDiscounts();

      if (createDiscountPercent > MANAGER_LIMIT) {
        setStatusFilter('REQUIRES_HIGHER_APPROVAL');
      } else {
        setStatusFilter('PENDING');
      }

      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setCreateError(err?.response?.data?.message || err?.message || 'Failed to create discount request.');
    } finally {
      setCreateLoading(false);
    }
  };

  const fetchDiscounts = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await crmApi.getPendingDiscounts();
      setDiscounts(data);
    } catch (err: any) {
      setLoadError(discountErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiscounts();
  }, []);

  const handleApproveConfirm = async () => {
    if (!approveItem || !canApprove) return;
    try {
      setActionLoading(true);
      setErrorMsg(null);
      await crmApi.reviewDiscount({
        leadId: approveItem.leadId,
        quoteId: approveItem.quote.id,
        outcome: 'APPROVE',
      });
      setSuccessMsg(`Quote discount for ${approveItem.leadCompany} approved. The quote is now cleared for delivery.`);
      setApproveItem(null);
      if (detailItem?.quote.id === approveItem.quote.id) setDetailItem(null);
      await fetchDiscounts();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(discountErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleEscalateToVP = async (item: PendingDiscountDto) => {
    if (!canApprove) return;
    try {
      setActionLoading(true);
      setErrorMsg(null);
      await crmApi.reviewDiscount({
        leadId: item.leadId,
        quoteId: item.quote.id,
        outcome: 'ESCALATE',
      });
      setSuccessMsg(`Quote discount for ${item.leadCompany} escalated to VP of Sales for executive approval.`);
      if (detailItem?.quote.id === item.quote.id) setDetailItem(null);
      await fetchDiscounts();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(discountErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectItem || !canReject || !rejectionReason.trim()) {
      if (!canReject) {
        setErrorMsg('You lack permission to reject discount requests.');
      } else {
        setErrorMsg('A specific rejection rationale is mandatory.');
      }
      return;
    }

    try {
      setActionLoading(true);
      setErrorMsg(null);
      await crmApi.reviewDiscount({
        leadId: rejectItem.leadId,
        quoteId: rejectItem.quote.id,
        outcome: 'REJECT',
        reason: rejectionReason.trim(),
      });
      setSuccessMsg(`Discount request for ${rejectItem.leadCompany} rejected. Rationale recorded in audit log.`);
      setRejectItem(null);
      setRejectionReason('');
      if (detailItem?.quote.id === rejectItem.quote.id) setDetailItem(null);
      await fetchDiscounts();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(discountErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const filteredDiscounts = discounts.filter((d) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'PENDING') return d.status === 'PENDING';
    if (statusFilter === 'REQUIRES_HIGHER_APPROVAL') return d.status === 'REQUIRES_HIGHER_APPROVAL' || (d.discountPercent > MANAGER_LIMIT && d.status === 'PENDING');
    if (statusFilter === 'APPROVED') return d.status === 'APPROVED';
    if (statusFilter === 'REJECTED') return d.status === 'REJECTED';
    return true;
  });

  const pendingCount = discounts.filter((d) => d.status === 'PENDING').length;
  const higherApprovalCount = discounts.filter((d) => d.status === 'REQUIRES_HIGHER_APPROVAL' || (d.discountPercent > MANAGER_LIMIT && d.status === 'PENDING')).length;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#DCE3EC]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17263A]">
            Discount Approvals
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              loadAvailableLeads();
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white px-4 py-2 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Request Discount</span>
          </button>
          <button
            onClick={fetchDiscounts}
            disabled={loading || actionLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3EC] bg-white px-4 py-2 text-xs font-semibold text-[#17263A] shadow-xs hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1" />
            {loading ? 'Refreshing...' : 'Refresh Queue'}
          </button>
        </div>
      </div>

      {/* Authority Policy Card */}
      <div className="p-4 sm:p-5 rounded-xl bg-blue-50/60 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs shadow-2xs">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-blue-100 text-[#244A70] shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-blue-950 uppercase tracking-wider">Active Manager Authorization Scope</h2>
            <p className="text-slate-600 mt-1 leading-relaxed max-w-[65ch] text-xs font-medium">
              You are signed in as <strong className="text-slate-900">{user?.fullName || user?.email || 'Sales Manager'}</strong>. Your pre-authorized discount limit is <strong className="text-slate-900">20.0%</strong>.
              Requests above 20% are flagged as <em>Requires Higher Approval</em> and must be escalated to executive leadership.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6 shrink-0 sm:border-l sm:border-blue-200 sm:pl-6">
          <div>
            <span className="text-xs uppercase font-bold text-slate-600 block">Your Limit</span>
            <span className="text-sm font-bold text-[#244A70]">20% Max</span>
          </div>
          <div>
            <span className="text-xs uppercase font-bold text-slate-600 block">VP Level</span>
            <span className="text-sm font-bold text-indigo-700">&gt;20% Limit</span>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: 'ALL', label: `All Requests (${discounts.length})` },
          { key: 'PENDING', label: `Pending Manager Review (${pendingCount})` },
          { key: 'REQUIRES_HIGHER_APPROVAL', label: `Requires VP Approval (${higherApprovalCount})` },
          { key: 'APPROVED', label: `Approved (${discounts.filter(d => d.status === 'APPROVED').length})` },
          { key: 'REJECTED', label: `Rejected (${discounts.filter(d => d.status === 'REJECTED').length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              statusFilter === tab.key
                ? 'bg-primary text-white shadow-2xs'
                : 'bg-white border border-[#DCE3EC] text-[#17263A] hover:bg-[#F8FAFC]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 font-bold cursor-pointer">&times;</button>
        </div>
      )}
      {successMsg && (
        <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 font-bold cursor-pointer">&times;</button>
        </div>
      )}

      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 shadow-2xs">
          <p>{loadError}</p>
          <button onClick={fetchDiscounts} disabled={loading} className="mt-2 font-semibold underline disabled:opacity-50 cursor-pointer">Retry loading requests</button>
        </div>
      )}

      {/* Discount Approvals Table */}
      <div className="rounded-xl border border-[#DCE3EC] bg-white shadow-2xs p-4 sm:p-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 text-left whitespace-nowrap">Request # & Account</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Sales Rep</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Quote Scope</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Base Fee</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Discount</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Proposed Price</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Status & Authority</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EC]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="align-middle py-12 text-center text-slate-500 font-medium">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin" />
                      <span>Checking approval queue...</span>
                    </div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr><td colSpan={8} className="align-middle py-12 text-center text-rose-700 font-medium">Discount requests are unavailable.</td></tr>
              ) : filteredDiscounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="align-middle py-12 text-center text-slate-500 font-medium">
                    <ShieldCheck className="w-8 h-8 mx-auto text-emerald-500/60 mb-2" />
                    No discount requests matching current filter.
                  </td>
                </tr>
              ) : (
                filteredDiscounts.map((item) => {
                  const isExceedingLimit = item.discountPercent > MANAGER_LIMIT;
                  const isPending = item.status === 'PENDING';
                  const isHigherApproval = item.status === 'REQUIRES_HIGHER_APPROVAL' || (isExceedingLimit && isPending);
                  const isApproved = item.status === 'APPROVED';
                  const isRejected = item.status === 'REJECTED';

                  return (
                    <tr key={item.quote.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 align-middle">
                        <div className="font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">{item.requestId}</div>
                        <div className="font-bold text-xs text-[#17263A] mt-0.5">{item.leadCompany}</div>
                        <div className="text-xs text-slate-500 font-medium">{item.leadContact}</div>
                      </td>
                      <td className="py-3 px-4 align-middle text-left text-[#17263A]">
                        <div className="font-semibold text-xs text-[#17263A] whitespace-nowrap">{item.assignedToName}</div>
                        <div className="text-xs text-slate-500 font-medium whitespace-nowrap">Enterprise Rep</div>
                      </td>
                      <td className="py-3 px-4 align-middle text-left">
                        <div className="text-[#17263A] font-semibold text-xs whitespace-nowrap">{item.quote.plan}</div>
                        <div className="text-xs font-mono text-slate-500 font-medium whitespace-nowrap">{item.quote.quoteNumber}</div>
                      </td>
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap tabular-nums font-semibold text-xs text-slate-700">
                        {formatVnd(item.originalPrice)}
                      </td>
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap tabular-nums">
                        <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold inline-flex items-center whitespace-nowrap ${
                          isExceedingLimit ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-blue-100 text-blue-800 border border-blue-200'
                        }`}>
                          {item.discountPercent}% (-{formatVnd(item.discountAmount)})
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap tabular-nums font-bold text-xs text-emerald-800 font-mono">
                        {formatVnd(item.proposedFinalPrice)}
                      </td>
                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap">
                        {isApproved && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center whitespace-nowrap">
                            Approved
                          </span>
                        )}
                        {isRejected && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300 inline-flex items-center whitespace-nowrap">
                            Rejected
                          </span>
                        )}
                        {isHigherApproval && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center whitespace-nowrap" title="Exceeds standard 20% manager limit">
                            Requires VP Approval
                          </span>
                        )}
                        {isPending && !isExceedingLimit && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200 inline-flex items-center whitespace-nowrap">
                            Pending Review
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDetailItem(item)}
                            className="text-xs border-[#DCE3EC] text-[#17263A] hover:bg-[#F8FAFC] py-1 cursor-pointer"
                            title="View full quote rationale and details"
                          >
                            <Eye className="w-3.5 h-3.5 mr-1 text-slate-500" />
                            Details
                          </Button>

                          {isPending && (
                            <>
                              {canReject && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={actionLoading}
                                  onClick={() => setRejectItem(item)}
                                  className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 py-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5 mr-1" />
                                  Reject
                                </Button>
                              )}

                              {canApprove && (
                                !isExceedingLimit ? (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    disabled={actionLoading}
                                    onClick={() => setApproveItem(item)}
                                    className="text-xs py-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                    Approve
                                  </Button>
                                ) : (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    disabled={actionLoading}
                                    onClick={() => handleEscalateToVP(item)}
                                    className="text-xs bg-primary hover:bg-primary-hover py-1 text-white cursor-pointer"
                                    title="Escalate to VP of Sales for >20% authorization"
                                  >
                                    <Send className="w-3.5 h-3.5 mr-1" />
                                    Escalate to VP
                                  </Button>
                                )
                              )}

                              {!canApprove && !canReject && (
                                <span className="text-xs text-slate-500 font-medium px-2 py-0.5 rounded bg-slate-100">
                                  View Only
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Modal */}
      {detailItem && (
        <Modal
          isOpen={!!detailItem}
          onClose={() => setDetailItem(null)}
          title={`Discount Request: ${detailItem.requestId} - ${detailItem.leadCompany}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Account</span>
                  <div className="font-semibold text-slate-900 mt-0.5">{detailItem.leadCompany}</div>
                  <div className="text-[11px] text-slate-500">{detailItem.leadContact}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Sales Representative</span>
                  <div className="font-semibold text-slate-900 mt-0.5">{detailItem.assignedToName}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Quote Reference</span>
                  <div className="font-mono font-semibold text-blue-600 mt-0.5">{detailItem.quote.quoteNumber}</div>
                  <div className="text-[11px] text-slate-500">{detailItem.quote.plan}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Submitted Date</span>
                  <div className="text-slate-700 mt-0.5">{new Date(detailItem.submittedAt).toLocaleDateString()}</div>
                </div>
              </div>
            </div>

            {/* Price Calculations */}
            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2 font-mono">
              <div className="flex justify-between text-slate-600">
                <span>Standard Baseline Fee:</span>
                <span>{formatVnd(detailItem.originalPrice)}</span>
              </div>
              <div className="flex justify-between text-amber-800 font-semibold">
                <span>Requested Discount ({detailItem.discountPercent}%):</span>
                <span>{formatVnd(-detailItem.discountAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-900 font-bold text-sm pt-2 border-t border-slate-200">
                <span>Proposed Annual Contract Value:</span>
                <span className="text-emerald-700">{formatVnd(detailItem.proposedFinalPrice)}</span>
              </div>
            </div>

            {/* Sales Rationale */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="font-bold text-slate-700 text-[11px] uppercase tracking-wider block">
                Representative Justification
              </span>
              <p className="text-slate-800 leading-relaxed italic">
                "{detailItem.justification}"
              </p>
            </div>

            {/* Authority Limit Notice */}
            <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
              detailItem.discountPercent > MANAGER_LIMIT
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}>
              <Info className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <span className="font-bold">
                  {detailItem.discountPercent > MANAGER_LIMIT ? 'Requires Executive Escalation' : 'Within Manager Approval Authority'}
                </span>
                <p className="text-[11px] mt-0.5 leading-relaxed">
                  {detailItem.discountPercent > MANAGER_LIMIT
                    ? `This ${detailItem.discountPercent}% discount request exceeds your 20% limit. As a Commercial Sales Manager, you cannot authorize this directly. Please escalate to the VP of Sales.`
                    : `This ${detailItem.discountPercent}% discount is within your 20% manager discretion threshold. Approving will mark the quote as APPROVED for client acceptance.`}
                </p>
              </div>
            </div>

            {/* Rejection notice if already rejected */}
            {detailItem.status === 'REJECTED' && detailItem.rejectionReason && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
                <span className="font-bold text-[11px] uppercase tracking-wider block">Rejection Rationale</span>
                <p className="text-xs italic">"{detailItem.rejectionReason}"</p>
                <span className="text-[10px] text-slate-500 font-mono block mt-1">Reviewer: {detailItem.reviewedBy}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <Button type="button" variant="outline" size="sm" onClick={() => setDetailItem(null)}>
                Close
              </Button>

              {detailItem.status === 'PENDING' && (
                <div className="flex items-center gap-2">
                  {canReject && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-rose-600 border-rose-200 hover:bg-rose-50"
                      onClick={() => {
                        setRejectItem(detailItem);
                      }}
                    >
                      Reject Request
                    </Button>
                  )}

                  {canApprove && (
                    detailItem.discountPercent <= MANAGER_LIMIT ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="shadow-xs"
                        onClick={() => setApproveItem(detailItem)}
                      >
                        Approve Discount
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="bg-primary hover:bg-primary-hover text-white"
                        onClick={() => handleEscalateToVP(detailItem)}
                      >
                        Escalate to VP
                      </Button>
                    )
                  )}

                  {!canApprove && !canReject && (
                    <span className="text-xs text-slate-500 italic">
                      View-only mode (Approval permissions required to process)
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Approve Confirmation Modal */}
      {approveItem && (
        <Modal
          isOpen={!!approveItem}
          onClose={actionLoading ? () => undefined : () => setApproveItem(null)}
          title="Confirm Discount Authorization"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-700 leading-relaxed">
              You are authorizing a <strong>{approveItem.discountPercent}%</strong> commercial discount for{' '}
              <strong>{approveItem.leadCompany}</strong>.
            </p>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 font-mono">
              <div className="flex justify-between text-slate-600">
                <span>Baseline Fee:</span>
                <span>{formatVnd(approveItem.originalPrice)}</span>
              </div>
              <div className="flex justify-between text-amber-700 font-semibold">
                <span>Authorized Discount ({approveItem.discountPercent}%):</span>
                <span>{formatVnd(-approveItem.discountAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-900 font-bold border-t border-slate-200 pt-1.5">
                <span>Final Contract Value:</span>
                <span className="text-emerald-700">{formatVnd(approveItem.proposedFinalPrice)}</span>
              </div>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-[11px]">
              <span className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Audit Trail Notice
              </span>
              <p className="mt-0.5">
                Upon confirmation, quote <strong>{approveItem.quote.quoteNumber}</strong> will be marked as APPROVED in the shared CRM repository and made available for customer contract execution.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
              <Button type="button" variant="outline" size="sm" onClick={() => setApproveItem(null)} disabled={actionLoading}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={actionLoading}
                onClick={handleApproveConfirm}
                className="shadow-xs"
              >
                {actionLoading ? 'Approving...' : 'Confirm Approval'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Reject Modal */}
      {rejectItem && (
        <Modal
          isOpen={!!rejectItem}
          onClose={actionLoading ? () => undefined : () => setRejectItem(null)}
          title="Reject Discount Request"
        >
          <form noValidate onSubmit={handleRejectSubmit} className="space-y-4 text-xs">
            <p className="text-[#8491A3]">
              Specify why the requested discount of{' '}
              <strong className="text-[#17263A]">{rejectItem.discountPercent}%</strong> for{' '}
              <strong className="text-[#17263A]">{rejectItem.leadCompany}</strong> cannot be approved.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">
                Rejection Reason *
              </label>
              <textarea
                required
                minLength={5}
                maxLength={500}
                aria-label="Rejection Reason"
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Exceeds allowable gross margin for Tier 2 scope; recommend maximum 12% discount or multi-year commitment."
                className="w-full text-xs p-2.5 rounded-xl border border-[#DCE3EC] focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
              <Button type="button" variant="outline" size="sm" onClick={() => setRejectItem(null)} disabled={actionLoading}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={actionLoading}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                {actionLoading ? 'Rejecting...' : 'Confirm Rejection'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Create Discount Request Modal */}
      {showCreateModal && (
        <Modal
          isOpen={showCreateModal}
          onClose={createLoading ? () => undefined : () => setShowCreateModal(false)}
          title="Request discount"
        >
          <form noValidate onSubmit={handleCreateDiscountSubmit} className="space-y-4 text-xs">
            {createError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-between">
                <span>{createError}</span>
                <button type="button" onClick={() => setCreateError(null)} className="font-bold text-rose-500">&times;</button>
              </div>
            )}

            {/* Target Client / Lead */}
            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">
                Account / Client Lead *
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-focus"
              >
                {availableLeads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.company || (l as any).companyName || (l as any).title} ({l.contactName || l.email || 'Lead'})
                  </option>
                ))}
                <option value="NEW">+ Register New Client Account on the fly</option>
              </select>
            </div>

            {selectedLeadId === 'NEW' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-[#17263A] mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="e.g. VietinBank Core Banking"
                    className="w-full text-xs p-2 bg-white rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-focus"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17263A] mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={newContactEmail}
                    onChange={(e) => setNewContactEmail(e.target.value)}
                    placeholder="architect@vietinbank.vn"
                    className="w-full text-xs p-2 bg-white rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-focus"
                  />
                </div>
              </div>
            )}

            {/* Plan and Project Scope */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">Modernization Tier</label>
                <select
                  value={createPlan}
                  onChange={(e) => handlePlanSelection(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-focus"
                >
                  <option value="Enterprise Tier 1">Enterprise Tier 1 (120 COBOL/BMS)</option>
                  <option value="Enterprise Tier 2">Enterprise Tier 2 (350 COBOL/Batch)</option>
                  <option value="Professional">Professional (50 Screens)</option>
                  <option value="Starter Pilot">Starter Pilot (20 Screens)</option>
                </select>
              </div>

              <div>
                <NumericInput
                  label="Base Price (VND) *"
                  integer
                  min={1000000}
                  required
                  validateOnBlur
                  formatThousandsOnBlur
                  value={createBasePrice}
                  onValueChange={setCreateBasePrice}
                  className="text-xs p-2.5 rounded-xl border-[#DCE3EC] font-mono"
                />
              </div>
            </div>

            {/* Project Scope Description */}
            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">Project Modernization Scope</label>
              <input
                type="text"
                value={createScope}
                onChange={(e) => setCreateScope(e.target.value)}
                placeholder="Scope details (screen counts, batch programs, target language)..."
                className="w-full text-xs p-2.5 rounded-xl border border-[#DCE3EC] focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </div>

            {/* Discount Percentage Pills & Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#17263A]">Requested Discount (%) *</label>
                <span className="font-mono font-bold text-xs text-[#244A70]">{createDiscountPercent === '' ? '—' : `${createDiscountPercent}%`}</span>
              </div>
              <div className="flex items-center gap-2 mb-2">
                {[10, 15, 20, 25, 30].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setCreateDiscountPercent(pct)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      createDiscountPercent === pct
                        ? 'bg-primary text-white border-[#244A70]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <NumericInput
                allowDecimal
                min={1}
                max={99}
                required
                validateOnBlur
                value={createDiscountPercent}
                onValueChange={setCreateDiscountPercent}
                className="text-xs p-2 rounded-xl border-[#DCE3EC] font-mono"
              />
            </div>

            {/* Price Preview Summary (flat divider, no nested card) */}
            <div className="pt-3 border-t border-slate-200 space-y-1.5 font-mono text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Baseline Price:</span>
                <span>{typeof createBasePrice === 'number' ? formatVnd(createBasePrice) : '—'}</span>
              </div>
              <div className="flex justify-between text-amber-700 font-semibold">
                <span>Discount ({createDiscountPercent === '' ? '—' : createDiscountPercent}%):</span>
                <span>{typeof createBasePrice === 'number' && typeof createDiscountPercent === 'number' ? `-${formatVnd(Math.round(createBasePrice * (createDiscountPercent / 100)))}` : '—'}</span>
              </div>
              <div className="flex justify-between text-[#17263A] font-bold border-t border-slate-200 pt-1.5">
                <span>Proposed Client Fee:</span>
                <span className="text-emerald-700 font-extrabold">{typeof createBasePrice === 'number' && typeof createDiscountPercent === 'number' ? formatVnd(Math.round(createBasePrice * (1 - createDiscountPercent / 100))) : '—'}</span>
              </div>
            </div>

            {/* Threshold Notice Callout */}
            <div className={`border-l-2 pl-3 py-1 text-xs leading-relaxed ${
              typeof createDiscountPercent === 'number' && createDiscountPercent > MANAGER_LIMIT
                ? 'border-purple-500 text-purple-900'
                : typeof createDiscountPercent === 'number' && createDiscountPercent >= 15
                ? 'border-amber-500 text-amber-900'
                : 'border-blue-500 text-blue-900'
            }`}>
              {typeof createDiscountPercent === 'number' && createDiscountPercent > MANAGER_LIMIT ? (
                <span><strong>Requires Executive VP Approval:</strong> Discounts above {MANAGER_LIMIT}% exceed Sales Manager authority and will route into the VP Review Queue.</span>
              ) : typeof createDiscountPercent === 'number' && createDiscountPercent >= 15 ? (
                <span><strong>Requires Sales Manager Review:</strong> Discounts from 15% to {MANAGER_LIMIT}% will be routed directly to the Manager Approval queue.</span>
              ) : (
                <span><strong>Standard Representative Authority:</strong> Discounts under 15% will be automatically authorized upon submission.</span>
              )}
            </div>

            {/* Justification Rationale */}
            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">
                Commercial Justification / Rationale {typeof createDiscountPercent === 'number' && createDiscountPercent >= 15 ? '*' : '(Optional)'}
              </label>
              <textarea
                rows={2}
                required={typeof createDiscountPercent === 'number' && createDiscountPercent >= 15}
                value={createDiscountReason}
                onChange={(e) => setCreateDiscountReason(e.target.value)}
                placeholder="e.g. Upfront 3-year multi-phase core banking modernization agreement with 100+ program commitment."
                className="w-full text-xs p-2.5 rounded-xl border border-[#DCE3EC] focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCreateModal(false)} disabled={createLoading}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={createLoading}
                className="bg-primary hover:bg-primary-hover text-white"
              >
                {createLoading ? 'Submitting Request...' : 'Submit Discount Request'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default DiscountApprovalPage;
