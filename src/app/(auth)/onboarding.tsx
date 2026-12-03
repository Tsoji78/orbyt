import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useSession } from '@/stores/session';

/** STUB: profile, NIN/selfie, emergency contact, permissions (see docs/ARCHITECTURE.md R1). */
export default function Onboarding() {
  const completeOnboarding = useSession((s) => s.completeOnboarding);
  return (
    <Screen title="Set up your profile" subtitle="Name, photo, ID check and emergency contact.">
      <Button
        label="Finish onboarding (stub)"
        onPress={() => {
          completeOnboarding();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
