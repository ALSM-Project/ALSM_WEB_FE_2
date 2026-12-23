import { NativeSelect } from '@/shared/ui/NativeSelect';
import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/services/api/apiClient';

interface Receivable {
  _id: string; invoiceNumber: string; contractId: string; organizationName: string; organizationId: string;
  stageName: string; amountVnd: number; allocatedVnd: number; dueDate: string; status: string;
}
interface Exception {
  _id: string; providerId: string; amountVnd: number; excessVnd: number; status: string; receivedAt: string;
}
interface Page {
  rows: Receivable[];
  totals: Record<string, string>;
  exceptions: Exception[];
  nextCursor: string | null;
  analytics?: {
    aging: { _id: number; balanceVnd: string }[];
    upcoming: { _id: string; invoiceNumber: string; stageName: string; dueDate: string; balanceVnd: string }[];
    organizations: { _id: string; name?: string; balanceVnd: string }[];
  };
}
const base = '/enterprise-contracts/billing';
const field = 'rounded border border-slate-300 bg-white p-2 text-sm';
const action = 'rounded border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#244A70] disabled:opacity-50';
const money = (value: number | string) => `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} VND`;
const initialFilters = { organizationId: '', contractId: '', serviceMode: '', assignedSalesId: '', state: '', dueFrom: '', dueTo: '' };
const agingLabels: Record<number, string> = { 0: '1–30 days', 31: '31–60 days', 61: '61–90 days', 91: '91+ days' };

