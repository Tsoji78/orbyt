import { ApiError } from '../errors';
import { createApiClient, onSessionExpired, unwrap } from '../client';
import { tokenStore } from '../tokens';

jest.mock('expo-crypto', () => ({ randomUUID: () => '00000000-0000-4000-8000-000000000000' }));

const BASE = 'http://api.test/api/v1';
const tokens = (n: number) => ({
  access: `access-${n}`,
  refresh: `refresh-${n}`,
  access_expires_at: '2026-12-08T08:00:00Z',
  refresh_expires_at: '2027-01-07T08:00:00Z',
});
const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

const me = { id: 'u1', display_name: 'Amaka' };

/** A fake server: `/me` accepts only `validAccess`; refresh issues tokens(2). */
function fakeServer(opts: { validAccess: string; refreshOk?: boolean }) {
  const calls: { url: string; auth: string | null; body?: string }[] = [];
  const fetchImpl = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const body = req.method === 'GET' ? undefined : await req.clone().text();
    calls.push({ url: req.url, auth: req.headers.get('Authorization'), body });
    const path = new URL(req.url).pathname;
    if (path.endsWith('/auth/token/refresh')) {
      return opts.refreshOk === false
        ? json(401, { type: 'about:blank', title: 'x', status: 401, code: 'token_invalid' })
        : json(200, tokens(2));
    }
    if (req.headers.get('Authorization') !== `Bearer ${opts.validAccess}`) {
      return json(
        401,
        { type: 'about:blank', title: 'Expired', status: 401, code: 'token_expired' },
        'application/problem+json',
      );
    }
    if (path.endsWith('/bookings')) return json(201, { id: 'b1', echoed: body });
    return json(200, me);
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

beforeEach(async () => {
  tokenStore.resetCache();
  await tokenStore.clear();
});

describe('api client auth', () => {
  it('attaches the bearer token', async () => {
    await tokenStore.set(tokens(1));
    const { fetchImpl, calls } = fakeServer({ validAccess: 'access-1' });
    const client = createApiClient(BASE, fetchImpl);
    await expect(unwrap(client.GET('/me'))).resolves.toMatchObject(me);
    expect(calls[0]?.auth).toBe('Bearer access-1');
  });

  it('does not send a token to public auth endpoints', async () => {
    await tokenStore.set(tokens(1));
    const { fetchImpl, calls } = fakeServer({ validAccess: 'access-1' });
    const client = createApiClient(BASE, fetchImpl);
    await client.POST('/auth/otp/request', { body: { phone: '+2348031234567' } });
    expect(calls[0]?.auth).toBeNull();
  });

  it('on 401 refreshes once, stores the new pair and replays the request with its body', async () => {
    await tokenStore.set(tokens(1));
    const { fetchImpl, calls } = fakeServer({ validAccess: 'access-2' });
    const client = createApiClient(BASE, fetchImpl);

    const booking = await unwrap(
      client.POST('/bookings', {
        body: { match_token: 'mt', seats: 1 },
        params: { header: { 'Idempotency-Key': 'k1' } },
      }),
    );
    expect(booking).toMatchObject({ id: 'b1' });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual([
      '/api/v1/bookings',
      '/api/v1/auth/token/refresh',
      '/api/v1/bookings',
    ]);
    expect(calls[2]?.auth).toBe('Bearer access-2');
    expect(calls[2]?.body).toBe(calls[0]?.body); // replayed body intact
    expect((await tokenStore.get())?.refresh).toBe('refresh-2');
  });

  it('shares one refresh between concurrent 401s', async () => {
    await tokenStore.set(tokens(1));
    const { fetchImpl, calls } = fakeServer({ validAccess: 'access-2' });
    const client = createApiClient(BASE, fetchImpl);
    await Promise.all([
      unwrap(client.GET('/me')),
      unwrap(client.GET('/me')),
      unwrap(client.GET('/me')),
    ]);
    expect(calls.filter((c) => c.url.endsWith('/auth/token/refresh'))).toHaveLength(1);
  });

  it('when refresh fails: clears tokens, notifies listeners, surfaces the 401', async () => {
    await tokenStore.set(tokens(1));
    const { fetchImpl } = fakeServer({ validAccess: 'access-2', refreshOk: false });
    const client = createApiClient(BASE, fetchImpl);
    const expired = jest.fn();
    const off = onSessionExpired(expired);

    const err = await unwrap(client.GET('/me')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect((err as ApiError).code).toBe('token_expired');
    expect(expired).toHaveBeenCalledTimes(1);
    expect(await tokenStore.get()).toBeNull();
    off();
  });
});

describe('unwrap', () => {
  it('maps problem+json to ApiError with code and field errors', async () => {
    const fetchImpl = (async () =>
      json(
        422,
        {
          type: 'about:blank',
          title: 'Invalid',
          status: 422,
          code: 'validation_error',
          errors: { phone: ['Enter a Nigerian mobile number'] },
        },
        'application/problem+json',
      )) as unknown as typeof fetch;
    const client = createApiClient(BASE, fetchImpl);
    const err = (await unwrap(
      client.POST('/auth/otp/request', { body: { phone: '+2348031234567' } }),
    ).catch((e: unknown) => e)) as ApiError;
    expect(err.is('validation_error')).toBe(true);
    expect(err.fieldErrors.phone).toEqual(['Enter a Nigerian mobile number']);
  });

  it('maps DRF default { detail } errors', async () => {
    const fetchImpl = (async () => json(403, { detail: 'Not allowed' })) as unknown as typeof fetch;
    const err = (await unwrap(createApiClient(BASE, fetchImpl).GET('/config')).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(err.status).toBe(403);
    expect(err.message).toBe('Not allowed');
  });

  it('maps network failures to status 0 / network_error', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    const err = (await unwrap(createApiClient(BASE, fetchImpl).GET('/config')).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(err.status).toBe(0);
    expect(err.code).toBe('network_error');
  });
});
