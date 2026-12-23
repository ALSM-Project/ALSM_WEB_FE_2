import { NativeSelect } from '@/shared/ui/NativeSelect';
import { useId, useState } from 'react';
import { formatDate } from '@/shared/utils/date';
import { NumericInput, type NumericDraft } from '@/shared/ui/NumericInput';

export type Mode = 'ONE_TIME' | 'INSTALLMENT' | 'MILESTONE';
type Trigger = 'SIGNED' | 'FIXED_DATE';
export interface StageDraft {
  id: string;
  name: string;
  description: string;
  value: string;
  trigger: Trigger;
  days: NumericDraft;
  paymentDate: string;
  milestone: number;
  activation: boolean;
  delivery: boolean;
}
export interface ScheduleDraft {
  mode: Mode;
  basis: 'PERCENT' | 'AMOUNT';
  stages: StageDraft[];
  graceDays: NumericDraft;
  reminders: string;
  restrictions: string[];
}

export interface ContractTerm {
  effectiveDate: string;
  endDate: string;
}

function hasValidTerm({ effectiveDate, endDate }: ContractTerm) {
  return Boolean(effectiveDate && endDate && effectiveDate <= endDate);
}

function isInContractTerm(date: string, { effectiveDate, endDate }: ContractTerm) {
  return date >= effectiveDate && date <= endDate;
}

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function previousFixedStage(stages: StageDraft[], index: number): { index: number; date: string } | null {
  for (let i = index - 1; i >= 0; i--) {
    if (stages[i].trigger === 'FIXED_DATE' && /^\d{4}-\d{2}-\d{2}$/.test(stages[i].paymentDate)) {
      return { index: i, date: stages[i].paymentDate };
    }
  }
  return null;
}

function scheduleDateError(draft: ScheduleDraft, term: ContractTerm) {
  if (!hasValidTerm(term)) return 'Set a valid start and end date in Contract Type.';
  for (let i = 0; i < draft.stages.length; i++) {
    const stage = draft.stages[i];
    if (stage.trigger !== 'FIXED_DATE') continue;
    if (!isInContractTerm(stage.paymentDate, term)) {
      return `Stage ${i + 1}: choose a due date between ${term.effectiveDate} and ${term.endDate}.`;
    }
    const prev = previousFixedStage(draft.stages, i);
    if (prev && stage.paymentDate <= prev.date) {
      return `Stage ${i + 1}: due date must be after Stage ${prev.index + 1} (${prev.date}).`;
    }
  }
  return null;
}

const STAGE_NAME_LIMIT = 120;

function stageNameError(name: string) {
  if (!name.trim()) return 'Enter a stage name.';
  return name.length > STAGE_NAME_LIMIT ? `Use no more than ${STAGE_NAME_LIMIT} characters.` : null;
}

export function emptyStage(first = false): StageDraft {
  return {
    id: crypto.randomUUID(), name: first ? 'Initial payment' : '', description: '', value: '',
    trigger: first ? 'SIGNED' : 'FIXED_DATE', days: 0, paymentDate: '', milestone: 1,
    activation: first, delivery: false,
  };
}

export function initialSchedule(): ScheduleDraft {
  return { mode: 'ONE_TIME', basis: 'PERCENT', stages: [{ ...emptyStage(true), value: '100', days: 3 }],
    graceDays: 0, reminders: '', restrictions: [] };
}

export function formatBasisPoints(bps: number): string {
  const safe = Math.max(0, Math.round(bps));
  const whole = Math.floor(safe / 100);
  const frac = safe % 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0').replace(/0+$/, '')}`;
}

export function autoFillLastStage(stages: StageDraft[], basis: 'PERCENT' | 'AMOUNT', totalVnd: number): StageDraft[] {
  if (stages.length < 2) return stages;
  const prefix = stages.slice(0, -1);
  const hasAnyInput = prefix.some(stage => stage.value.trim() !== '');
  if (!hasAnyInput) return stages;

  let lastValue = stages[stages.length - 1].value;
  if (basis === 'PERCENT') {
    const sumBps = prefix.reduce((sum, stage) => {
      const bps = toBasisPoints(stage.value.trim());
      return sum + (Number.isSafeInteger(bps) && bps >= 0 ? bps : 0);
    }, 0);
    lastValue = formatBasisPoints(Math.max(0, 10000 - sumBps));
  } else if (Number.isSafeInteger(totalVnd) && totalVnd > 0) {
    const sumVnd = prefix.reduce((sum, stage) => {
      const amount = Number(stage.value.trim());
      return sum + (Number.isSafeInteger(amount) && amount >= 0 ? amount : 0);
    }, 0);
    lastValue = String(Math.max(0, totalVnd - sumVnd));
  }

  return stages.map((stage, index) => (index === stages.length - 1 ? { ...stage, value: lastValue } : stage));
}

