import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/api/apiClient';
import { partnersApi } from '../api/partners.api';

vi.mock('@/services/api/apiClient', () => ({ apiClient: { get: vi.fn() } }));

describe('Managed contract API compatibility', () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

  it('uses the paginated enterprise-contracts route and loads every page', async () => {
    vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
      if (url === '/partners' || url === '/projects' || url === '/organizations') return [];
      if (url === '/enterprise-contracts?limit=100&page=1') return { items: [], pagination: { totalPages: 2 } };
      if (url === '/enterprise-contracts?limit=100&page=2') return { items: [], pagination: { totalPages: 2 } };
      return [];
    });
    await partnersApi.getPartners();
    expect(apiClient.get).toHaveBeenCalledWith('/enterprise-contracts?limit=100&page=1');
    expect(apiClient.get).toHaveBeenCalledWith('/enterprise-contracts?limit=100&page=2');
    expect(apiClient.get).not.toHaveBeenCalledWith('/crm/contracts?limit=100');
  });

  it('surfaces a missing contract route instead of reporting an empty managed list', async () => {
    vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
      if (url.startsWith('/enterprise-contracts?')) throw Object.assign(new Error('HTTP 404'), { response: { status: 404 } });
      return [];
    });
    await expect(partnersApi.getPartners()).rejects.toMatchObject({ status: 404 });
  });
});
