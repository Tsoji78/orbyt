import { create } from 'zustand';

/**
 * Auth + onboarding state that drives the root navigator.
 * STUB: `hydrate`, `signIn` and `completeOnboarding` fake the flow until Supabase
 * phone-OTP auth and the profile/KYC checks are wired in.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';
export type AppMode = 'rider' | 'driver';

export interface SessionState {
  status: AuthStatus;
  onboardingComplete: boolean;
  mode: AppMode;
}

interface SessionActions {
  hydrate: () => Promise<void>;
  signIn: () => void;
  completeOnboarding: () => void;
  setMode: (mode: AppMode) => void;
  signOut: () => void;
}

export const initialSessionState: SessionState = {
  status: 'loading',
  onboardingComplete: false,
  mode: 'rider',
};

export const useSession = create<SessionState & SessionActions>()((set) => ({
  ...initialSessionState,
  hydrate: async () => {
    // TODO: read the persisted Supabase session + profile (onboarding/KYC) here.
    set({ status: 'signedOut', onboardingComplete: false });
  },
  signIn: () => set({ status: 'signedIn' }),
  completeOnboarding: () => set({ onboardingComplete: true }),
  setMode: (mode) => set({ mode }),
  signOut: () => set({ ...initialSessionState, status: 'signedOut' }),
}));

/** Which route groups are reachable. Pure, so the redirect rules are unit-tested. */
export function routeAccess(s: SessionState) {
  const signedIn = s.status === 'signedIn';
  const ready = signedIn && s.onboardingComplete;
  return {
    auth: s.status === 'signedOut',
    onboarding: signedIn && !s.onboardingComplete,
    rider: ready,
    driver: ready,
    shared: ready,
  };
}

/** Where `/` should send the user. `null` while the session is still loading. */
export function entryHref(s: SessionState) {
  switch (s.status) {
    case 'loading':
      return null;
    case 'signedOut':
      return '/welcome' as const;
    case 'signedIn':
      if (!s.onboardingComplete) return '/onboarding' as const;
      return s.mode === 'driver' ? ('/driver' as const) : ('/home' as const);
  }
}
