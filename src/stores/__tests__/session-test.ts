import {
  entryHref,
  initialSessionState,
  routeAccess,
  useSession,
  type SessionState,
} from '../session';

const state = (over: Partial<SessionState>): SessionState => ({ ...initialSessionState, ...over });

describe('entryHref', () => {
  it('waits while the session is loading', () => {
    expect(entryHref(state({ status: 'loading' }))).toBeNull();
  });

  it('sends signed-out users to welcome', () => {
    expect(entryHref(state({ status: 'signedOut' }))).toBe('/welcome');
  });

  it('sends signed-in users without onboarding to onboarding', () => {
    expect(entryHref(state({ status: 'signedIn', onboardingComplete: false }))).toBe('/onboarding');
  });

  it('sends onboarded users to the home for their mode', () => {
    expect(entryHref(state({ status: 'signedIn', onboardingComplete: true }))).toBe('/home');
    expect(entryHref(state({ status: 'signedIn', onboardingComplete: true, mode: 'driver' }))).toBe(
      '/driver',
    );
  });
});

describe('routeAccess', () => {
  it('only exposes auth screens when signed out', () => {
    expect(routeAccess(state({ status: 'signedOut' }))).toEqual({
      auth: true,
      onboarding: false,
      rider: false,
      driver: false,
      shared: false,
    });
  });

  it('only exposes onboarding until it is complete', () => {
    const a = routeAccess(state({ status: 'signedIn', onboardingComplete: false }));
    expect(a.onboarding).toBe(true);
    expect(a.rider || a.driver || a.shared || a.auth).toBe(false);
  });

  it('exposes the app groups once onboarded', () => {
    const a = routeAccess(state({ status: 'signedIn', onboardingComplete: true }));
    expect(a).toMatchObject({
      auth: false,
      onboarding: false,
      rider: true,
      driver: true,
      shared: true,
    });
  });
});

describe('useSession (stubbed flow)', () => {
  beforeEach(() => useSession.setState(initialSessionState));

  it('goes loading → signedOut → signedIn → onboarded, and back on sign out', async () => {
    await useSession.getState().hydrate();
    expect(useSession.getState().status).toBe('signedOut');

    useSession.getState().signIn();
    useSession.getState().completeOnboarding();
    useSession.getState().setMode('driver');
    expect(entryHref(useSession.getState())).toBe('/driver');

    useSession.getState().signOut();
    expect(useSession.getState()).toMatchObject({
      status: 'signedOut',
      onboardingComplete: false,
      mode: 'rider',
    });
  });
});
