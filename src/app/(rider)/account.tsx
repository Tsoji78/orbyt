import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { ModeToggle } from '@/components/ModeToggle';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useSession } from '@/stores/session';

export default function Account() {
  const signOut = useSession((s) => s.signOut);
  return (
    <Screen title="Account">
      <View className="gap-2">
        <Text className="font-medium text-sm text-foreground-muted">Mode</Text>
        <ModeToggle />
      </View>
      {/* No manual navigation: the Stack.Protected guards send a signed-out user to welcome. */}
      <Button label="Sign out" variant="ghost" onPress={signOut} />
      {__DEV__ ? (
        <Button
          label="Component gallery (dev)"
          variant="ghost"
          size="sm"
          onPress={() => router.push('/dev/components')}
        />
      ) : null}
    </Screen>
  );
}
