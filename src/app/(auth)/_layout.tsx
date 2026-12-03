import { Stack } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';

import { routeAccess, useSession } from '@/stores/session';

export default function AuthLayout() {
  const access = useSession(
    useShallow((s) =>
      routeAccess({ status: s.status, onboardingComplete: s.onboardingComplete, mode: s.mode }),
    ),
  );
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={access.auth}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="phone" />
      </Stack.Protected>
      <Stack.Protected guard={access.onboarding}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
    </Stack>
  );
}
