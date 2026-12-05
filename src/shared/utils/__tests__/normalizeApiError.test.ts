import { describe, it, expect } from 'vitest';
import { normalizeApiError } from '../normalizeApiError';

describe('normalizeApiError', () => {
  it('normalizes network and timeout errors', () => {
    const net = normalizeApiError({ code: 'ERR_NETWORK', request: {} });
    expect(net.isNetworkError).toBe(true);
    expect(net.status).toBe(0);
    expect(net.message).toMatch(/network connection/i);

    const timeout = normalizeApiError({ code: 'ECONNABORTED', request: {} });
    expect(timeout.isTimeoutError).toBe(true);
    expect(timeout.message).toMatch(/timed out/i);
  });

  it('sanitizes 5xx errors and stack traces', () => {
    const err = normalizeApiError({
      response: {
        status: 500,
        data: { message: 'MongoServerError: E11000 duplicate key at D:\\app\\src\\db.ts' },
      },
    });
    expect(err.status).toBe(500);
    expect(err.message).not.toMatch(/MongoServerError|E11000|D:\\/);
  });

  it('extracts field-level validation errors from backend details', () => {
    const err = normalizeApiError({
      response: {
        status: 422,
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [
            { field: 'email', message: 'Enter a valid email address.' },
            { field: 'projectName', message: 'Project name is required.' },
          ],
        },
      },
    });
    expect(err.status).toBe(422);
    expect(err.fieldErrors).toEqual({
      email: 'Enter a valid email address.',
      projectName: 'Project name is required.',
    });
  });
});
