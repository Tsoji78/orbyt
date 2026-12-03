import { useEffect, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, View, type DimensionValue } from 'react-native';

import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/ThemeProvider';

/** True when the OS asks for reduced motion; skeletons then stay static. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  className?: string;
}

/** A pulsing placeholder block. Decorative: wrap groups in <SkeletonGroup> for the label. */
export function Skeleton({ width = '100%', height = 16, radius = 8, className }: SkeletonProps) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  // Lazily created once; useState avoids reading a ref during render.
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduce) {
      opacity.setValue(0.7);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // NativeWind only styles core components, not Animated.View, so colour comes via style.
      style={{ width, height, borderRadius: radius, opacity, backgroundColor: colors.border }}
      className={className}
    />
  );
}

/** Announces "Loading" once for a block of skeletons. */
export function SkeletonGroup({
  label = 'Loading',
  children,
  className,
}: PropsWithChildren<{ label?: string; className?: string }>) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      className={cn('gap-2', className)}
    >
      {children}
    </View>
  );
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <View className={cn('gap-2', className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={12} width={i === lines - 1 && lines > 1 ? '60%' : '100%'} />
      ))}
    </View>
  );
}

/** Matches a trip/booking card: avatar + two lines + a price. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <SkeletonGroup
      className={cn('rounded-lg border border-border bg-surface-elevated p-4', className)}
    >
      <View className="flex-row items-center gap-3">
        <Skeleton width={44} height={44} radius={22} />
        <View className="flex-1 gap-2">
          <Skeleton height={14} width="70%" />
          <Skeleton height={12} width="45%" />
        </View>
        <Skeleton width={56} height={18} />
      </View>
    </SkeletonGroup>
  );
}
