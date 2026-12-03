import { Pressable, Text, View } from 'react-native';

import { cn } from '@/lib/cn';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  accessibilityHint?: string;
}

export interface SegmentedToggleProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers, e.g. "App mode". */
  accessibilityLabel: string;
  disabled?: boolean;
  className?: string;
}

/** Single-choice segmented control (radio group semantics), e.g. "Ride | Drive". */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  className,
}: SegmentedToggleProps<T>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={cn(
        'flex-row rounded-full border border-border bg-surface p-1',
        disabled && 'opacity-50',
        className,
      )}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => !selected && onChange(o.value)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityHint={o.accessibilityHint}
            accessibilityState={{ checked: selected, disabled }}
            className={cn(
              'min-h-11 flex-1 items-center justify-center rounded-full px-4',
              selected ? 'bg-primary' : 'active:bg-primary-subtle',
            )}
          >
            <Text
              className={cn(
                'font-semibold text-sm',
                selected ? 'text-primary-foreground' : 'text-foreground-muted',
              )}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
