import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useSession } from '@/stores/session';

export default function DriverHome() {
  const setMode = useSession((s) => s.setMode);
  return (
    <Screen title="Today" subtitle="Your next trip and seat requests will show here.">
      <Button
        label="Switch to rider mode"
        variant="secondary"
        onPress={() => {
          setMode('rider');
          router.replace('/home');
        }}
      />
    </Screen>
  );
}
