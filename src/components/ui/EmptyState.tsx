import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { cn } from '@/lib/cn';

import { Button } from './Button';
import { OrbitMark } from './OrbitMark';

export interface EmptyStateProps {
  title: string;
  message?: string;
  /** Decorative illustration; defaults to the Orbyt mark. */
  icon?: ReactNode;
  action?: { label: string; onPress: () => void };
  className?: string;
}

export function EmptyState({ title, message, icon, action, className }: EmptyStateProps) {
  return (
    <View className={cn('items-center justify-center gap-3 px-6 py-10', className)}>
      <View
        className="mb-2 h-20 w-20 items-center justify-center rounded-full bg-primary-subtle"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {icon ?? <OrbitMark size={44} />}
      </View>
      <Text
        accessibilityRole="header"
        className="text-center font-semibold text-lg text-foreground"
      >
        {title}
      </Text>
      {message ? (
        <Text className="text-center text-base text-foreground-muted">{message}</Text>
      ) : null}
      {action ? (
        <Button label={action.label} onPress={action.onPress} size="sm" className="mt-2" />
      ) : null}
    </View>
  );
}
