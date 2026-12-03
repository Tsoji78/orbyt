import type { PropsWithChildren } from 'react';
import { Pressable, View, type PressableProps } from 'react-native';

import { cn } from '@/lib/cn';

export type CardVariant = 'elevated' | 'outline' | 'filled';

const variants: Record<CardVariant, string> = {
  elevated: 'bg-surface-elevated border border-border shadow-sm shadow-black/10',
  outline: 'bg-transparent border border-border',
  filled: 'bg-surface',
};

export interface CardProps extends PropsWithChildren {
  variant?: CardVariant;
  /** Makes the whole card a button (min 44pt tall). Requires an accessibilityLabel. */
  onPress?: PressableProps['onPress'];
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
  testID?: string;
}

export function Card({
  variant = 'elevated',
  onPress,
  accessibilityLabel,
  accessibilityHint,
  className,
  children,
  testID,
}: CardProps) {
  const classes = cn('rounded-lg p-4', variants[variant], className);

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        className={cn(classes, 'min-h-11 active:opacity-80')}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} accessibilityLabel={accessibilityLabel} className={classes}>
      {children}
    </View>
  );
}
