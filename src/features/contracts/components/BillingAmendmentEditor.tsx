import { useState } from 'react';
import { apiClient } from '@/services/api/apiClient';
import { NumericInput, validateNumericDraft, type NumericDraft } from '@/shared/ui';
import type { BillingOverview } from './ContractBillingPanel';
import { PaymentScheduleBuilder, schedulePayload, type ContractTerm, type Mode, type ScheduleDraft, type StageDraft } from './PaymentScheduleBuilder';

export function BillingAmendmentEditor({ overview, contractId, refresh, term }: {
  overview: BillingOverview; contractId: string; refresh: () => Promise<void>; term: ContractTerm;
}) {
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [totalVnd, setTotalVnd] = useState<NumericDraft>(overview.totalVnd);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const base = `/enterprise-contracts/${encodeURIComponent(contractId)}/billing/amendments`;
  const begin = () => {
    const percentage = overview.stages.every(stage => stage.basisPoints !== undefined);
    setTotalVnd(overview.totalVnd);
    setDraft({
      mode: overview.mode as Mode, basis: percentage ? 'PERCENT' : 'AMOUNT', graceDays: overview.graceDays,
      restrictions: overview.restrictedActions, reminders: overview.reminderDays.join(', '),
      stages: overview.stages.map(stage => ({
        id: crypto.randomUUID(), name: stage.name, description: stage.description,
        value: String(percentage ? (stage.basisPoints ?? 0) / 100 : stage.amountVnd), trigger: stage.trigger as StageDraft['trigger'],
        days: stage.days, paymentDate: stage.paymentDate ?? '', milestone: stage.milestone ?? 1,
        activation: overview.activationStages.includes(stage.sequence), delivery: overview.deliveryStages.includes(stage.sequence),
      })),
    });
  };
  const send = async (action: 'PROPOSE' | 'APPROVE') => {
    setBusy(true);
    setError('');
    try {
      if (action === 'PROPOSE' && draft) {
        const totalErr = validateNumericDraft(totalVnd, { required: true, min: 1, integer: true, label: 'Revised total (VND)' });
        if (totalErr || typeof totalVnd !== 'number') {
          setError(totalErr || 'Enter a valid revised total.');
          setBusy(false);
          return;
        }
        await apiClient.post(base, { action, reason, totalVnd, terms: schedulePayload(draft, totalVnd, term) });
        setDraft(null);
      } else {
        await apiClient.post(base, { action, amendmentId: overview.pendingAmendment?.id });
      }
      await refresh();
    } catch (error) { setError(error instanceof Error ? error.message : 'The amendment could not be saved.'); }
    finally { setBusy(false); }
  };
  if (!overview.canPropose && !overview.canReview) return null;
  return <div className="space-y-2 rounded border border-slate-200 p-3 text-sm">
    <h4 className="font-semibold">Payment amendments</h4>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {overview.pendingAmendment ? <>
      <p>Version {overview.pendingAmendment.version} · {overview.pendingAmendment.status} · {overview.pendingAmendment.reason}</p>
      <p>{overview.pendingAmendment.terms.totalVnd.toLocaleString()} VND · Grace {overview.pendingAmendment.terms.graceDays} days</p>
      {overview.canReview && overview.pendingAmendment.status === 'PROPOSED' &&
        <button type="button" disabled={busy} className="font-semibold text-link" onClick={() => { void send('APPROVE'); }}>Approve for customer acceptance</button>}
    </> : overview.canPropose && !draft &&
      <button type="button" className="font-semibold text-link" onClick={begin}>Propose a schedule amendment</button>}
    {draft && <div className="space-y-3">
      <p>Keep issued and activation stages unchanged.</p>
      <div className="max-w-xs">
        <NumericInput
          label="Revised total (VND)"
          value={totalVnd}
          onValueChange={setTotalVnd}
          integer
          min={1}
          required
          validateOnBlur
          formatThousandsOnBlur
          className="rounded border-slate-300 p-1.5 text-sm"
        />
      </div>
      <label className="block">Reason<input className="ml-2 rounded border border-slate-300 p-1" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <PaymentScheduleBuilder draft={draft} onChange={setDraft} totalVnd={typeof totalVnd === 'number' ? totalVnd : 0} milestones={overview.milestones} term={term} />
      <button type="button" disabled={busy || !reason.trim()} className="mr-3 font-semibold text-link" onClick={() => { void send('PROPOSE'); }}>Submit proposal</button>
      <button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
    </div>}
  </div>;
}
