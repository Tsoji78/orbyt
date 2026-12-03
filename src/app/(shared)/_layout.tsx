import { Stack } from 'expo-router';

/** Screens used by both riders and drivers (live booking, chat, SOS, ...). */
export default function SharedLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="bookings/[bookingId]" />
      <Stack.Screen name="sos" options={{ presentation: 'fullScreenModal' }} />
    </Stack>
  );
}
