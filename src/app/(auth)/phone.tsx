import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useSession } from '@/stores/session';

/** STUB: phone + OTP entry. Signs in immediately until Supabase phone auth is wired. */
export default function Phone() {
  const signIn = useSession((s) => s.signIn);
  return (
    <Screen title="Your phone number" subtitle="We'll text you a 6-digit code.">
      <Button
        label="Sign in (stub)"
        onPress={() => {
          signIn();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
