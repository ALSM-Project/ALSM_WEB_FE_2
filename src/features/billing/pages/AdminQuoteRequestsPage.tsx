import { ScheduleCustomerConsultationModal, CustomerMeetingInfo } from '../components/ScheduleCustomerConsultationModal';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  User,
  Video,
} from 'lucide-react';
import { Card, PageHeader, Badge, Button, toast, confirmDialog, promptDialog } from '@/shared/ui';
import { ExternalLink } from 'lucide-react';
import { quoteApi } from '../api/quote.api';
import type { QuoteRequest, QuoteStatus } from '../types/quote';

const isForbiddenError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'response' in error &&
  (error as { response?: { status?: number } }).response?.status === 403;

export const AdminQuoteRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedStatus, setSelectedStatus] = useState<QuoteStatus | ''>('');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [selectedQuoteForMeeting, setSelectedQuoteForMeeting] = useState<QuoteRequest | null>(null);
  const [customerMeetings, setCustomerMeetings] = useState<Record<string, CustomerMeetingInfo>>(() => {
    try {
      const raw = localStorage.getItem('alsm_customer_quote_meetings');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const handleMeetingScheduled = (meeting: CustomerMeetingInfo) => {
    setCustomerMeetings((prev) => {
      const next = { ...prev, [meeting.quoteId]: meeting };
      try {
        localStorage.setItem('alsm_customer_quote_meetings', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    const targetQuote = allItems.find((q) => q.id === meeting.quoteId);
    if (targetQuote && targetQuote.status === 'PENDING') {
      updateMutation.mutate({
        id: targetQuote.id,
        status: 'CONTACTED',
        reason: `Customer consultation scheduled for ${new Date(meeting.scheduledAt).toLocaleDateString()} via Google Meet.`,
      });
    }

    setActionSuccessMessage(`Customer consultation scheduled for ${targetQuote?.companyName || 'customer'} via Google Meet!`);
    setTimeout(() => setActionSuccessMessage(null), 6000);
  };

  // Fetch list of quote requests
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['billing', 'quote-requests', selectedStatus, cursor],
    queryFn: () => quoteApi.listQuoteRequests({ status: selectedStatus, cursor, limit: 10 }),
    staleTime: 1000 * 30, // 30 seconds
    retry: (failureCount, queryError) => !isForbiddenError(queryError) && failureCount < 2,
  });

  // Mutation to update quote status
  const updateMutation = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: 'CONTACTED' | 'APPROVED' | 'SUSPENDED' | 'REJECTED'; reason?: string }) =>
      quoteApi.updateQuoteStatus(id, status, reason),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['billing', 'quote-requests'] });
      const statusLabel: Record<QuoteStatus, string> = {
        CONTACTED: 'Marked as Contacted',
        APPROVED: 'Approved and Enterprise activated',
        SUSPENDED: 'Enterprise access suspended',
        REJECTED: 'Rejected',
        PENDING: 'Pending review',
        CLOSED: 'Closed',
      };
      setActionSuccessMessage(`Successfully updated request ${updated.id} to ${statusLabel[updated.status]}!`);
      setTimeout(() => setActionSuccessMessage(null), 5000);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update quote request status';
      toast.error(`Error: ${msg}`, { title: 'Update Failed' });
    },
  });

  const appealMutation = useMutation({
    mutationFn: ({ id, decision, response }: { id: string; decision: 'APPROVED' | 'DECLINED'; response?: string }) =>
      quoteApi.resolveAppeal(id, decision, response),
    onSuccess: (updated, variables) => {
      queryClient.invalidateQueries({ queryKey: ['billing', 'quote-requests'] });
      setActionSuccessMessage(variables.decision === 'APPROVED'
        ? `Appeal approved; Enterprise restored for ${updated.companyName}.`
        : `Appeal declined; ${updated.companyName} remains suspended.`);
      setTimeout(() => setActionSuccessMessage(null), 5000);
    },
    onError: (err: any) => toast.error(`Error: ${err?.response?.data?.message || err?.message || 'Failed to resolve appeal'}`, { title: 'Appeal Error' }),
  });

  const allItems: QuoteRequest[] = data?.items || [];
  const filteredItems = allItems.filter((item) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      item.companyName?.toLowerCase().includes(term) ||
      item.fullName?.toLowerCase().includes(term) ||
      item.email?.toLowerCase().includes(term) ||
      item.id?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* ── Subnavigation Header ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <PageHeader
            title="Quote Requests"
          />
        </div>
        <div className="flex items-center gap-2">
          
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/admin/billing/usage')}
            className="text-xs"
          >
            View Service Usage
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* ── Action feedback alert ───────────────────────────────────────────── */}
      {actionSuccessMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-xl flex items-center justify-between shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{actionSuccessMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccessMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 text-xs font-bold px-2 py-0.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Filter Tabs & Search Bar ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Status Tabs */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold text-slate-600">
          <button
            type="button"
            onClick={() => { setSelectedStatus(''); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              selectedStatus === '' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            All Requests
          </button>
          <button
            type="button"
            onClick={() => { setSelectedStatus('PENDING'); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              selectedStatus === 'PENDING' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            <span>Pending Review</span>
            {selectedStatus === 'PENDING' && allItems.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                {allItems.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => { setSelectedStatus('CONTACTED'); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              selectedStatus === 'CONTACTED' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Contacted
          </button>
          <button
            type="button"
            onClick={() => { setSelectedStatus('APPROVED'); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              selectedStatus === 'APPROVED' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Approved
          </button>
          <button
            type="button"
            onClick={() => { setSelectedStatus('REJECTED'); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              selectedStatus === 'REJECTED' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Rejected
          </button>
          <button
            type="button"
            onClick={() => { setSelectedStatus('SUSPENDED'); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              selectedStatus === 'SUSPENDED' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Suspended
          </button>
          <button
            type="button"
            onClick={() => { setSelectedStatus('CLOSED'); setCursor(undefined); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              selectedStatus === 'CLOSED' ? 'bg-white text-[#17263A] shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Closed
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search company, email, ID..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#244A70]"
          />
        </div>
      </div>

      {/* ── Requests List / Table ───────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <Card variant="default" padding="lg">
          <div role="alert" className="flex items-center justify-between gap-3 text-rose-600">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold">
                {isForbiddenError(error) ? 'Access denied' : 'Failed to load quote requests'}
              </p>
              <p className="text-xs text-rose-500 mt-0.5">
                {isForbiddenError(error)
                  ? 'Your account does not have permission to manage Enterprise quote requests. Contact an administrator if you need access.'
                  : 'The quote requests could not be loaded. Check your connection and try again.'}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? 'Retrying…' : 'Try again'}
            </Button>
          </div>
        </Card>
      ) : filteredItems.length === 0 ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center py-12 text-[#8491A3]">
            <Building2 className="w-10 h-10 mb-2 opacity-30" />
            <p className="text-sm font-semibold text-[#17263A]">No quote requests found</p>
            <p className="text-xs mt-0.5">
              {searchTerm ? 'Try adjusting your search criteria.' : 'Enterprise quote requests submitted by customers will appear here.'}
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((req) => {
            const isPending = req.status === 'PENDING';
            const isContacted = req.status === 'CONTACTED';
            const isClosed = req.status === 'CLOSED';
            const isApproved = req.status === 'APPROVED';
            const isSuspended = req.status === 'SUSPENDED';
            const isRejected = req.status === 'REJECTED';

            return (
              <Card
                key={req.id}
                variant="default"
                padding="md"
                className={`transition-all ${
                  isPending ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Company & Contact details */}
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-[#17263A] flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#244A70]" />
                        {req.companyName || 'Unknown Company'}
                      </span>

                      {/* Status badge */}
                      {isPending && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          PENDING REVIEW
                        </span>
                      )}
                      {isContacted && (
                        <Badge variant="primary">
                          <span className="flex items-center gap-1">
                            <PhoneCall className="w-3 h-3" />
                            CONTACTED
                          </span>
                        </Badge>
                      )}
                      {isClosed && (
                        <Badge variant="secondary">
                          CLOSED
                        </Badge>
                      )}
                      {isApproved && <Badge variant="success">APPROVED · ENTERPRISE ACTIVE</Badge>}
                      {isSuspended && <Badge variant="danger">SUSPENDED</Badge>}
                      {isRejected && <Badge variant="secondary">REJECTED</Badge>}

                      {req.currentPlanTier && (
                        <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                          Plan when requested: {req.currentPlanTier}
                        </span>
                      )}
                    </div>

                    {/* Metadata items */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-1 gap-x-4 text-xs text-[#8491A3]">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-800">{req.fullName}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <a href={`mailto:${req.email}`} className="text-[#244A70] hover:underline">
                          {req.email}
                        </a>
                      </div>
                      {req.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{req.phone}</span>
                        </div>
                      )}
                    </div>

                    {/* Message / Details if present */}
                    {req.message && (
                      <div className="mt-2 text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-100 flex items-start gap-2">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span className="italic">{req.message}</span>
                      </div>
                    )}
                    {req.statusReason && (
                      <div className="mt-2 text-xs text-rose-700 bg-rose-50 rounded-lg p-2.5 border border-rose-100">
                        <strong>Status reason:</strong> {req.statusReason}
                      </div>
                    )}
                    {req.appealMessage && (
                      <div className={`mt-2 text-xs rounded-lg p-2.5 border flex items-start gap-2 ${req.appealStatus === 'PENDING' ? 'text-amber-900 bg-amber-50 border-amber-200' : 'text-slate-600 bg-slate-50 border-slate-100'}`}>
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span><strong>Customer appeal {req.appealStatus?.toLowerCase()}:</strong> {req.appealMessage}{req.appealResponse && <><br /><strong>Admin response:</strong> {req.appealResponse}</>}</span>
                      </div>
                    )}

{customerMeetings[req.id] && (
                      <div className="mt-2.5 p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-lg flex items-center justify-between text-xs text-emerald-950 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Video className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div>
                            <span className="font-bold text-emerald-900">Customer Consultation Scheduled: </span>
                            <span className="font-semibold text-slate-800">
                              {new Date(customerMeetings[req.id].scheduledAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} ({customerMeetings[req.id].durationMinutes}m)
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={customerMeetings[req.id].meetingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Join Google Meet
                          </a>
                          <button
                            type="button"
                            onClick={() => setSelectedQuoteForMeeting(req)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Reschedule
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-4 text-[11px] text-slate-400 pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Submitted: {new Date(req.createdAt).toLocaleString()}
                      </span>
                      <span>ID: <code className="font-mono text-slate-600">{req.id}</code></span>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-row lg:flex-col items-end justify-end gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                    {(isPending || isContacted) && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedQuoteForMeeting(req)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#244A70] hover:bg-[#1B3856] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5" />
                          {customerMeetings[req.id] ? 'Reschedule Meeting' : 'Schedule Google Meet'}
                        </button>
                        {isPending && (
                        <button
                          type="button"
                          disabled={updateMutation.isPending}
                          onClick={() => updateMutation.mutate({ id: req.id, status: 'CONTACTED' })}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#244A70] hover:bg-[#1B3856] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Mark as Contacted
                        </button>
                        )}
                        <button
                          type="button"
                          disabled={updateMutation.isPending}
                          onClick={async () => {
                            const ok = await confirmDialog({
                              title: 'Approve Enterprise Upgrade',
                              description: `Approve the Enterprise upgrade for ${req.companyName}?`,
                              confirmLabel: 'Approve & Activate',
                              variant: 'primary',
                            });
                            if (ok) {
                              updateMutation.mutate({ id: req.id, status: 'APPROVED' });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Approve & Activate Enterprise
                        </button>
                        <button
                          type="button"
                          disabled={updateMutation.isPending}
                          onClick={async () => {
                            const ok = await confirmDialog({
                              title: 'Reject Quote Request',
                              description: `Reject quote request for ${req.companyName}?`,
                              confirmLabel: 'Reject Request',
                              variant: 'danger',
                            });
                            if (ok) {
                              updateMutation.mutate({ id: req.id, status: 'REJECTED' });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors disabled:opacity-50"
                        >
                          Reject Request
                        </button>
                      </>
                    )}

                    {isClosed && (
                      <div className="text-xs text-slate-400 font-medium italic flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                        Request finalized
                      </div>
                    )}
                    {isApproved && (
                      <button
                        type="button"
                        disabled={updateMutation.isPending}
                        onClick={async () => {
                          const reason = await promptDialog({
                            title: 'Suspend Enterprise Access',
                            description: `Enter the policy violation reason for suspending ${req.companyName}:`,
                            label: 'Suspension Reason',
                            placeholder: 'Policy violation or billing issue...',
                            confirmLabel: 'Suspend Enterprise',
                            required: true,
                            requiredMessage: 'A suspension reason is required.',
                          });
                          if (reason?.trim()) updateMutation.mutate({ id: req.id, status: 'SUSPENDED', reason: reason.trim() });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
                      >
                        Suspend Enterprise
                      </button>
                    )}
                    {isSuspended && (
                      <>
                      {req.appealStatus === 'PENDING' && <>
                      <button
                        type="button"
                        disabled={appealMutation.isPending || updateMutation.isPending}
                        onClick={() => appealMutation.mutate({ id: req.id, decision: 'APPROVED' })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#244A70] hover:bg-[#1B3856] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                      >Approve Appeal & Restore</button>
                      <button
                        type="button"
                        disabled={appealMutation.isPending || updateMutation.isPending}
                        onClick={async () => {
                          const response = await promptDialog({
                            title: 'Decline Appeal',
                            label: 'Optional response to the customer',
                            placeholder: 'Enter an optional explanation...',
                            confirmLabel: 'Decline Appeal',
                          });
                          if (response !== null) {
                            appealMutation.mutate({ id: req.id, decision: 'DECLINED', response: response.trim() || undefined });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold disabled:opacity-50"
                      >Decline Appeal</button>
                      </>}
                      {req.appealStatus !== 'PENDING' && <button
                        type="button"
                        disabled={updateMutation.isPending}
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: 'Restore Enterprise Access',
                            description: `Restore Enterprise access for ${req.companyName}?`,
                            confirmLabel: 'Restore Enterprise',
                            variant: 'primary',
                          });
                          if (ok) {
                            updateMutation.mutate({ id: req.id, status: 'APPROVED' });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#244A70] hover:bg-[#1B3856] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                      >
                        Restore Enterprise
                      </button>}
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {(data?.pagination?.hasPreviousPage || data?.pagination?.hasNextPage) && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing {filteredItems.length} request(s)</span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!data?.pagination?.hasPreviousPage || !data?.pagination?.previousCursor || isFetching}
              onClick={() => data?.pagination?.previousCursor && setCursor(data.pagination.previousCursor)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!data?.pagination?.hasNextPage || !data?.pagination?.nextCursor || isFetching}
              onClick={() => data?.pagination?.nextCursor && setCursor(data.pagination.nextCursor)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
      <ScheduleCustomerConsultationModal
        isOpen={Boolean(selectedQuoteForMeeting)}
        quote={selectedQuoteForMeeting}
        onClose={() => setSelectedQuoteForMeeting(null)}
        onScheduled={handleMeetingScheduled}
      />
    </div>
  );
};

export default AdminQuoteRequestsPage;
