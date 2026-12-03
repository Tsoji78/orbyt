import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type PressableProps } from 'react-native';

import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/ThemeProvider';
import type { SemanticColor } from '@/theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm';

const container: Record<ButtonVariant, string> = {
  primary: 'bg-primary active:opacity-85',
  secondary: 'bg-primary-subtle active:opacity-85',
  ghost: 'bg-transparent active:bg-surface',
  danger: 'bg-danger active:opacity-85',
};

const label: Record<ButtonVariant, string> = {
  primary: 'text-primary-foreground',
  secondary: 'text-primary',
  ghost: 'text-primary',
  danger: 'text-danger-foreground',
};

const spinner: Record<ButtonVariant, SemanticColor> = {
  primary: 'primary-foreground',
  secondary: 'primary',
  ghost: 'primary',
  danger: 'danger-foreground',
};

// Both sizes meet the 44pt minimum touch target.
const sizes: Record<ButtonSize, { box: string; text: string }> = {
  md: { box: 'min-h-14 px-6', text: 'text-base' },
  sm: { box: 'min-h-11 px-4', text: 'text-sm' },
};

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Optional decorative element before the label (hidden from screen readers). */
  icon?: ReactNode;
  className?: string;
}

export function Button({
  label: text,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  className,
  accessibilityLabel,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = !!disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      className={cn(
        'flex-row items-center justify-center gap-2 rounded-lg',
        sizes[size].box,
        container[variant],
        isDisabled && 'opacity-50',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator testID="button-spinner" color={colors[spinner[variant]]} />
      ) : (
        <>
          {icon ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {icon}
            </View>
          ) : null}
          <Text className={cn('font-semibold', sizes[size].text, label[variant])}>{text}</Text>
        </>
      )}
    </Pressable>
  );
}
