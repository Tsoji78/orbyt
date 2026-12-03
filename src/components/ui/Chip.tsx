import { Pressable, Text, type PressableProps } from 'react-native';

import { cn } from '@/lib/cn';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: PressableProps['onPress'];
  disabled?: boolean;
  accessibilityHint?: string;
  className?: string;
}

/** Toggleable filter / tag (e.g. "Women only", "AC", "Quiet ride"). 44pt tall. */
export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  accessibilityHint,
  className,
}: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      hitSlop={4}
      className={cn(
        'min-h-11 flex-row items-center justify-center rounded-full border px-4',
        selected
          ? 'border-primary bg-primary active:opacity-85'
          : 'border-border bg-surface active:bg-primary-subtle',
        disabled && 'opacity-50',
        className,
      )}
    >
      <Text
        className={cn(
          'font-medium text-sm',
          selected ? 'text-primary-foreground' : 'text-foreground',
        )}
      >
        {selected ? `✓ ${label}` : label}
      </Text>
    </Pressable>
  );
}
