import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';

/** STUB: SOS confirm + call 112 + alert Orbyt safety and emergency contacts. */
export default function Sos() {
  return (
    <Screen title="Emergency" subtitle="Alert Orbyt safety and your emergency contacts.">
      <Button label="Close" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
