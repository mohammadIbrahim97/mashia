import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import * as Keychain from 'react-native-keychain';
import { config } from '../config';

export type Tokens = {
  accessToken: string;
  refreshToken: string;
};

let cached: Tokens | null = null;
let sessionVersion = 0;
let sessionExpired: (() => void) | undefined;

export function onSessionExpired(handler: () => void): void {
  sessionExpired = handler;
}

export async function loadTokens(): Promise<Tokens | null> {
  if (cached) return cached;
  try {
    const creds = await Keychain.getGenericPassword({
      service: config.jwtKeychainService,
    });
    if (!creds) return null;
    const parsed = JSON.parse(creds.password) as Tokens;
    cached = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export async function setTokens(tokens: Tokens | null): Promise<void> {
  sessionVersion += 1;
  cached = tokens;
  if (tokens === null) {
    await Keychain.resetGenericPassword({ service: config.jwtKeychainService });
    return;
  }
  await Keychain.setGenericPassword(
    'jwt',
    JSON.stringify(tokens),
    { service: config.jwtKeychainService },
  );
}

/**
 * Extracts the application payload from the backend's TransformInterceptor
 * envelope: { success, data, timestamp }.
 */
export function unwrap<T>(res: { data: { data: T } | T }): T {
  const body = res.data as { data?: T };
  if (body && typeof body === 'object' && 'data' in body) {
    return body.data as T;
  }
  return res.data as T;
}

export const api: AxiosInstance = axios.create({
  baseURL: `${config.apiBaseUrl}${config.apiPathPrefix}`,
  timeout: 15000,
});

api.interceptors.request.use(async (req) => {
  const tokens = await loadTokens();
  if (tokens?.accessToken) {
    req.headers.Authorization = `Bearer ${tokens.accessToken}`;
  }
  return req;
});

type RetryRequest = InternalAxiosRequestConfig & { _retried?: boolean };
let refreshing: Promise<Tokens> | null = null;

async function expireSession(): Promise<void> {
  try {
    await setTokens(null);
  } finally {
    sessionExpired?.();
  }
}

api.interceptors.response.use(
  (res) => res,
  async (err: AxiosError) => {
    const request = err.config as RetryRequest | undefined;
    if (err.response?.status !== 401 || !request || request.url?.startsWith('/auth/')) {
      return Promise.reject(err);
    }
    const tokens = await loadTokens();
    if (!tokens?.refreshToken) {
      await expireSession();
      return Promise.reject(err);
    }
    if (request._retried) {
      await expireSession();
      return Promise.reject(err);
    }
    request._retried = true;
    // A concurrent request may fail after another request already rotated tokens.
    if (request.headers.Authorization !== `Bearer ${tokens.accessToken}`) {
      return api(request);
    }
    if (!refreshing) {
      const version = sessionVersion;
      refreshing = (async () => {
        const response = await axios.post(`${config.apiBaseUrl}${config.apiPathPrefix}/auth/refresh`,
          { refreshToken: tokens.refreshToken }, { timeout: 15000 });
        const next = unwrap<Tokens>(response);
        if (version !== sessionVersion) throw new Error('Session changed during refresh');
        await setTokens(next);
        return next;
      })().finally(() => { refreshing = null; });
    }
    try {
      await refreshing;
    } catch (refreshError) {
      if (isApiError(refreshError) && [401, 403].includes(refreshError.response?.status ?? 0)) {
        await expireSession();
      }
      return Promise.reject(refreshError);
    }
    return api(request);
  },
);

export function isApiError(err: unknown): err is AxiosError<{ message?: string }> {
  return axios.isAxiosError(err);
}

export function errorMessage(err: unknown, fallback: string): string {
  if (isApiError(err)) {
    const data = err.response?.data;
    if (data && typeof data === 'object' && 'message' in data) {
      const m = (data as { message?: unknown }).message;
      if (typeof m === 'string') return m;
      if (Array.isArray(m) && typeof m[0] === 'string') return m[0];
    }
    if (err.message) return err.message;
  }
  return fallback;
}
