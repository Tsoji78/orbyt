import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';

/** STUB: status-driven live booking screen (docs/ARCHITECTURE.md §2, §8). */
export default function BookingDetail() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return (
    <Screen title="Booking" subtitle={`Booking ${bookingId}`}>
      <Button
        label="SOS"
        onPress={() => router.push({ pathname: '/sos', params: { bookingId } })}
      />
      <Button label="Back" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
