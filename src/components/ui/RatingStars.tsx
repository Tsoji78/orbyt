import { Pressable, Text, View, type AccessibilityActionEvent } from 'react-native';

import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/ThemeProvider';

export type RatingSize = 'sm' | 'md' | 'lg';

const glyph: Record<RatingSize, number> = { sm: 14, md: 20, lg: 32 };
const MAX = 5;

export interface RatingStarsProps {
  /** 0–5; display mode supports fractions (4.6). */
  value: number;
  /** When set, the stars become an input (each star a 44pt target; adjustable for screen readers). */
  onChange?: (value: number) => void;
  size?: RatingSize;
  /** Number of ratings, appended to the label/text: "4.6 (128)". */
  count?: number;
  showValue?: boolean;
  className?: string;
}

const clamp = (v: number) => Math.min(MAX, Math.max(0, v));

function Star({
  fill,
  px,
  color,
  empty,
}: {
  fill: number;
  px: number;
  color: string;
  empty: string;
}) {
  // The empty and filled glyphs sit in identical fixed, centred boxes so a partial fill
  // (clipping the filled glyph's box) lines up exactly with the outline underneath.
  const box = { width: px * 1.15, height: px * 1.25 };
  // The ★ ink covers roughly the middle 80% of its box; map the fraction onto the ink so
  // 3.3 visibly fills ~30% of the 4th star instead of a sliver of empty side-bearing.
  const clip = fill >= 1 ? box.width : box.width * (0.1 + 0.8 * fill);
  const glyph = {
    ...box,
    fontSize: px,
    lineHeight: px * 1.25,
    textAlign: 'center' as const,
    includeFontPadding: false,
  };
  return (
    <View style={box}>
      <Text style={[glyph, { color: empty }]}>★</Text>
      {fill > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            height: box.height,
            width: clip,
            overflow: 'hidden',
          }}
        >
          <Text style={[glyph, { color }]}>★</Text>
        </View>
      ) : null}
    </View>
  );
}

export function RatingStars({
  value,
  onChange,
  size = 'md',
  count,
  showValue = false,
  className,
}: RatingStarsProps) {
  const { colors } = useTheme();
  const v = clamp(value);
  const px = glyph[size];
  const shown = Math.round(v * 10) / 10;
  const interactive = !!onChange;

  const stars = Array.from({ length: MAX }, (_, i) => {
    // display: fractional fill (4.6 → 4 full stars + 60% of the 5th); input: whole stars
    const fill = interactive ? (i < Math.round(v) ? 1 : 0) : Math.min(1, Math.max(0, v - i));
    const star = <Star fill={fill} px={px} color={colors.rating} empty={colors.border} />;
    if (!interactive) return <View key={i}>{star}</View>;
    return (
      <Pressable
        key={i}
        onPress={() => onChange(i + 1)}
        // Grouped under the adjustable container for screen readers; still tappable.
        accessible={false}
        testID={`rating-star-${i + 1}`}
        className="min-h-11 min-w-11 items-center justify-center"
      >
        {star}
      </Pressable>
    );
  });

  if (interactive) {
    const onAction = (e: AccessibilityActionEvent) => {
      const current = Math.round(v);
      if (e.nativeEvent.actionName === 'increment') onChange(clamp(current + 1));
      if (e.nativeEvent.actionName === 'decrement') onChange(Math.max(1, current - 1));
    };
    return (
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Rating"
        accessibilityValue={{
          min: 0,
          max: MAX,
          now: Math.round(v),
          text: v ? `${Math.round(v)} of ${MAX} stars` : 'Not rated',
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        className={cn('flex-row items-center', className)}
      >
        {stars}
      </View>
    );
  }

  const label = `Rated ${shown} out of ${MAX}${count !== undefined ? `, ${count} ratings` : ''}`;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      className={cn('flex-row items-center gap-0.5', className)}
    >
      {stars}
      {showValue || count !== undefined ? (
        <Text className="ml-1 font-medium text-sm text-foreground-muted">
          {showValue ? shown.toFixed(1) : ''}
          {count !== undefined ? ` (${count})` : ''}
        </Text>
      ) : null}
    </View>
  );
}
