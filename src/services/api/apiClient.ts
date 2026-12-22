import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { tokenStore, type AuthTokens } from './tokenStore';
import { env } from '@/shared/constants/env';

const getApiBaseUrl = (): string => env.apiBaseUrl;

export interface ApiErrorResponse {
  code?: string;
  message: string;
}

// Audited Support reads are activities. Authentication recovery must not replay them.
export interface ApiRequestConfig extends AxiosRequestConfig {
  skipAuthReplay?: boolean;
  dedupe?: boolean;
}

class ApiClient {
  private instance: AxiosInstance;
  private onAuthFailure?: () => void;
  private onAccessDenied?: (message: string) => void;
  private inflightGets = new Map<string, Promise<unknown>>();

  constructor() {
    this.instance = axios.create({
      baseURL: getApiBaseUrl(),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.instance.interceptors.request.use((config) => {
      (config as any)._authEpoch = tokenStore.epoch();
      const token = tokenStore.getAccessToken();
      (config as any)._accessToken = token;
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    this.instance.interceptors.response.use(
      (response) => response.data,
      async (error) => {
        const originalRequest = error.config;
        const status = error.response?.status;
        const message = error.response?.data?.message || 'An unexpected error occurred';

        if (status === 401 && !originalRequest?.skipAuthReplay && !originalRequest?._retry && !originalRequest?.url?.includes('/auth/refresh') && !tokenStore.requiresPasswordChange()) {
          if (originalRequest) {
            originalRequest._retry = true;
          }
          if (originalRequest?._authEpoch !== tokenStore.epoch()) return Promise.reject(error);
          try {
            const current = tokenStore.getAccessToken();
            const tokens = current && current !== originalRequest?._accessToken
              ? { accessToken: current } : await this.refreshSession();
            if (originalRequest?._authEpoch !== tokenStore.epoch()) return Promise.reject(error);
            if (tokens?.accessToken && originalRequest?.headers) {
              if (tokenStore.requiresPasswordChange()) { this.routePasswordChange(); return new Promise(() => {}); }
              originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
              return this.instance(originalRequest);
            }
          } catch (refreshError) {
            if (!tokenStore.getRefreshToken() && !tokenStore.isLogoutPending()) this.onAuthFailure?.();
            return Promise.reject(refreshError);
          }
          if (!tokenStore.isLogoutPending()) this.onAuthFailure?.();
        } else if (status === 403) {
          // Authenticated but forbidden -> DO NOT logout
          if (this.onAccessDenied) {
            this.onAccessDenied(message);
          } else {
            console.warn(`[403 Forbidden]: ${message}`);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  public refreshSession(): Promise<AuthTokens | null> {
    return tokenStore.refresh(async (refreshToken) => {
      const response = await axios.post<AuthTokens>(`${getApiBaseUrl()}/auth/refresh`, { refreshToken }, { timeout: 15000 });
      return response.data;
    });
  }

  public routePasswordChange(): void {
    const portal = env.userPortalUrl;
    const hasPassword = tokenStore.hasPassword();
    void tokenStore.handoff(({ accessToken, refreshToken }) => {
      window.location.href = `${portal}/auth/password-callback#access_token=${encodeURIComponent(accessToken)}&refresh_token=${encodeURIComponent(refreshToken)}&has_password=${hasPassword}`;
    });
  }

  public async logout(): Promise<void> {
    return tokenStore.logout(async (refreshToken) => {
      await axios.post(`${getApiBaseUrl()}/auth/logout`, { refreshToken }, { timeout: 30000 });
    });
  }

  public setAuthFailureHandler(handler: () => void) {
    this.onAuthFailure = handler;
  }

  public setAccessDeniedHandler(handler: (message: string) => void) {
    this.onAccessDenied = handler;
  }

  public async get<T>(url: string, config?: ApiRequestConfig): Promise<T> {
    const canDedupe =
      config?.dedupe !== false &&
      !config?.skipAuthReplay &&
      (!config?.responseType || config.responseType === 'json');

    if (!canDedupe) {
      const res = await this.instance.get(url, config);
      return res as unknown as T;
    }

    const key = JSON.stringify([
      tokenStore.epoch(),
      tokenStore.getAccessToken() ? 'auth' : 'anon',
      url,
      config?.params ?? null,
      config?.headers ?? null,
    ]);

    let shared = this.inflightGets.get(key) as Promise<T> | undefined;
    if (!shared) {
      // Do not pass a single caller's AbortSignal into the shared Axios call;
      // individual callers handle cancellation on their own wrapper below.
      const { signal: _callerSignal, dedupe: _dedupe, ...sharedConfig } = config ?? {};
      shared = (this.instance.get(url, sharedConfig) as Promise<unknown>).finally(() => {
        this.inflightGets.delete(key);
      }) as Promise<T>;
      this.inflightGets.set(key, shared);
    }

    const activeSignal = config?.signal;
    if (!activeSignal) {
      return shared;
    }
    if (activeSignal.aborted) {
      return Promise.reject(new axios.Cancel('canceled'));
    }

    const targetPromise = shared;
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => {
        reject(new axios.Cancel('canceled'));
      };
      activeSignal.addEventListener?.('abort', onAbort, { once: true });
      targetPromise.then(
        (val) => {
          activeSignal.removeEventListener?.('abort', onAbort);
          resolve(val);
        },
        (err) => {
          activeSignal.removeEventListener?.('abort', onAbort);
          reject(err);
        },
      );
    });
  }

  public async post<T>(url: string, data?: any, config?: ApiRequestConfig): Promise<T> {
    const res = await this.instance.post(url, data, config);
    return res as unknown as T;
  }

  public async patch<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    const res = await this.instance.patch(url, data, config);
    return res as unknown as T;
  }

  public async put<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    const res = await this.instance.put(url, data, config);
    return res as unknown as T;
  }

  public async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const res = await this.instance.delete(url, config);
    return res as unknown as T;
  }
}

export const apiClient = new ApiClient();
