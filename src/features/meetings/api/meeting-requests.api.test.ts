import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/api/apiClient';
import { meetingRequestsApi } from './meeting-requests.api';

vi.mock('@/services/api/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn() },
}));

describe('meeting request identifiers', () => {
  it('uses the Mongo ID from old list responses and preserves it after confirmation', async () => {
    const _id = '675bf4a7a49d0969d54faeba';
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [{ _id, requestId: 'MTR-2026-0001' }, { requestId: 'MTR-2026-0002' }],
    });
    const list = await meetingRequestsApi.listMeetingRequests();
    expect(list.items.map(meeting => meeting.id)).toEqual([_id, 'MTR-2026-0002']);

    const payload = {
      scheduledStartTime: '2026-12-13T03:00:00.000Z',
      scheduledEndTime: '2026-12-13T03:45:00.000Z',
      customMeetingUrl: 'https://meet.google.com/test-meet-url',
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ _id, requestId: 'MTR-2026-0001', status: 'CONFIRMED' });
    expect(await meetingRequestsApi.confirmMeeting(list.items[0].id, payload)).toMatchObject({ id: _id, status: 'CONFIRMED' });
    expect(apiClient.post).toHaveBeenCalledWith(`/meeting-requests/${_id}/confirm`, payload);
  });
});
