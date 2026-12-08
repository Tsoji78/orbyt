import * as Crypto from 'expo-crypto';
import createClient from 'openapi-fetch';

import { env } from '@/lib/env';

import { ApiError, toProblem } from './errors';
import type { paths } from './schema';
import { tokenStore, type StoredTokens } from './tokens';

/** Fired when refresh fails: the session is gone and the app must sign the user out. */
type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();
export function onSessionExpired(listener: SessionExpiredListener) {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

const NO_AUTH_PATHS = ['/auth/otp/request', '/auth/otp/verify', '/auth/token/refresh', '/config'];
const isNoAuth = (url: string) => NO_AUTH_PATHS.some((p) => new URL(url).pathname.endsWith(p));

// One refresh at a time: concurrent 401s all wait for the same promise.
let refreshing: Promise<StoredTokens | null> | null = null;

async function refreshTokens(
  baseUrl: string,
  fetchImpl: typeof fetch,
): Promise<StoredTokens | null> {
  const current = await tokenStore.get();
  if (!current) return null;
  const res = await fetchImpl(`${baseUrl}/auth/token/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: current.refresh }),
  });
  if (!res.ok) return null;
  const next = (await res.json()) as StoredTokens;
  await tokenStore.set(next);
  return next;
}

function refreshOnce(baseUrl: string, fetchImpl: typeof fetch) {
  refreshing ??= refreshTokens(baseUrl, fetchImpl)
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function withAuth(request: Request): Promise<Request> {
  if (isNoAuth(request.url)) return request;
  const tokens = await tokenStore.get();
  if (tokens) request.headers.set('Authorization', `Bearer ${tokens.access}`);
  return request;
}

/**
 * fetch wrapper: adds the bearer token, and on a 401 refreshes once (single-flight) and
 * replays the original request. A failed refresh clears tokens and notifies listeners.
 */
export function createAuthFetch(baseUrl: string, fetchImpl: typeof fetch = globalThis.fetch) {
  return async (input: Request): Promise<Response> => {
    const replay = input.clone(); // body can only be read once
    const res = await fetchImpl(await withAuth(input));
    if (res.status !== 401 || isNoAuth(input.url)) return res;

    const next = await refreshOnce(baseUrl, fetchImpl);
    if (!next) {
      await tokenStore.clear();
      sessionExpiredListeners.forEach((l) => l());
      return res;
    }
    return fetchImpl(await withAuth(replay));
  };
}

export function createApiClient(baseUrl: string = env.apiUrl, fetchImpl?: typeof fetch) {
  return createClient<paths>({
    baseUrl,
    fetch: createAuthFetch(baseUrl, fetchImpl),
    headers: { Accept: 'application/json' },
  });
}

/** The app-wide typed client: `api.GET('/me')`, `api.POST('/bookings', { ... })`. */
export const api = createApiClient();

/** Fresh UUID for the `Idempotency-Key` header. Reuse the same key when retrying one action. */
export const idempotencyKey = () => Crypto.randomUUID();

/** `{ header: { 'Idempotency-Key': ... } }` for state-changing calls. */
export const idempotent = (key: string = idempotencyKey()) => ({
  header: { 'Idempotency-Key': key },
});

type Result<T> = { data?: T; error?: unknown; response: Response };

/**
 * Turn an openapi-fetch result into data or a thrown ApiError (what TanStack Query wants).
 * Network failures surface as ApiError(status 0, code 'network_error').
 */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  let result: Result<T>;
  try {
    result = await call;
  } catch (e) {
    throw new ApiError(0, null, e instanceof Error ? e.message : 'Network error');
  }
  if (result.error !== undefined || !result.response.ok) {
    throw new ApiError(result.response.status, toProblem(result.error, result.response.status));
  }
  return result.data as T;
}
