import { Text, View } from 'react-native';

import { cn } from '@/lib/cn';

import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message = "We couldn't load this. Check your connection and try again.",
  onRetry,
  retryLabel = 'Try again',
  retrying = false,
  className,
}: ErrorStateProps) {
  return (
    <View className={cn('items-center justify-center gap-3 px-6 py-10', className)}>
      <View
        className="mb-2 h-20 w-20 items-center justify-center rounded-full bg-danger/15"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text className="font-bold text-4xl text-danger">!</Text>
      </View>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="items-center gap-2"
      >
        <Text className="text-center font-semibold text-lg text-foreground">{title}</Text>
        <Text className="text-center text-base text-foreground-muted">{message}</Text>
      </View>
      {onRetry ? (
        <Button
          label={retryLabel}
          onPress={onRetry}
          loading={retrying}
          variant="secondary"
          size="sm"
          className="mt-2"
        />
      ) : null}
    </View>
  );
}
