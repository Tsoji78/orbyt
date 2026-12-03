import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';

export default function RiderHome() {
  return (
    <Screen title="Where to?" subtitle="Find a driver already heading your way.">
      <Button label="Search rides" onPress={() => {}} />
      <Button
        label="Open a booking (demo)"
        variant="secondary"
        onPress={() =>
          router.push({ pathname: '/bookings/[bookingId]', params: { bookingId: 'demo' } })
        }
      />
    </Screen>
  );
}
