export interface NormalizedApiError {
  status: number;
  code: string;
  message: string;
  fieldErrors: Record<string, string>;
  isNetworkError: boolean;
  isTimeoutError: boolean;
  isAuthError: boolean;
}

const UNSAFE_PATTERNS = [
  /\bat\s+[\w.<>]+\s*\(/i,
  /Mongo(?:Server)?Error/i,
  /E11000\s+duplicate\s+key/i,
  /[A-Z]:\\[^\s]+/,
  /\/(?:usr|var|home|app|src|dist)\/[^\s]+/,
  /TypeError:|ReferenceError:|SyntaxError:/,
];

const STATUS_FALLBACKS: Record<number, string> = {
  400: 'The request could not be processed. Please verify your input and try again.',
  401: 'Your session has expired or your credentials are invalid. Please sign in again.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource could not be found.',
  409: 'This action conflicts with the current state of the resource.',
  413: 'The uploaded file exceeds the maximum allowed size limit.',
  422: 'Please review the highlighted fields and correct any validation errors.',
  429: 'Too many requests. Please wait a moment and try again.',
};

function isSafeMessage(msg: unknown): msg is string {
  if (typeof msg !== 'string') return false;
  const trimmed = msg.trim();
  if (!trimmed || trimmed.length > 300) return false;
  return !UNSAFE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function extractFieldErrors(details: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!details) return result;

  if (Array.isArray(details)) {
    for (const item of details) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const field = typeof rec.field === 'string' ? rec.field : typeof rec.property === 'string' ? rec.property : null;
        if (field) {
          if (typeof rec.message === 'string' && isSafeMessage(rec.message)) {
            result[field] = rec.message;
          } else if (rec.constraints && typeof rec.constraints === 'object') {
            const firstMsg = Object.values(rec.constraints as Record<string, unknown>).find((v) => isSafeMessage(v));
            if (typeof firstMsg === 'string') result[field] = firstMsg;
          }
        }
      }
    }
  } else if (typeof details === 'object') {
    const rec = details as Record<string, unknown>;
    if (rec.fieldErrors && typeof rec.fieldErrors === 'object') {
      return extractFieldErrors(rec.fieldErrors);
    }
    for (const [key, val] of Object.entries(rec)) {
      if (isSafeMessage(val)) {
        result[key] = val;
      } else if (Array.isArray(val) && isSafeMessage(val[0])) {
        result[key] = val[0];
      }
    }
  }

  return result;
}

export function normalizeApiError(error: unknown, fallbackMessage?: string): NormalizedApiError {
  if (!error) {
    return {
      status: 500,
      code: 'UNKNOWN_ERROR',
      message: fallbackMessage || 'An unexpected error occurred. Please try again.',
      fieldErrors: {},
      isNetworkError: false,
      isTimeoutError: false,
      isAuthError: false,
    };
  }

  const errObj = error as {
    status?: number;
    code?: string;
    message?: unknown;
    details?: unknown;
    response?: { status?: number; data?: Record<string, unknown> };
    request?: unknown;
  };

  const responseData = errObj.response?.data;
  const status = errObj.status ?? errObj.response?.status ?? (errObj.request ? 0 : 500);
  const rawCode =
    (typeof responseData?.code === 'string' && responseData.code) ||
    (typeof errObj.code === 'string' && errObj.code) ||
    '';

  const isTimeoutError = rawCode === 'ECONNABORTED' || rawCode === 'ETIMEDOUT' || status === 408 || status === 504;
  const isNetworkError =
    !isTimeoutError &&
    (status === 0 ||
      rawCode === 'ERR_NETWORK' ||
      rawCode === 'NETWORK_ERROR' ||
      (typeof errObj.message === 'string' && /network error|failed to fetch/i.test(errObj.message)));

  if (isTimeoutError) {
    return {
      status: status || 408,
      code: 'REQUEST_TIMEOUT',
      message: 'The request timed out. Please check your connection and try again.',
      fieldErrors: {},
      isNetworkError: false,
      isTimeoutError: true,
      isAuthError: false,
    };
  }

  if (isNetworkError) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Please check your network connection and try again.',
      fieldErrors: {},
      isNetworkError: true,
      isTimeoutError: false,
      isAuthError: false,
    };
  }

  const details = errObj.details ?? responseData?.details;
  const fieldErrors = extractFieldErrors(details);

  const rawMessage =
    (Array.isArray(responseData?.message) ? responseData?.message[0] : responseData?.message) ??
    errObj.message;

  let message: string;
  if (status >= 500) {
    message = fallbackMessage || 'A server error occurred while processing your request. Please try again later.';
  } else if (isSafeMessage(rawMessage)) {
    message = rawMessage;
  } else if (STATUS_FALLBACKS[status]) {
    message = STATUS_FALLBACKS[status];
  } else {
    message = fallbackMessage || 'Unable to complete the request. Please try again.';
  }

  return {
    status,
    code: rawCode || (status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : 'API_ERROR'),
    message,
    fieldErrors,
    isNetworkError: false,
    isTimeoutError: false,
    isAuthError: status === 401,
  };
}
