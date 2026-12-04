import type { AxiosAdapter, AxiosInstance } from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/api/apiClient';
import { tokenStore } from '@/services/api/tokenStore';
import { documentError, useDocumentPreview } from './documentBlob';
import { contractsApi } from '@/features/contracts/api/contracts.api';
import { renderHook, waitFor } from '@testing-library/react';

const client = (apiClient as unknown as { instance: AxiosInstance }).instance;
const originalBase = client.defaults.baseURL;
const originalAdapter = client.defaults.adapter;
const origin = 'https://staff.alsmplatform.id.vn';
const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
const createObjectURL = vi.fn(() => 'blob:fixture-pdf');
const revokeObjectURL = vi.fn();
const BrowserURL = URL;
class TestURL extends BrowserURL {
  static createObjectURL = createObjectURL;
  static revokeObjectURL = revokeObjectURL;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('URL', TestURL);
  vi.spyOn(tokenStore, 'getAccessToken').mockReturnValue('fixture-access');
  client.defaults.baseURL = `${origin}/api/v1`;
});

afterEach(() => {
  client.defaults.baseURL = originalBase;
  client.defaults.adapter = originalAdapter;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('previews or downloads the contract as an authenticated Blob at the normalized URL', async () => {

  const adapter = vi.fn<AxiosAdapter>();
  client.defaults.adapter = adapter.mockImplementation(async (config) => ({
    config, data: pdf, status: 200, statusText: 'OK', headers: {},
  }));
  expect(await contractsApi.getPdf('fixture', true)).toBe(pdf);
  const config = adapter.mock.calls[0][0];
  expect(config.headers.get('Authorization')).toBe('Bearer fixture-access');
  expect(config.responseType).toBe('blob');
  expect(client.getUri(config)).toBe(`${origin}/api/v1/enterprise-contracts/fixture/pdf?download=true`);
});

it('revokes the object URL when the PDF preview closes', async () => {
  const load = vi.fn(async () => pdf);
  const { result, rerender } = renderHook(({ id }: { id?: string }) => useDocumentPreview(id, load), {
    initialProps: { id: 'fixture' as string | undefined },
  });
  await waitFor(() => expect(result.current?.url).toBe('blob:fixture-pdf'));
  expect(createObjectURL).toHaveBeenCalledWith(pdf);
  rerender({ id: undefined });
  expect(result.current).toBeNull();
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:fixture-pdf');
});

it.each([
  [401, /session has expired/i],
  [403, /do not have permission/i],
  [404, /was not found/i],
] as const)('renders the expected preview error for status %s without making an object URL', async (status, message) => {
  const load = vi.fn(async () => { throw { response: { status } }; });
  const { result } = renderHook(() => useDocumentPreview('fixture', load));
  await waitFor(() => expect(result.current?.error).toMatch(message));
  expect(createObjectURL).not.toHaveBeenCalled();
  expect(documentError({ status })).toMatch(message);
});
