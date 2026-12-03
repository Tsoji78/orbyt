import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useSession } from '@/stores/session';

export default function Account() {
  const setMode = useSession((s) => s.setMode);
  const signOut = useSession((s) => s.signOut);
  return (
    <Screen title="Account">
      <Button
        label="Switch to driver mode"
        variant="secondary"
        onPress={() => {
          setMode('driver');
          router.replace('/driver');
        }}
      />
      <Button
        label="Sign out"
        variant="ghost"
        onPress={() => {
          signOut();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
