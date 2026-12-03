import { View } from 'react-native';

import { cn } from '@/lib/cn';

/** The placeholder brand mark (an "O" ring with an orbiting dot), drawn with views. Decorative. */
export function OrbitMark({ size = 48, className }: { size?: number; className?: string }) {
  const ring = Math.max(2, Math.round(size * 0.11));
  const dot = Math.round(size * 0.18);
  // dot centre sits on a circle of radius 0.42·size at 1:30, like the app icon
  const offset = size / 2 + size * 0.42 * Math.SQRT1_2 - dot / 2;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
      className={className}
    >
      <View
        style={{
          position: 'absolute',
          left: size * 0.14,
          top: size * 0.14,
          width: size * 0.72,
          height: size * 0.72,
          borderRadius: size,
          borderWidth: ring,
        }}
        className="border-primary"
      />
      <View
        style={{
          position: 'absolute',
          left: offset,
          top: size - offset - dot,
          width: dot,
          height: dot,
          borderRadius: dot,
        }}
        className={cn('bg-primary')}
      />
    </View>
  );
}
