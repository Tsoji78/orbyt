import type { PropsWithChildren } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface ScreenProps extends PropsWithChildren {
  title?: string;
  subtitle?: string;
}

/** Placeholder screen shell used by the scaffolded routes. */
export function Screen({ title, subtitle, children }: ScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      <View className="flex-1 gap-4 px-5 pt-6">
        {title ? <Text className="font-bold text-3xl text-foreground">{title}</Text> : null}
        {subtitle ? (
          <Text className="font-sans text-base text-foreground-muted">{subtitle}</Text>
        ) : null}
        {children}
      </View>
    </SafeAreaView>
  );
}
