import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveQueueOrderPanel } from './LiveQueueOrderPanel';
import { apiClient } from '@/services/api/apiClient';
import type { LiveQueueOrder, LiveQueueOrderItem } from '../services/conversion-queue.service';

vi.mock('@/services/api/apiClient', () => ({ apiClient: { get: vi.fn() } }));

function row(
  name: string,
  org: string,
  state: 'RUNNING' | 'WAITING',
  position: number | null,
  rank: number,
  enqueuedAt: string,
): LiveQueueOrderItem {
  return {
    position,
    state,
    deliveryId: name,
    visible: true,
    organizationId: org,
    organizationName: org === 'org-a' ? 'Company A' : 'Company B',
    projectName: 'Project',
    programCount: 5,
    programs: [],
    tier: 'NORMAL',
    fairnessRank: rank,
    queuePriority: 100000 + rank,
    enqueuedAt,
    startedAt: state === 'RUNNING' ? enqueuedAt : null,
  };
}

function show(data: LiveQueueOrder) {
  vi.mocked(apiClient.get).mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <LiveQueueOrderPanel identity="ops" />
    </QueryClientProvider>,
  );
}

afterEach(() => cleanup());

describe('LiveQueueOrderPanel', () => {
  it('shows the serving order and marks the later organization moved ahead by fair share', async () => {
    // A submitted A1..A3 first, then B submitted B1. Served: A1 (running), B1, A2, A3.
    show({
      fairQueueing: true,
      running: 1,
      waiting: 3,
      organizationsWaiting: 2,
      checkedAt: '2026-12-12T08:00:10Z',
      items: [
        row('A1', 'org-a', 'RUNNING', null, 0, '2026-12-12T08:00:00Z'),
        row('B1', 'org-b', 'WAITING', 1, 0, '2026-12-12T08:00:05Z'),
        row('A2', 'org-a', 'WAITING', 2, 1, '2026-12-12T08:00:01Z'),
        row('A3', 'org-a', 'WAITING', 3, 2, '2026-12-12T08:00:02Z'),
      ],
    });

    const rows = await screen.findAllByTestId('live-queue-row');
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText('Running')).toBeInTheDocument();
    // B1 arrived last (#3 among waiting) but is served first.
    expect(within(rows[1]).getByText('Company B')).toBeInTheDocument();
    expect(within(rows[1]).getByText('#3')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Fair share')).toBeInTheDocument();
    expect(within(rows[2]).queryByText('Fair share')).not.toBeInTheDocument();
    expect(within(rows[2]).getByText('Batch 2')).toBeInTheDocument();
    expect(screen.getByText('Organizations waiting: 2')).toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledWith('/conversion-queue/live-order', expect.anything());
  });

  it('explains how to demo when the queue is empty', async () => {
    show({
      fairQueueing: true,
      running: 0,
      waiting: 0,
      organizationsWaiting: 0,
      checkedAt: '2026-12-12T08:00:00Z',
      items: [],
    });
    expect(await screen.findByText(/The conversion queue is empty/)).toBeInTheDocument();
  });
});
