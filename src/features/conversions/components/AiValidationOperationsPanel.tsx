import { useState } from 'react';
import { apiClient } from '@/services/api/apiClient';

interface Snapshot {
  queued: number;
  waitingForQuota: number;
  processing: number;
  completed: number;
  failed: number;
  usage: {
    responses: number;
    unconfirmed: number;
    retries: number;
    inputTokens: number;
    outputTokens: number;
    reportedCostEstimateMicroUsd: number;
  } | null;
}

export function AiValidationOperationsPanel() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const load = async () => {
    setState('loading');
    try {
      setSnapshot(await apiClient.get<Snapshot>('/validation-operations'));
      setState('ready');
    } catch {
      setState('failed');
    }
  };
  return (
    <details className="rounded-lg border border-slate-200 bg-white p-3" onToggle={(event) => {
      if (event.currentTarget.open && state === 'idle') void load();
    }}>
      <summary className="cursor-pointer text-sm font-semibold">AI validation queue</summary>
      <div className="mt-3 text-sm">
        {state === 'loading' && <p role="status">Loading AI validation metrics…</p>}
        {state === 'failed' && <p role="alert">AI validation metrics are unavailable.</p>}
        {snapshot && (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ['Queued', snapshot.queued], ['Waiting for quota', snapshot.waitingForQuota],
              ['Processing', snapshot.processing], ['Completed (24h)', snapshot.completed],
              ['Failed (24h)', snapshot.failed],
              ...(snapshot.usage ? [
                ['Provider responses (24h)', snapshot.usage.responses],
                ['Unconfirmed attempts (24h)', snapshot.usage.unconfirmed],
                ['Retries (24h)', snapshot.usage.retries],
                ['Reported tokens (24h)', (snapshot.usage.inputTokens + snapshot.usage.outputTokens).toLocaleString()],
                ['Estimated cost (24h)', '$' + (snapshot.usage.reportedCostEstimateMicroUsd / 1_000_000).toFixed(4)],
              ] : []),
            ].map(([label, value]) => <div key={label}><dt className="text-slate-600">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
        )}
        <button type="button" className="mt-2 text-sm text-blue-800 underline"
          disabled={state === 'loading'} onClick={() => void load()}>Refresh AI metrics</button>
      </div>
    </details>
  );
}
