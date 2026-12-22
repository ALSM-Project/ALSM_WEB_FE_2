import { isAxiosError } from 'axios';
import type { ApiErrorResponse } from '@/services/api/apiClient';

export type ResilientFileStatus =
  | 'QUEUED'
  | 'UPLOADING'
  | 'UPLOADED'
  | 'RETRYING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'UPLOAD_FAILED'
  | 'PARSE_FAILED'
  | 'CANCELLED';

export interface UploadSessionManifestItem {
  clientFileId: string;
  fileName: string;
  relativePath?: string;
  sizeBytes: number;
  status: ResilientFileStatus;
  errorCode?: string;
  errorMessage?: string;
  screenId?: string;
}

export interface UploadSessionSummary {
  totalFiles: number;
  transferred: number;
  queued: number;
  processing: number;
  ready: number;
  failed: number;
  cancelled: number;
  transferCompleted: boolean;
  processingCompleted: boolean;
  transferPercent: number;
  processingPercent: number;
}

export interface UploadSessionState {
  sessionId: string;
  maxFilesPerRequest?: number;
  status: 'INITIATED' | 'UPLOADING' | 'PROCESSING' | 'FINALIZED' | 'PARTIAL_FAILED' | 'CANCELLED';
  summary?: UploadSessionSummary;
  manifest: UploadSessionManifestItem[];
  batches: Array<{
    batchId: string;
    idempotencyKey: string;
    status: 'COMPLETED' | 'FAILED';
    fileNames: string[];
  }>;
  lastError?: string;
}

export interface UploadBatchItem {
  clientFileId: string;
  file: File;
}

export interface ResilientBatch<T extends UploadBatchItem> {
  batchId: string;
  idempotencyKey: string;
  items: T[];
  totalBytes: number;
}

function readPositiveEnvNumber(raw: unknown, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export const MAX_FILES_PER_BATCH = readPositiveEnvNumber(
  import.meta.env.VITE_UPLOAD_MAX_FILES_PER_BATCH,
  10,
);
export const MAX_BATCH_BYTES =
  readPositiveEnvNumber(import.meta.env.VITE_UPLOAD_MAX_BATCH_MB, 5) * 1024 * 1024;
export const MAX_CONCURRENT_BATCHES = readPositiveEnvNumber(
  import.meta.env.VITE_UPLOAD_CONCURRENCY,
  2,
);
export const MAX_TRANSIENT_RETRIES = readPositiveEnvNumber(
  import.meta.env.VITE_UPLOAD_MAX_RETRIES,
  3,
);
const BASE_BACKOFF_MS = [1000, 2000, 4000];

export function newClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function partitionIntoBatches<T extends UploadBatchItem>(
  items: T[],
  maxFilesPerBatch = MAX_FILES_PER_BATCH,
): ResilientBatch<T>[] {
  const batches: ResilientBatch<T>[] = [];
  let current: T[] = [];
  let currentBytes = 0;

  const flush = () => {
    if (current.length === 0) return;
    const batchId = newClientId();
    batches.push({
      batchId,
      idempotencyKey: `idem-${batchId}`,
      items: current,
      totalBytes: currentBytes,
    });
    current = [];
    currentBytes = 0;
  };

  for (const item of items) {
    const size = Math.max(0, item.file.size || 0);
    if (
      current.length > 0 &&
      (current.length >= maxFilesPerBatch || currentBytes + size > MAX_BATCH_BYTES)
    ) {
      flush();
    }
    current.push(item);
    currentBytes += size;
    if (size > MAX_BATCH_BYTES) {
      flush();
    }
  }
  flush();
  return batches;
}

export function isCancellationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: string; code?: string };
  return (
    anyErr.name === 'AbortError' ||
    anyErr.name === 'CanceledError' ||
    anyErr.code === 'ERR_CANCELED'
  );
}

export function isTransientUploadError(err: unknown): boolean {
  if (isCancellationError(err)) return false;
  if (!err || typeof err !== 'object') return true;
  const anyErr = err as {
    status?: number;
    code?: string;
    message?: string;
    response?: { status?: number };
  };
  const status = anyErr.status ?? anyErr.response?.status;
  if (typeof status === 'number') {
    return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
  }
  const code = (anyErr.code || '').toUpperCase();
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || code === 'ERR_NETWORK') {
    return true;
  }
  const msg = (anyErr.message || '').toLowerCase();
  if (msg.includes('timeout') || msg.includes('network') || msg.includes('econnreset')) {
    return true;
  }
  return false;
}

