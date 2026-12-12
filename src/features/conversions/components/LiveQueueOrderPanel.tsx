import { useQuery } from '@tanstack/react-query';
import { ArrowUp, ListOrdered, Loader2 } from 'lucide-react';
import {
  conversionQueueService,
  type LiveQueueOrderItem,
} from '../services/conversion-queue.service';

const ORG_COLORS = [
  'bg-sky-100 text-sky-800 border-sky-200',
  'bg-violet-100 text-violet-800 border-violet-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-rose-100 text-rose-800 border-rose-200',
  'bg-teal-100 text-teal-800 border-teal-200',
];

function time(value: string | null): string {
  return value ? new Date(value).toLocaleTimeString() : '—';
}

/**
 * Arrival number of every waiting delivery (1 = submitted first). Comparing it with the
 * serving position shows where fair queueing moved an organization's batch ahead.
 */
function arrivalOrder(items: LiveQueueOrderItem[]): Map<string, number> {
  const waiting = items
    .filter((item) => item.state === 'WAITING')
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        (a.item.enqueuedAt ?? '').localeCompare(b.item.enqueuedAt ?? '') || a.index - b.index,
    );
  return new Map(waiting.map(({ item }, index) => [item.deliveryId, index + 1]));
}

export function LiveQueueOrderPanel({ identity }: { identity: string }) {
  const query = useQuery({
    queryKey: ['conversion-live-queue-order', identity],
    queryFn: ({ signal }) => conversionQueueService.getLiveQueueOrder(signal),
    refetchInterval: 2000,
    retry: false,
  });

  const items = query.data?.items ?? [];
  const arrivals = arrivalOrder(items);
  const orgColor = new Map<string, string>();
  for (const item of items) {
    const key = item.organizationId ?? 'hidden';
    if (!orgColor.has(key)) orgColor.set(key, ORG_COLORS[orgColor.size % ORG_COLORS.length]);
  }

  return (
    <section
      aria-label="Live queue order"
      className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <ListOrdered className="w-4 h-4 text-[#244A70]" />
            <h2 className="text-xs font-bold text-[#17263A] uppercase tracking-wider">
              Live Queue Order
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Fair queueing between organizations
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Each batch is up to 5 programs. Every organization&apos;s first waiting batch is served
            before any organization&apos;s second batch, so a large submission cannot block others.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
            Running batches: {query.data?.running ?? 0}
          </span>
          <span className="px-2 py-1 rounded-md bg-slate-50 text-slate-700 border border-slate-200">
            Waiting batches: {query.data?.waiting ?? 0}
          </span>
          <span className="px-2 py-1 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
            Organizations waiting: {query.data?.organizationsWaiting ?? 0}
          </span>
        </div>
      </div>

      {query.isLoading ? (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading live queue…
        </p>
      ) : query.isError ? (
        <p className="text-xs text-rose-700">Live queue order is unavailable right now.</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-slate-500">
          The conversion queue is empty. Start conversions from two organizations to watch their
          batches interleave here (refreshes every 2 seconds).
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-3">Serve order</th>
                <th className="py-2 pr-3">Arrived</th>
                <th className="py-2 pr-3">Organization</th>
                <th className="py-2 pr-3">Project</th>
                <th className="py-2 pr-3">Batch</th>
                <th className="py-2 pr-3">Org turn</th>
                <th className="py-2 pr-3">Priority</th>
                <th className="py-2 pr-3">Submitted / started</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const arrived = arrivals.get(item.deliveryId);
                const movedAhead =
                  item.position !== null && arrived !== undefined && arrived > item.position;
                return (
                  <tr
                    key={item.deliveryId}
                    data-testid="live-queue-row"
                    className={`border-b border-slate-100 ${item.state === 'RUNNING' ? 'bg-amber-50/50' : ''}`}
                  >
                    <td className="py-2 pr-3 font-bold text-[#17263A]">
                      {item.state === 'RUNNING' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Loader2 className="w-3 h-3 animate-spin" /> Running
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          #{item.position}
                          {movedAhead ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <ArrowUp className="w-3 h-3" /> Fair share
                            </span>
                          ) : null}
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-slate-500">
                      {item.state === 'RUNNING' ? '—' : `#${arrived ?? '—'}`}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border font-semibold ${orgColor.get(item.organizationId ?? 'hidden')}`}
                      >
                        {item.organizationName}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-600">{item.projectName ?? '—'}</td>
                    <td className="py-2 pr-3 text-slate-600" title={item.programs.join(', ')}>
                      {item.programCount} program{item.programCount === 1 ? '' : 's'}
                    </td>
                    <td className="py-2 pr-3 text-slate-700">Batch {item.fairnessRank + 1}</td>
                    <td className="py-2 pr-3 text-slate-600">
                      {item.tier} <span className="text-slate-400">({item.queuePriority})</span>
                    </td>
                    <td className="py-2 pr-3 text-slate-500">
                      {time(item.state === 'RUNNING' ? item.startedAt : item.enqueuedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
