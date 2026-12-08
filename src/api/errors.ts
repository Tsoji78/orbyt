import type { components } from './schema';

export type Problem = components['schemas']['Problem'];

/** Known `Problem.code` values the app branches on (the server may send others). */
export type ProblemCode =
  | 'validation_error'
  | 'token_expired'
  | 'token_invalid'
  | 'forbidden'
  | 'account_suspended'
  | 'not_found'
  | 'rate_limited'
  | 'otp_invalid'
  | 'otp_expired'
  | 'kyc_required'
  | 'invalid_transition'
  | 'seat_unavailable'
  | 'match_expired'
  | 'quote_changed'
  | 'overlapping_booking'
  | 'not_eligible'
  | 'insufficient_funds'
  | 'request_expired'
  | 'pin_incorrect'
  | 'pin_locked'
  | 'grace_period_running'
  | 'outside_service_area'
  | 'network_error'
  | 'unknown_error';

/** Thrown by `unwrap()` for any non-2xx response or network failure. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ProblemCode | (string & {});
  readonly problem: Problem | null;

  constructor(status: number, problem: Problem | null, fallbackMessage?: string) {
    super(problem?.detail ?? problem?.title ?? fallbackMessage ?? `Request failed (${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
    this.code = problem?.code ?? (status === 0 ? 'network_error' : 'unknown_error');
  }

  /** Per-field validation messages, e.g. `fieldErrors.phone?.[0]`. */
  get fieldErrors(): Record<string, string[]> {
    return this.problem?.errors ?? {};
  }

  is(code: ProblemCode): boolean {
    return this.code === code;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** Best-effort parse of an RFC 9457 body; tolerates non-JSON error pages from proxies. */
export function toProblem(body: unknown, status: number): Problem | null {
  if (body && typeof body === 'object' && 'code' in body) return body as Problem;
  if (body && typeof body === 'object' && 'detail' in body) {
    // DRF's default `{ "detail": "..." }` shape, before the problem+json handler is wired
    return {
      type: 'about:blank',
      title: String((body as { detail: unknown }).detail),
      status,
      code: 'unknown_error',
    };
  }
  return null;
}