export function isParseOrValidationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { status?: number; response?: { status?: number } };
  const status = anyErr.status ?? anyErr.response?.status;
  return status === 400 || status === 413 || status === 422;
}

export function computeRetryDelayMs(attemptIndex: number, err?: unknown): number {
  const anyErr = err as { response?: { headers?: Record<string, string> } } | undefined;
  const retryAfterRaw =
    anyErr?.response?.headers?.['retry-after'] ?? anyErr?.response?.headers?.['Retry-After'];
  if (retryAfterRaw) {
    const seconds = Number(retryAfterRaw);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(30_000, Math.round(seconds * 1000));
    }
  }
  const base = BASE_BACKOFF_MS[Math.min(attemptIndex, BASE_BACKOFF_MS.length - 1)];
  const jitter = 0.8 + Math.random() * 0.4;
  return Math.round(base * jitter);
}

export function extractUploadErrorMessage(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Upload failed due to a network error.';
  const anyErr = err as {
    message?: string;
    response?: { data?: { message?: string | string[] } };
  };
  const serverMsg = anyErr.response?.data?.message;
  if (Array.isArray(serverMsg)) return serverMsg.join('; ');
  if (typeof serverMsg === 'string' && serverMsg.trim()) return serverMsg;
  if (typeof anyErr.message === 'string' && anyErr.message.trim()) return anyErr.message;
  return 'Upload failed due to a network error.';
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    const err = new Error('Upload cancelled');
    err.name = 'AbortError';
    throw err;
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Upload cancelled');
      err.name = 'AbortError';
      reject(err);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface ResilientUploadHooks<TItem extends UploadBatchItem, TResult> {
  items: TItem[];
  signal?: AbortSignal;
  createSession?: (items: TItem[]) => Promise<UploadSessionState | null>;
  getSession?: (sessionId: string) => Promise<UploadSessionState | null>;
  finalizeSession?: (sessionId: string) => Promise<UploadSessionState | null>;
  cancelSession?: (sessionId: string) => Promise<void>;
  uploadBatch: (params: {
    batch: ResilientBatch<TItem>;
    sessionId?: string;
    deferDependencyAnalysis: boolean;
    signal?: AbortSignal;
    onBatchProgress: (percent: number) => void;
  }) => Promise<TResult>;
  onFileStateChange: (
    clientFileIds: string[],
    status: ResilientFileStatus,
    progress?: number,
    errorMessage?: string,
  ) => void;
  onOverallProgress: (percent: number) => void;
  onBatchSucceeded?: (result: TResult, items: TItem[]) => void;
  onBackgroundSessionUpdate?: (session: UploadSessionState) => void;
}

export async function runResilientBatchUpload<TItem extends UploadBatchItem, TResult>(
  hooks: ResilientUploadHooks<TItem, TResult>,
): Promise<{
  sessionId?: string;
  session?: UploadSessionState | null;
  succeededIds: string[];
  failedIds: string[];
  cancelledIds: string[];
  firstError?: unknown;
}> {
  const { items, signal } = hooks;
  let sessionId: string | undefined;
  let maxFilesPerBatch = MAX_FILES_PER_BATCH;
  if (hooks.createSession) {
    try {
      const session = await hooks.createSession(items);
      if (session?.sessionId) {
        sessionId = session.sessionId;
        maxFilesPerBatch = Math.min(
          MAX_FILES_PER_BATCH,
          session.maxFilesPerRequest ?? MAX_FILES_PER_BATCH,
        );
      }
    } catch (error) {
      const response = isAxiosError<ApiErrorResponse>(error) ? error.response?.data : undefined;
      if (response?.code === 'MAX_UPLOAD_FILES_PER_SESSION_EXCEEDED') {
        const failedIds = items.map((item) => item.clientFileId);
        hooks.onFileStateChange(failedIds, 'UPLOAD_FAILED', 0, response.message);
        return { succeededIds: [], failedIds, cancelledIds: [], firstError: error };
      }
      // Older servers may only support direct multipart uploads.
    }
  }

  const batches = partitionIntoBatches(items, maxFilesPerBatch);
  const totalBytes = Math.max(
    1,
    items.reduce((sum, item) => sum + Math.max(1, item.file.size || 1), 0),
  );
  const batchProgress = new Map<string, number>();

  const updateOverall = () => {
    let loaded = 0;
    for (const batch of batches) {
      const pct = batchProgress.get(batch.batchId) ?? 0;
      const weight = batch.items.reduce((sum, i) => sum + Math.max(1, i.file.size || 1), 0);
      loaded += (weight * pct) / 100;
    }
    hooks.onOverallProgress(Math.min(100, Math.round((loaded / totalBytes) * 100)));
  };

  const succeededIds: string[] = [];
  const failedIds: string[] = [];
  const cancelledIds: string[] = [];
  let firstError: unknown;
  let nextBatchIndex = 0;

  const processBatch = async (batch: ResilientBatch<TItem>) => {
    const ids = batch.items.map((i) => i.clientFileId);
    if (signal?.aborted) {
      hooks.onFileStateChange(ids, 'CANCELLED', 0);
      cancelledIds.push(...ids);
      return;
    }

    for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
      if (signal?.aborted) {
        hooks.onFileStateChange(ids, 'CANCELLED', 0);
        cancelledIds.push(...ids);
        return;
      }
      hooks.onFileStateChange(ids, attempt === 0 ? 'UPLOADING' : 'RETRYING', 0);

      try {
        const result = await hooks.uploadBatch({
          batch,
          sessionId,
          deferDependencyAnalysis: Boolean(sessionId),
          signal,
          onBatchProgress: (pct) => {
            batchProgress.set(batch.batchId, pct);
            updateOverall();
            hooks.onFileStateChange(ids, attempt === 0 ? 'UPLOADING' : 'RETRYING', pct);
          },
        });
        batchProgress.set(batch.batchId, 100);
        updateOverall();
        hooks.onFileStateChange(ids, sessionId ? 'UPLOADED' : 'COMPLETED', 100);
        hooks.onBatchSucceeded?.(result, batch.items);
        succeededIds.push(...ids);
        return;
      } catch (err) {
        if (isCancellationError(err) || signal?.aborted) {
          hooks.onFileStateChange(ids, 'CANCELLED', 0);
          cancelledIds.push(...ids);
          return;
        }

        const transient = isTransientUploadError(err);
        if (transient && sessionId && hooks.getSession) {
          try {
            const reconciled = await hooks.getSession(sessionId);
            const alreadySaved = reconciled?.batches.some(
              (b) => b.idempotencyKey === batch.idempotencyKey && b.status === 'COMPLETED',
            );
            if (alreadySaved) {
              batchProgress.set(batch.batchId, 100);
              updateOverall();
              hooks.onFileStateChange(ids, 'UPLOADED', 100);
              succeededIds.push(...ids);
              return;
            }
          } catch {
            // Proceed to retry
          }
        }

        if (transient && attempt < MAX_TRANSIENT_RETRIES) {
          const delayMs = computeRetryDelayMs(attempt, err);
          hooks.onFileStateChange(
            ids,
            'RETRYING',
            0,
            `Network issue — retrying in ${Math.max(1, Math.round(delayMs / 1000))}s...`,
          );
          await sleepWithAbort(delayMs, signal).catch(() => {
            hooks.onFileStateChange(ids, 'CANCELLED', 0);
            cancelledIds.push(...ids);
          });
          if (signal?.aborted) return;
          continue;
        }

        if (!firstError) firstError = err;
        const msg = extractUploadErrorMessage(err);
        const failStatus: ResilientFileStatus = isParseOrValidationError(err)
          ? 'PARSE_FAILED'
          : 'UPLOAD_FAILED';
        hooks.onFileStateChange(ids, failStatus, 0, msg);
        failedIds.push(...ids);
        return;
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(MAX_CONCURRENT_BATCHES, batches.length) },
    async () => {
      while (nextBatchIndex < batches.length) {
        const idx = nextBatchIndex++;
        await processBatch(batches[idx]);
      }
    },
  );
  await Promise.all(workers);

  if (signal?.aborted && sessionId && hooks.cancelSession) {
    await hooks.cancelSession(sessionId).catch(() => {});
    return { sessionId, succeededIds, failedIds, cancelledIds, firstError };
  }

  let session: UploadSessionState | null = null;
  if (sessionId && succeededIds.length > 0 && hooks.finalizeSession) {
    hooks.onFileStateChange(succeededIds, 'PROCESSING', 100);
    try {
      session = await hooks.finalizeSession(sessionId);
      if (session) {
        hooks.onBackgroundSessionUpdate?.(session);
      }
      if (session?.status === 'FINALIZED' || session?.status === 'PARTIAL_FAILED') {
        hooks.onFileStateChange(succeededIds, 'COMPLETED', 100);
      }
    } catch {
      // Leave status for background session reconciliation
    }
  } else if (succeededIds.length > 0) {
    hooks.onFileStateChange(succeededIds, 'COMPLETED', 100);
  }

  return { sessionId, session, succeededIds, failedIds, cancelledIds, firstError };
}
