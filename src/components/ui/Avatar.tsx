import { useState } from 'react';
import { Image, Text, View } from 'react-native';

import { cn } from '@/lib/cn';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

const sizes: Record<AvatarSize, { px: number; text: string }> = {
  sm: { px: 32, text: 'text-xs' },
  md: { px: 44, text: 'text-base' },
  lg: { px: 56, text: 'text-lg' },
  xl: { px: 80, text: 'text-2xl' },
};

/** "Amaka Obi" → "AO"; "  chidi " → "C"; "" → "?". */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: AvatarSize;
  /** Shows a verified tick (e.g. NIN-verified). Announced in the label. */
  verified?: boolean;
  className?: string;
}

export function Avatar({ name, uri, size = 'md', verified = false, className }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const { px, text } = sizes[size];
  const showImage = !!uri && !failed;
  const badge = Math.max(12, Math.round(px * 0.3));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${name}${verified ? ', verified' : ''}`}
      style={{ width: px, height: px }}
      className={cn('relative', className)}
    >
      {showImage ? (
        <Image
          testID="avatar-image"
          source={{ uri }}
          onError={() => setFailed(true)}
          style={{ width: px, height: px, borderRadius: px / 2 }}
          className="bg-surface"
        />
      ) : (
        <View
          style={{ width: px, height: px, borderRadius: px / 2 }}
          className="items-center justify-center bg-primary-subtle"
        >
          <Text className={cn('font-semibold text-primary', text)}>{getInitials(name)}</Text>
        </View>
      )}
      {verified ? (
        <View
          style={{ width: badge, height: badge, borderRadius: badge / 2 }}
          className="absolute -bottom-0.5 -right-0.5 items-center justify-center border-2 border-background bg-success"
        >
          <Text
            className="font-bold text-background"
            style={{ fontSize: badge * 0.55, lineHeight: badge * 0.7 }}
          >
            ✓
          </Text>
        </View>
      ) : null}
    </View>
  );
}
