import { Platform } from 'react-native';

import { chunkedSecureStorage } from '@/lib/secure-storage';

/** Access + refresh JWTs issued by `POST /auth/otp/verify` and `/auth/token/refresh`. */
export interface StoredTokens {
  access: string;
  refresh: string;
  access_expires_at: string;
  refresh_expires_at: string;
}

const KEY = 'orbyt.auth.tokens';

// Keychain/Keystore on device; localStorage on web (expo-secure-store has no web support).
const storage =
  Platform.OS === 'web'
    ? {
        getItem: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
        setItem: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
        removeItem: async (k: string) => globalThis.localStorage?.removeItem(k),
      }
    : chunkedSecureStorage;

let cache: StoredTokens | null | undefined; // undefined = not loaded yet

export const tokenStore = {
  async get(): Promise<StoredTokens | null> {
    if (cache !== undefined) return cache;
    const raw = await storage.getItem(KEY);
    try {
      cache = raw ? (JSON.parse(raw) as StoredTokens) : null;
    } catch {
      cache = null; // corrupted value → treat as signed out
    }
    return cache;
  },
  async set(tokens: StoredTokens): Promise<void> {
    cache = {
      access: tokens.access,
      refresh: tokens.refresh,
      access_expires_at: tokens.access_expires_at,
      refresh_expires_at: tokens.refresh_expires_at,
    };
    await storage.setItem(KEY, JSON.stringify(cache));
  },
  async clear(): Promise<void> {
    cache = null;
    await storage.removeItem(KEY);
  },
  /** Test helper: forget the in-memory copy so the next get() reads storage. */
  resetCache() {
    cache = undefined;
  },
};
