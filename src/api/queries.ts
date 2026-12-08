import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, idempotent, unwrap } from './client';
import type { components } from './schema';

type Schemas = components['schemas'];
export type Me = Schemas['Me'];
export type Booking = Schemas['Booking'];
export type BookingStatus = Schemas['BookingStatus'];
export type MatchResult = Schemas['MatchResult'];
export type Wallet = Schemas['Wallet'];
export type FareQuote = Schemas['FareQuote'];

/** Central query keys so mutations invalidate the right caches. */
export const queryKeys = {
  me: ['me'] as const,
  config: ['config'] as const,
  wallet: ['wallet'] as const,
  walletTransactions: ['wallet', 'transactions'] as const,
  bookings: (role: 'rider' | 'driver', scope: string) => ['bookings', role, scope] as const,
  booking: (id: string) => ['booking', id] as const,
  driverTrip: (id: string) => ['driver', 'trip', id] as const,
};

export const useMe = () =>
  useQuery({ queryKey: queryKeys.me, queryFn: () => unwrap(api.GET('/me')) });

export const useAppConfig = () =>
  useQuery({
    queryKey: queryKeys.config,
    queryFn: () => unwrap(api.GET('/config')),
    staleTime: 10 * 60_000,
  });

export const useWallet = () =>
  useQuery({ queryKey: queryKeys.wallet, queryFn: () => unwrap(api.GET('/wallet')) });

export const useBookings = (
  role: 'rider' | 'driver' = 'rider',
  scope: 'active' | 'upcoming' | 'past' | 'all' = 'all',
) =>
  useQuery({
    queryKey: queryKeys.bookings(role, scope),
    queryFn: () => unwrap(api.GET('/bookings', { params: { query: { role, scope } } })),
  });

export const useBooking = (bookingId: string) =>
  useQuery({
    queryKey: queryKeys.booking(bookingId),
    queryFn: () => unwrap(api.GET('/bookings/{bookingId}', { params: { path: { bookingId } } })),
    enabled: !!bookingId,
  });

/** Search is a POST but has no side effects: a mutation keeps results tied to the form. */
export const useSearchTrips = () =>
  useMutation({
    mutationFn: (body: Schemas['SearchRequest']) => unwrap(api.POST('/search/trips', { body })),
  });

export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    // Caller passes a stable idempotency key so a retry never double-books.
    mutationFn: ({ body, key }: { body: Schemas['BookingCreate']; key: string }) =>
      unwrap(api.POST('/bookings', { body, params: idempotent(key) })),
    onSuccess: (booking) => {
      qc.setQueryData(queryKeys.booking(booking.id), booking);
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: queryKeys.wallet }); // hold placed
    },
  });
}

/**
 * Booking state transitions (§2). Every action returns the updated booking, which
 * replaces the cache entry; wallet and lists are refreshed because holds/captures move.
 */
export function useBookingAction(bookingId: string) {
  const qc = useQueryClient();
  const path = { bookingId };
  const settle = (booking: Booking) => {
    qc.setQueryData(queryKeys.booking(bookingId), booking);
    void qc.invalidateQueries({ queryKey: ['bookings'] });
    void qc.invalidateQueries({ queryKey: queryKeys.wallet });
    return booking;
  };
  type Loc = Schemas['LocationStamp'];

  return {
    cancel: useMutation({
      mutationFn: ({ body, key }: { body: Schemas['CancelInput']; key: string }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/cancel', { params: { path, ...idempotent(key) }, body }),
        ).then(settle),
    }),
    accept: useMutation({
      mutationFn: ({ key }: { key: string }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/accept', { params: { path, ...idempotent(key) } }),
        ).then(settle),
    }),
    decline: useMutation({
      mutationFn: ({ key, reason }: { key: string; reason?: string }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/decline', {
            params: { path, ...idempotent(key) },
            body: { reason },
          }),
        ).then(settle),
    }),
    arrived: useMutation({
      mutationFn: ({ key, body }: { key: string; body: Loc }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/arrived', { params: { path, ...idempotent(key) }, body }),
        ).then(settle),
    }),
    verifyPin: useMutation({
      mutationFn: ({ key, body }: { key: string; body: Schemas['PinInput'] }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/verify-pin', {
            params: { path, ...idempotent(key) },
            body,
          }),
        ).then(settle),
    }),
    noShow: useMutation({
      mutationFn: ({ key, body }: { key: string; body: Loc }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/no-show', { params: { path, ...idempotent(key) }, body }),
        ).then(settle),
    }),
    dropOff: useMutation({
      mutationFn: ({ key, body }: { key: string; body: Loc }) =>
        unwrap(
          api.POST('/bookings/{bookingId}/drop-off', {
            params: { path, ...idempotent(key) },
            body,
          }),
        ).then(settle),
    }),
  };
}
