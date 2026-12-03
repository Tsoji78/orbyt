import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';

export default function Welcome() {
  return (
    <Screen
      title="Orbyt"
      subtitle="Share the ride to work across Abuja. Split the fuel, not the bill."
    >
      <View className="flex-1" />
      <View className="pb-10">
        <Button label="Continue with phone" onPress={() => router.push('/phone')} />
      </View>
    </Screen>
  );
}
