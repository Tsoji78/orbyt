import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { cn } from '@/lib/cn';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Back handler. Defaults to router.back() when there is history; `false` hides the button. */
  onBack?: (() => void) | false;
  /** Trailing action(s), e.g. an icon button. Give them their own accessibility labels. */
  right?: ReactNode;
  /** Large title (screen top) vs. compact bar. */
  large?: boolean;
  className?: string;
}

function Chevron() {
  return (
    <View
      className="ml-1 h-3 w-3 -rotate-45 border-l-2 border-t-2 border-foreground"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
  large = false,
  className,
}: ScreenHeaderProps) {
  const back =
    onBack === false ? null : (onBack ?? (router.canGoBack() ? () => router.back() : null));

  return (
    <View className={cn('gap-1 px-5 pb-3 pt-2', className)}>
      <View className="min-h-11 flex-row items-center gap-2">
        {back ? (
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={4}
            className="-ml-3 h-11 w-11 items-center justify-center rounded-full active:bg-surface"
          >
            <Chevron />
          </Pressable>
        ) : null}
        {large ? <View className="flex-1" /> : null}
        {!large ? (
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            className="flex-1 font-semibold text-lg text-foreground"
          >
            {title}
          </Text>
        ) : null}
        {right ? <View className="flex-row items-center gap-1">{right}</View> : null}
      </View>
      {large ? (
        <Text accessibilityRole="header" className="font-bold text-3xl text-foreground">
          {title}
        </Text>
      ) : null}
      {subtitle ? <Text className="text-base text-foreground-muted">{subtitle}</Text> : null}
    </View>
  );
}
