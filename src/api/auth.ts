import { api, unwrap } from './client';
import type { components } from './schema';
import { tokenStore } from './tokens';

type DeviceInfo = components['schemas']['DeviceInfo'];

/** Step 1 of login: send the OTP. Returns the request id to pass to `verifyOtp`. */
export function requestOtp(phone: string, channel: 'sms' | 'whatsapp' | 'voice' = 'sms') {
  return unwrap(api.POST('/auth/otp/request', { body: { phone, channel } }));
}

/** Step 2: exchange the code for tokens (persisted) and the signed-in user. */
export async function verifyOtp(args: {
  requestId: string;
  phone: string;
  code: string;
  device: DeviceInfo;
}) {
  const result = await unwrap(
    api.POST('/auth/otp/verify', {
      body: { request_id: args.requestId, phone: args.phone, code: args.code, device: args.device },
    }),
  );
  await tokenStore.set(result);
  return result;
}

/** Revoke the refresh token server-side (best effort) and forget local tokens. */
export async function logout() {
  const tokens = await tokenStore.get();
  if (tokens) {
    await api.POST('/auth/logout', { body: { refresh: tokens.refresh } }).catch(() => undefined);
  }
  await tokenStore.clear();
}