export function ContractReceivables() {
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Exception | null>(null);
  const [invoice, setInvoice] = useState('');
  const [reason, setReason] = useState('');
  const load = useCallback(async (filter: typeof filters, before?: string) => {
    const params = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
    if (before) params.set('before', before);
    setError('');
    setLoading(true);
    try { setPage(await apiClient.get<Page>(`${base}/receivables?${params.toString()}`)); }
    catch { setError('Receivables are unavailable or finance permission is required.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(initialFilters); }, [load]);
  const reconcile = async () => {
    if (!selected || loading) return;
    setLoading(true);
    setError('');
    try {
      await apiClient.post(`${base}/reconcile/${selected._id}`, { invoiceId: invoice, reason });
      setSelected(null);
      await load(filters);
    } catch {
      setError('Reconciliation failed. Check that the transaction is unmatched and the selected invoice is open.');
    } finally { setLoading(false); }
  };
  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
    <h2 className="text-lg font-semibold">Contract receivables</h2>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <form className="grid items-end gap-2 sm:grid-cols-3" onSubmit={event => { event.preventDefault(); void load(filters); }}>
      <label className="grid text-sm">Organization ID<input className={field} value={filters.organizationId} onChange={event => setFilters({ ...filters, organizationId: event.target.value })} /></label>
      <label className="grid text-sm">Contract ID<input className={field} value={filters.contractId} onChange={event => setFilters({ ...filters, contractId: event.target.value })} /></label>
      <label className="grid text-sm">Contract type<NativeSelect variant="default" className={field} value={filters.serviceMode} onChange={event => setFilters({ ...filters, serviceMode: event.target.value })}>
        <option value="">All types</option><option value="SELF_SERVICE_CONVERSION">Self-service</option><option value="WE_CONVERT_FOR_YOU">Managed</option><option value="HYBRID">Hybrid</option>
      </NativeSelect></label>
      <label className="grid text-sm">Assigned sales staff ID<input className={field} value={filters.assignedSalesId} onChange={event => setFilters({ ...filters, assignedSalesId: event.target.value })} /></label>
      <label className="grid text-sm">Payment status<NativeSelect variant="default" className={field} value={filters.state} onChange={event => setFilters({ ...filters, state: event.target.value })}>
        <option value="">All issued payments</option><option value="UPCOMING">Upcoming</option><option value="ISSUED">Unpaid</option><option value="PARTIALLY_PAID">Partially paid</option><option value="PAID">Paid</option><option value="OVERDUE">Overdue</option>
      </NativeSelect></label>
      <label className="grid text-sm">Due from<input className={field} type="date" value={filters.dueFrom} onChange={event => setFilters({ ...filters, dueFrom: event.target.value })} /></label>
      <label className="grid text-sm">Due to<input className={field} type="date" value={filters.dueTo} onChange={event => setFilters({ ...filters, dueTo: event.target.value })} /></label>
      <button className={action} disabled={loading}>Apply filters</button>
    </form>
    {loading && <p role="status" className="text-sm">Loading receivables…</p>}
    {page && <>
      <dl className="grid gap-2 sm:grid-cols-4">
        {Object.entries({ signedValueVnd: 'Signed value', collectedVnd: 'Collected', totalOutstandingVnd: 'Total outstanding',
          outstandingVnd: 'Issued outstanding', overdueVnd: 'Overdue', upcomingVnd: 'Upcoming issued' }).flatMap(([key, label]) => page.totals[key] === undefined ? [] :
          [<div className="rounded bg-slate-50 p-2 text-sm" key={key}><dt>{label}</dt><dd className="font-semibold">{money(page.totals[key])}</dd></div>])}
        {page.totals.collectionBasisPoints !== undefined && <div className="rounded bg-slate-50 p-2 text-sm"><dt>Collection rate</dt>
          <dd className="font-semibold">{(Number(page.totals.collectionBasisPoints) / 100).toFixed(2)}%</dd></div>}
        {page.totals.fullyPaidContracts !== undefined && <div className="rounded bg-slate-50 p-2 text-sm"><dt>Paid / partially paid contracts</dt>
          <dd className="font-semibold">{page.totals.fullyPaidContracts} / {page.totals.partiallyPaidContracts}</dd></div>}
      </dl>
      {page.analytics && <details className="rounded border border-slate-200 p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Aging, upcoming invoices and balances by organization</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div><h3 className="font-semibold">Overdue aging</h3><ul>{page.analytics.aging.map(row =>
            <li key={row._id}>{agingLabels[row._id]} · {money(row.balanceVnd)}</li>)}</ul></div>
          <div><h3 className="font-semibold">Next invoices due</h3><ul>{page.analytics.upcoming.map(row =>
            <li key={row._id}>{new Date(row.dueDate).toLocaleDateString()} · {row.invoiceNumber} · {money(row.balanceVnd)}</li>)}</ul></div>
          <div><h3 className="font-semibold">Issued outstanding by organization</h3><ul>{page.analytics.organizations.map(row =>
            <li key={row._id}>{row.name || row._id} · {money(row.balanceVnd)}</li>)}</ul></div>
        </div>
      </details>}
      {page.rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="text-slate-600"><tr>{['Organization', 'Stage', 'Payment request', 'Amount', 'Collected', 'Due', 'Status'].map(title => <th className="p-2" key={title}>{title}</th>)}</tr></thead>
        <tbody>{page.rows.map(row => <tr className="border-t border-slate-100" key={row._id}>
          <td className="p-2">{row.organizationName || row.organizationId}</td><td className="p-2">{row.stageName}</td>
          <td className="p-2 font-mono">{row.invoiceNumber}</td><td className="p-2">{money(row.amountVnd)}</td>
          <td className="p-2">{money(row.allocatedVnd)}</td><td className="p-2">{new Date(row.dueDate).toLocaleDateString()}</td>
          <td className="p-2">{row.allocatedVnd < row.amountVnd && new Date(row.dueDate).valueOf() < Date.now() ? 'OVERDUE' : row.status.replace(/_/g, ' ')}</td>
        </tr>)}</tbody>
      </table></div> : <p className="text-sm text-slate-600">No issued payments match these filters.</p>}
      {page.nextCursor && <button className={action} type="button" disabled={loading} onClick={() => { void load(filters, page.nextCursor!); }}>Next page</button>}
      <h3 className="font-semibold">Unmatched and excess transfers</h3>
      {page.exceptions.length ? <ul className="space-y-2 text-sm">{page.exceptions.map(tx => <li className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2" key={tx._id}>
        <span>{tx.providerId} · {money(tx.status === 'OVERPAID' ? tx.excessVnd : tx.amountVnd)} · {tx.status === 'OVERPAID' ? 'Excess' : 'Unmatched'}</span>
        {tx.status === 'UNMATCHED' && <button type="button" className={action} onClick={() => { setSelected(tx); setReason(''); setInvoice(''); }}>Reconcile</button>}
      </li>)}</ul> : <p className="text-sm text-slate-600">No transfers require review.</p>}
    </>}
    {selected && <div role="dialog" aria-label="Confirm transfer reconciliation" className="space-y-2 rounded border border-slate-300 p-3 text-sm">
      <h3 className="font-semibold">Reconcile transfer {selected.providerId} · {money(selected.amountVnd)}</h3>
      <label className="grid">Scheduled payment request<NativeSelect variant="default" className={field} value={invoice} onChange={event => setInvoice(event.target.value)}>
        <option value="">Select a payment request</option>{page?.rows.filter(row => row.allocatedVnd < row.amountVnd).map(row =>
          <option value={row._id} key={row._id}>{row.invoiceNumber} · {row.organizationName} · {money(row.amountVnd - row.allocatedVnd)} remaining</option>)}
      </NativeSelect></label>
      <label className="grid">Reason<textarea className={field} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <button className={action} type="button" disabled={loading || !invoice || !reason.trim()} onClick={() => { void reconcile(); }}>Confirm allocation</button>
      <button className={`${action} ml-2`} type="button" onClick={() => setSelected(null)}>Cancel</button>
    </div>}
  </section>;
}
