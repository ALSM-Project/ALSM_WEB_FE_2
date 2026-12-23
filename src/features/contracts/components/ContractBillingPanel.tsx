import { NativeSelect } from '@/shared/ui/NativeSelect';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { apiClient } from '@/services/api/apiClient';

type Stage = { sequence: number; name: string; description: string; amountVnd: number; basisPoints?: number; balanceVnd: number;
  paidVnd: number; status: number; invoiceId?: string; dueAt?: string; trigger: string; days: number; paymentDate?: string; milestone?: number };
type Milestone = { sequence: number; title: string; status: string; projectId?: string; evidence?: string; revisionReason?: string; acceptanceCriteria?: string[] };
export type BillingOverview = {
  mode: string; version: number; legacy: boolean; totalVnd: number; paidVnd: number; outstandingVnd: number; currentlyDueVnd: number;
  overdueVnd: number; graceDays: number; stages: Stage[]; milestones: Milestone[]; accessStatus: string; paymentStatus: string; completedAt?: string;
  activationStages: number[]; deliveryStages: number[]; restrictedActions: string[]; reminderDays: number[];
  projects: { _id: string; name: string }[]; canManage: boolean; canApproveMilestone: boolean; canAccept: boolean;
  canPropose: boolean; canReview: boolean; canAcceptAmendment: boolean;
  amendments: { version: number; reason: string; sha256: string }[];
  pendingAmendment?: { id: string; sha256: string; reason: string; status: string; version: number;
    terms: { totalVnd: number; graceDays: number; stages: Stage[] } };
};
type PaymentRequest = { invoiceNumber: string; remainingVnd: number; status: string; paidVnd: number;
  payment: null | { status: string; bankName?: string; accountName?: string; accountNumber?: string; referenceCode?: string; qrDataUrl?: string } };
type Entry = { _id: string; providerId: string; receivedAt: string; allocatedVnd: number; status: string; reference?: string; invoiceNumber?: string; stageName?: string };

const money = (value = 0) => `${value.toLocaleString('en-US')} VND`;
const label = (value: string) => value.toLowerCase().replace(/_/g, ' ').replace(/^[a-z]/, letter => letter.toUpperCase());
const statusText = ['Scheduled', 'Pending condition', 'Due', 'Partially paid', 'Paid', 'Overdue', 'Cancelled'];
const button = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#244A70] disabled:opacity-50';