export function toBasisPoints(raw: string) {
  const match = raw.match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : Number.NaN;
}

export function commercialTotal(subtotal: number, discount: number, tax: number) {
  const valid = Number.isSafeInteger(subtotal) && subtotal > 0 &&
    [discount, tax].every(value => Number.isSafeInteger(toBasisPoints(String(value))) && value >= 0 && value <= 100);
  if (!valid) return Number.NaN;
  const round = (base: bigint, rate: number) => (base * BigInt(toBasisPoints(String(rate))) + 5000n) / 10000n;
  const net = BigInt(subtotal) - round(BigInt(subtotal), discount);
  return Number(net + round(net, tax));
}

export function schedulePayload(draft: ScheduleDraft, totalVnd: number, term: ContractTerm) {
  const dateError = scheduleDateError(draft, term);
  if (dateError) throw new Error(dateError);
  for (const [index, stage] of draft.stages.entries()) {
    const nameError = stageNameError(stage.name);
    if (nameError) throw new Error(`Stage ${index + 1}: ${nameError}`);
  }
  if (!Number.isSafeInteger(totalVnd) || totalVnd <= 0) throw new Error('Enter a positive whole-VND contract total.');
  const shares = draft.stages.map(stage => draft.basis === 'PERCENT' ? toBasisPoints(stage.value) : Number(stage.value));
  if (shares.some(value => !Number.isSafeInteger(value) || value <= 0) ||
    shares.reduce((sum, item) => sum + BigInt(item), 0n) !== BigInt(draft.basis === 'PERCENT' ? 10000 : totalVnd)) {
    throw new Error('Payment stages must allocate the full contract value.');
  }
  if (typeof draft.graceDays !== 'number' || !Number.isInteger(draft.graceDays) || draft.graceDays < 0) {
    throw new Error('Grace period (days) must be a whole number >= 0.');
  }
  for (const [index, stage] of draft.stages.entries()) {
    if (stage.trigger !== 'FIXED_DATE' && (typeof stage.days !== 'number' || !Number.isInteger(stage.days) || stage.days < 0)) {
      throw new Error(`Stage ${index + 1}: Days from condition must be a whole number >= 0.`);
    }
  }
  const reminderTokens = draft.reminders
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
  const reminderDays = reminderTokens.map(Number);
  if (reminderDays.some(day => !Number.isInteger(day) || day < 0 || day > 365)) {
    throw new Error('Reminder days before due date must be whole numbers between 0 and 365.');
  }
  if (new Set(reminderDays).size !== reminderDays.length) {
    throw new Error('Reminder days before due date cannot contain duplicates.');
  }
  return {
    mode: draft.mode, graceDays: draft.graceDays,
    reminderDays,
    restrictedActions: draft.restrictions,
    activationStages: draft.stages.flatMap((stage, index) => stage.activation ? [index + 1] : []),
    deliveryStages: draft.stages.flatMap((stage, index) => stage.delivery ? [index + 1] : []),
    stages: draft.stages.map((stage, index) => ({
      sequence: index + 1, name: stage.name.trim(), description: stage.description, trigger: stage.trigger,
      days: stage.trigger === 'FIXED_DATE' ? 0 : (stage.days as number),
      ...(draft.basis === 'PERCENT' ? { basisPoints: shares[index] } : { amountVnd: shares[index] }),
      ...(stage.trigger === 'FIXED_DATE' ? { paymentDate: stage.paymentDate } : {}),
    })),
  };
}

const inputClass = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const restrictionLabels = {
  PROJECT_CREATE: 'New projects', SOURCE_UPLOAD: 'New source uploads', CONVERSION_START: 'New conversions',
  BUILD_REQUEST: 'New Ready-to-Run builds', DELIVERABLE_RELEASE: 'New deliverable releases',
};
const triggerLabels: Record<Trigger, string> = { SIGNED: 'Contract signed', FIXED_DATE: 'Fixed due date' };

