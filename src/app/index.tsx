import { Redirect } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';

import { entryHref, useSession } from '@/stores/session';

/** `/` is a pure redirect: auth → onboarding → rider home or driver home. */
export default function Index() {
  const href = useSession(
    useShallow((s) =>
      entryHref({ status: s.status, onboardingComplete: s.onboardingComplete, mode: s.mode }),
    ),
  );
  if (!href) return null;
  return <Redirect href={href} />;
}