export function ContractBillingPanel({ contractId, after }: {
  contractId: string;
  after?: (overview: BillingOverview, refresh: () => Promise<void>) => ReactNode;
}) {
  const base = `/enterprise-contracts/${encodeURIComponent(contractId)}/billing`;
  const [overview, setOverview] = useState<BillingOverview | null>(null);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState<PaymentRequest | null>(null);
  const [history, setHistory] = useState<Entry[] | null>(null);
  const [selectedProject, setSelectedProject] = useState('');
  const [decision, setDecision] = useState<{ sequence: number; action: string; projectId?: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAmendment, setConfirmAmendment] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const result = await apiClient.get<BillingOverview>(base);
      setOverview(result);
    } catch {
      setError('Payment information is unavailable or you do not have access.');
    }
  }, [base]);
  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [refresh]);
  const submit = async () => {
    if (!decision || busy) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.post(`${base}/milestones/${decision.sequence}`, { action: decision.action, reason,
        projectId: decision.projectId || selectedProject || overview?.projects[0]?._id });
      setDecision(null);
      setReason('');
      await refresh();
    } catch {
      setError('The milestone could not be updated. Check the project assignment, permissions and current state.');
    } finally { setBusy(false); }
  };
  const loadPayment = async (invoiceId: string) => {
    setError('');
    setPayment(null);
    try { setPayment(await apiClient.get<PaymentRequest>(`${base}/invoices/${invoiceId}`)); }
    catch { setError('Payment request is unavailable.'); }
  };
  const loadHistory = async () => {
    setError('');
    try { setHistory(await apiClient.get<Entry[]>(`${base}/history`)); }
    catch { setError('Payment history is unavailable.'); }
  };
  const acceptAmendment = async () => {
    if (!overview?.pendingAmendment || busy) return;
    const proposal = overview.pendingAmendment;
    setBusy(true);
    setError('');
    try {
      await apiClient.post(`${base}/amendments`, { action: 'ACCEPT', amendmentId: proposal.id, sha256: proposal.sha256, accepted: true });
      setConfirmAmendment(false);
      await refresh();
    } catch { setError('The amendment could not be accepted. Refresh the approved terms and check your access.'); }
    finally { setBusy(false); }
  };
  if (!overview) return <p role={error ? 'alert' : 'status'} className="text-sm text-slate-600">{error || 'Loading payment schedule…'}</p>;
  if (overview.legacy) return null;
  return <section aria-label="Contract payment schedule" className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">Payment schedule</h3>
      <span className="text-sm text-slate-600">{label(overview.mode)} · {label(overview.paymentStatus)} · v{overview.version}</span>
    </div>
    <dl className="grid grid-cols-2 gap-3 text-sm">
      {([['Contract value', overview.totalVnd], ['Collected', overview.paidVnd], ['Outstanding', overview.outstandingVnd],
        ['Payable now', overview.currentlyDueVnd], ['Overdue', overview.overdueVnd]] as const).map(([title, value]) =>
        <div key={title}><dt className="text-slate-600">{title}</dt><dd className="font-semibold">{money(value)}</dd></div>)}
    </dl>
    <p className="text-sm">Service access: <strong>{label(overview.accessStatus)}</strong> · Grace period: {overview.graceDays} days</p>
    {overview.completedAt && <p className="text-sm">Contract obligations completed on {new Date(overview.completedAt).toLocaleDateString()}.</p>}
    {overview.accessStatus === 'RESTRICTED' && <p className="text-sm text-amber-800">Restricted: {overview.restrictedActions.map(label).join(', ')}</p>}
    {overview.deliveryStages.length > 0 && <p className="text-sm">New deliverable release requires payment of stages {overview.deliveryStages.join(', ')}.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <ol aria-label="Payment stages" className="space-y-3">{overview.stages.map(stage => <li key={stage.sequence} className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><p className="font-semibold text-slate-900">{stage.sequence}. {stage.name}</p>{stage.description && <p className="text-xs text-slate-600">{stage.description}</p>}</div>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{statusText[stage.status]}</span>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div><dt className="text-slate-600">Amount</dt><dd className="font-semibold text-slate-900">{money(stage.amountVnd)}</dd></div>
        <div><dt className="text-slate-600">Paid</dt><dd className="font-semibold text-slate-900">{money(stage.paidVnd)}</dd></div>
        <div><dt className="text-slate-600">Balance</dt><dd className="font-semibold text-slate-900">{money(stage.balanceVnd)}</dd></div>
      </dl>
      <p className="text-xs text-slate-600">{label(stage.trigger)}{(stage.dueAt || stage.paymentDate) && <> · {stage.dueAt ? new Date(stage.dueAt).toLocaleString() : stage.paymentDate}</>}</p>
      {stage.invoiceId && <button type="button" className={`${button} w-full`} onClick={() => { void loadPayment(stage.invoiceId!); }}>{stage.balanceVnd > 0 ? 'Payment details' : 'View receipt'}</button>}
    </li>)}</ol>
    {payment && <div className="space-y-2 rounded border border-slate-200 p-3 text-sm">
      <p className="font-semibold">{payment.invoiceNumber} · {label(payment.status)}</p>
      <p>Remaining balance {money(payment.remainingVnd)}</p>
      {payment.payment?.status === 'READY' ? <>
        <p>{payment.payment.bankName} · {payment.payment.accountNumber} · {payment.payment.accountName}</p>
        <p>Transfer reference <strong className="font-mono">{payment.payment.referenceCode}</strong></p>
        {payment.payment.qrDataUrl && <img src={payment.payment.qrDataUrl} alt="Bank transfer QR code" className="h-40 w-40" />}
        <p>Payment is confirmed after bank reconciliation.</p>
      </> : payment.remainingVnd > 0 && <p>Bank payment instructions are currently unavailable.</p>}
    </div>}
    <button className={button} type="button" onClick={() => { void loadHistory(); }}>Payment history</button>
    {history && (history.length ? <ul className="space-y-1 text-sm">{history.map(entry => <li key={entry._id}>
      {[entry.invoiceNumber, entry.stageName, entry.reference || entry.providerId, money(entry.allocatedVnd),
        new Date(entry.receivedAt).toLocaleString(), label(entry.status)].filter(Boolean).join(' · ')}
    </li>)}</ul> : <p className="text-sm text-slate-600">No confirmed transactions.</p>)}
    {overview.milestones.length > 0 && <div className="space-y-2">
      <h4 className="font-semibold">Project milestones</h4>
      {(overview.canManage || overview.canApproveMilestone) && overview.projects.length > 0 && <label className="block text-sm">Project
        <NativeSelect variant="compact" wrapperClassName="ml-2" value={selectedProject || overview.projects[0]._id} onChange={event => setSelectedProject(event.target.value)}>
          {overview.projects.map(project => <option key={project._id} value={project._id}>{project.name}</option>)}
        </NativeSelect></label>}
      {overview.milestones.map(milestone => {
        const actions = [
          ...((overview.canManage && ['PENDING', 'REVISION_REQUESTED'].includes(milestone.status)) ? ['START'] : []),
          ...(overview.canManage && milestone.status === 'IN_PROGRESS' ? ['SUBMIT'] : []),
          ...(overview.canApproveMilestone && milestone.status === 'SUBMITTED' ? ['APPROVE', 'INTERNAL_REVISION'] : []),
          ...(overview.canApproveMilestone && milestone.status === 'INTERNAL_APPROVED' ? ['REQUEST_ACCEPTANCE'] : []),
          ...(overview.canAccept && milestone.status === 'AWAITING_ACCEPTANCE' ? ['ACCEPT', 'REQUEST_REVISION'] : []),
        ];
        return <div className="space-y-2 border-t border-slate-100 pt-2 text-sm" key={milestone.sequence}>
          <p><strong>{milestone.title}</strong> · {label(milestone.status)}</p>
          {milestone.acceptanceCriteria?.length ? <p>Acceptance criteria: {milestone.acceptanceCriteria.join(', ')}</p> : null}
          {milestone.evidence && <p className="whitespace-pre-wrap">Evidence: {milestone.evidence}</p>}
          {milestone.revisionReason && <p>Revision requested: {milestone.revisionReason}</p>}
          <div className="flex gap-2">{actions.map(action => <button key={action} className={button} type="button"
            onClick={() => { setReason(''); setDecision({ sequence: milestone.sequence, action, projectId: milestone.projectId }); }}>{label(action)}</button>)}</div>
        </div>;
      })}
    </div>}
    {decision && <div role="dialog" aria-label="Confirm milestone action" className="space-y-2 rounded border border-slate-300 p-3 text-sm">
      <p>{label(decision.action)} milestone {decision.sequence}?</p>
      {['SUBMIT', 'REQUEST_REVISION', 'INTERNAL_REVISION'].includes(decision.action) && <label className="block">Evidence or reason
        <textarea maxLength={500} className="block w-full rounded border border-slate-300 p-2" value={reason} onChange={event => setReason(event.target.value)} /></label>}
      <button type="button" className={button} disabled={busy} onClick={() => { void submit(); }}>Confirm</button>
      <button type="button" className={`${button} ml-2`} onClick={() => setDecision(null)}>Cancel</button>
    </div>}
    {overview.amendments.length > 0 && <ul className="text-sm">{overview.amendments.map(item =>
      <li key={item.version}>Amendment v{item.version} · {item.reason}</li>)}</ul>}
    {overview.pendingAmendment?.status === 'APPROVED' && overview.canAcceptAmendment && <div className="space-y-2 rounded border border-slate-200 p-3 text-sm">
      <p className="font-semibold">Approved amendment v{overview.pendingAmendment.version}</p>
      <p>{overview.pendingAmendment.reason} · {money(overview.pendingAmendment.terms.totalVnd)} · Grace {overview.pendingAmendment.terms.graceDays} days</p>
      <ul>{overview.pendingAmendment.terms.stages.map(stage => <li key={stage.sequence}>{stage.name} · {money(stage.amountVnd)} · {label(stage.trigger)} · {stage.paymentDate ?? `${stage.days} days after condition`}</li>)}</ul>
      <label className="block"><input type="checkbox" checked={confirmAmendment} onChange={event => setConfirmAmendment(event.target.checked)} /> I accept this version of the payment terms.</label>
      <button type="button" className={button} disabled={busy || !confirmAmendment} onClick={() => { void acceptAmendment(); }}>Accept amendment</button>
    </div>}
    {after?.(overview, refresh)}
  </section>;
}