export function PaymentScheduleBuilder({ draft, onChange, totalVnd, milestones: _milestones, term, showErrors = false }: {
  draft: ScheduleDraft; onChange: (next: ScheduleDraft) => void; totalVnd: number; milestones?: { title: string }[]; term: ContractTerm;
  showErrors?: boolean;
}) {
  const group = useId();
  const [visitedNames, setVisitedNames] = useState<Set<string>>(() => new Set());
  const patch = (index: number, values: Partial<StageDraft>) => {
    const nextStages = draft.stages.map((stage, row) => row === index ? { ...stage, ...values } : stage);
    const updatedStages = draft.mode !== 'ONE_TIME' && 'value' in values && index < nextStages.length - 1
      ? autoFillLastStage(nextStages, draft.basis, totalVnd)
      : nextStages;
    onChange({ ...draft, stages: updatedStages });
  };
  const move = (index: number, offset: number) => {
    const stages = [...draft.stages];
    [stages[index], stages[index + offset]] = [stages[index + offset], stages[index]];
    const updatedStages = draft.mode !== 'ONE_TIME' ? autoFillLastStage(stages, draft.basis, totalVnd) : stages;
    onChange({ ...draft, stages: updatedStages });
  };
  let allocated = 0n;
  const total = Number.isSafeInteger(totalVnd) && totalVnd > 0 ? BigInt(totalVnd) : 0n;
  const shares = draft.stages.map(stage => {
    const parsed = draft.basis === 'PERCENT' ? toBasisPoints(stage.value) : Number(stage.value);
    const value = Number.isSafeInteger(parsed) && parsed > 0 ? BigInt(parsed) : 0n;
    const previous = allocated;
    allocated += value;
    return draft.basis === 'PERCENT' ? total * allocated / 10000n - total * previous / 10000n : value;
  });
  const distributed = shares.reduce((sum, share) => sum + share, 0n);
  return <section className="space-y-4 rounded-lg border border-slate-200 p-4">
    <h3 className="font-semibold text-slate-900">Payment Terms &amp; Schedule</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Payment mode<NativeSelect variant="default" wrapperClassName="block w-full" className={inputClass} value={draft.mode === 'MILESTONE' ? 'INSTALLMENT' : draft.mode} onChange={event => {
        const mode = event.target.value as Mode;
        if (mode === 'ONE_TIME') onChange({ ...initialSchedule(), graceDays: draft.graceDays, reminders: draft.reminders, restrictions: draft.restrictions });
        else if (draft.mode === 'ONE_TIME') onChange({ ...draft, mode, stages: [{ ...draft.stages[0], value: '' }, emptyStage()] });
        else onChange({ ...draft, mode });
      }}><option value="ONE_TIME">One-time payment</option><option value="INSTALLMENT">Installment payment</option></NativeSelect></label>
      <label>Allocation method<NativeSelect variant="default" wrapperClassName="block w-full" className={inputClass} value={draft.basis} disabled={draft.mode === 'ONE_TIME'} onChange={event => onChange({
        ...draft, basis: event.target.value as ScheduleDraft['basis'], stages: draft.stages.map(stage => ({ ...stage, value: '' })),
      })}><option value="PERCENT">Percentage</option><option value="AMOUNT">VND amount</option></NativeSelect></label>
    </div>
    {draft.stages.some(stage => stage.trigger === 'FIXED_DATE') && <p id={`${group}-term`} className="text-xs text-slate-600">
      {hasValidTerm(term) ? <>
        <span className="mr-2 font-semibold text-slate-700">Due date range</span>
        <time dateTime={term.effectiveDate}>{formatDate(`${term.effectiveDate}T00:00:00`)}</time>
        {' – '}
        <time dateTime={term.endDate}>{formatDate(`${term.endDate}T00:00:00`)}</time>
      </> : 'Set the contract start and end dates first.'}
    </p>}
    {draft.stages.map((stage, index) => {
      const nameError = (showErrors || visitedNames.has(stage.id)) && stageNameError(stage.name);
      const nameErrorId = `${group}-stage-name-${stage.id}`;
      return <fieldset key={stage.id} className="grid gap-2 rounded-md border border-slate-200 p-3 sm:grid-cols-3">
      <legend className="px-1 text-sm font-semibold">Stage {index + 1}</legend>
      <div>
        <label>Stage name <span aria-hidden="true">*</span>
          <input className={`${inputClass} aria-[invalid=true]:border-rose-500`} value={stage.name}
            required maxLength={STAGE_NAME_LIMIT} aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? nameErrorId : undefined}
            onBlur={() => setVisitedNames(previous => new Set(previous).add(stage.id))}
            onChange={event => patch(index, { name: event.target.value })} />
        </label>
        {nameError && <p id={nameErrorId} className="mt-1 text-xs text-rose-700">{nameError}</p>}
      </div>
      <label>{draft.basis === 'PERCENT' ? 'Percentage (%)' : 'Amount (VND)'}<input className={inputClass} inputMode="decimal" disabled={draft.mode === 'ONE_TIME'} value={stage.value} onChange={event => patch(index, { value: event.target.value })} /></label>
      <label>Payment condition<NativeSelect variant="default" wrapperClassName="block w-full" className={inputClass} value={stage.trigger} onChange={event => {
        const trigger = event.target.value as Trigger;
        patch(index, { trigger, activation: trigger === 'SIGNED' });
      }}>
        {Object.entries(triggerLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </NativeSelect></label>
      <label>Description<input className={inputClass} value={stage.description} onChange={event => patch(index, { description: event.target.value })} /></label>
      {stage.trigger === 'FIXED_DATE' ? (() => {
        const prev = previousFixedStage(draft.stages, index);
        const minCandidate = prev ? addDaysIso(prev.date, 1) : term.effectiveDate;
        const minDate = minCandidate > term.effectiveDate
          ? (term.endDate && minCandidate > term.endDate ? term.endDate : minCandidate)
          : term.effectiveDate;
        const orderInvalid = Boolean(stage.paymentDate && prev && stage.paymentDate <= prev.date);
        const rangeInvalid = Boolean(stage.paymentDate && !isInContractTerm(stage.paymentDate, term));
        return (
          <div>
            <label>Due date<input className={`${inputClass} aria-[invalid=true]:border-rose-500`} type="date" value={stage.paymentDate}
              min={minDate} max={term.endDate} disabled={!hasValidTerm(term)} required
              aria-describedby={`${group}-term`} aria-invalid={orderInvalid || rangeInvalid}
              onChange={event => patch(index, { paymentDate: event.target.value })} /></label>
            {orderInvalid && prev && (
              <p className="mt-1 text-xs text-rose-700">Must be after Stage {prev.index + 1} ({formatDate(`${prev.date}T00:00:00`)}).</p>
            )}
          </div>
        );
      })() :
        <NumericInput label="Days from condition" className={inputClass} integer min={0} required validateOnBlur value={stage.days} onValueChange={days => patch(index, { days })} />}
      <label><input type="checkbox" checked={stage.activation} onChange={event => patch(index, { activation: event.target.checked })} /> Required for activation</label>
      <label><input type="checkbox" checked={stage.delivery} onChange={event => patch(index, { delivery: event.target.checked })} /> Required for delivery</label>
      <p className="text-sm text-slate-600">{shares[index].toLocaleString()} VND {draft.basis === 'AMOUNT' && total > 0n ? `· ${Number(shares[index] * 10000n / total) / 100}%` : ''}</p>
      {draft.mode !== 'ONE_TIME' && <div className="flex gap-3 text-sm">
        <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
        <button type="button" disabled={index === draft.stages.length - 1} onClick={() => move(index, 1)}>Move down</button>
        <button type="button" onClick={() => {
          const remaining = draft.stages.filter((_, row) => row !== index);
          onChange({ ...draft, stages: autoFillLastStage(remaining, draft.basis, totalVnd) });
        }}>Remove</button>
      </div>}
    </fieldset>;
    })}
    {draft.mode !== 'ONE_TIME' && <button type="button" className="text-sm font-semibold text-link" onClick={() => {
      const nextStages = [...draft.stages, emptyStage()];
      onChange({ ...draft, stages: autoFillLastStage(nextStages, draft.basis, totalVnd) });
    }}>Add payment stage</button>}
    <p className="text-sm">Contract {total.toLocaleString()} VND · Allocated {distributed.toLocaleString()} VND · Unallocated {(total - distributed).toLocaleString()} VND</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <NumericInput label="Grace period (days)" className={inputClass} integer min={0} required validateOnBlur value={draft.graceDays} onValueChange={graceDays => onChange({ ...draft, graceDays })} />
      <label>Reminder days before due date<input className={inputClass} placeholder="7, 3, 0" value={draft.reminders} onChange={event => onChange({ ...draft, reminders: event.target.value })} /></label>
    </div>
    <fieldset className="flex flex-wrap gap-3 text-sm" aria-describedby={group}>
      <legend id={group} className="mb-1 text-sm font-medium">Restrict after the grace period</legend>
      {Object.entries(restrictionLabels).map(([key, label]) => <label key={key}><input type="checkbox" checked={draft.restrictions.includes(key)} onChange={event => onChange({
        ...draft, restrictions: event.target.checked ? [...draft.restrictions, key] : draft.restrictions.filter(item => item !== key),
      })} /> {label}</label>)}
    </fieldset>
  </section>;
}
