import { useNetInfo } from '@react-native-community/netinfo';
import { Text, View } from 'react-native';

import { cn } from '@/lib/cn';

export interface OfflineBannerViewProps {
  visible: boolean;
  message?: string;
  className?: string;
}

/** Presentational banner; use `OfflineBanner` for the NetInfo-connected version. */
export function OfflineBannerView({
  visible,
  message = "You're offline. We'll keep trying and sync when you're back.",
  className,
}: OfflineBannerViewProps) {
  if (!visible) return null;
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={message}
      pointerEvents="none"
      className={cn('flex-row items-center gap-2 bg-foreground px-4 py-2.5', className)}
    >
      <View className="h-2 w-2 rounded-full bg-warning" />
      <Text className="flex-1 font-medium text-sm text-background">{message}</Text>
    </View>
  );
}

/**
 * Shows while the device has no connection. `isInternetReachable === null` means "not yet
 * known", so it only counts as offline when NetInfo says so explicitly.
 */
export function OfflineBanner({ className }: { className?: string }) {
  const { isConnected, isInternetReachable } = useNetInfo();
  const offline = isConnected === false || isInternetReachable === false;
  return <OfflineBannerView visible={offline} className={className} />;
}
