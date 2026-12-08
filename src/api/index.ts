/**
 * Typed API layer generated from api/openapi.yaml.
 *  - `api`        typed client: api.GET('/me'), api.POST('/bookings', {...})
 *  - `unwrap`     result → data or thrown ApiError
 *  - `queries`    TanStack Query hooks for common resources
 * Regenerate types after editing the spec: `npm run api:types`.
 */
export {
  api,
  createApiClient,
  idempotencyKey,
  idempotent,
  onSessionExpired,
  unwrap,
} from './client';
export { logout, requestOtp, verifyOtp } from './auth';
export { ApiError, isApiError, type Problem, type ProblemCode } from './errors';
export * from './queries';
export type { components, operations, paths } from './schema';
export { tokenStore, type StoredTokens } from './tokens';
