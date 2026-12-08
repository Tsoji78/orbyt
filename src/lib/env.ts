/**
 * Public runtime config. Expo inlines EXPO_PUBLIC_* only for static `process.env.NAME`
 * access, so each variable is read explicitly (no destructuring / bracket access).
 */
export const env = {
  /** Django API base, including the version prefix, e.g. http://192.168.1.10:8000/api/v1 */
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
  googleMapsKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '',
  paystackPublicKey: process.env.EXPO_PUBLIC_PAYSTACK_PUBLIC_KEY ?? '',
} as const;

export type Env = typeof env;

/** Names of required variables that are empty, for a dev-time warning. */
export function missingEnv(values: Env = env): (keyof Env)[] {
  return (Object.keys(values) as (keyof Env)[]).filter((k) => values[k].length === 0);
}
