import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

type Variant = 'primary' | 'secondary' | 'ghost';

const containerByVariant: Record<Variant, string> = {
  primary: 'bg-primary active:opacity-90',
  secondary: 'bg-primary-subtle active:opacity-90',
  ghost: 'bg-transparent active:bg-surface',
};

const labelByVariant: Record<Variant, string> = {
  primary: 'text-primary-foreground',
  secondary: 'text-primary',
  ghost: 'text-primary',
};

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: Variant;
  loading?: boolean;
  className?: string;
}

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  className = '',
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      className={`h-14 flex-row items-center justify-center rounded-lg px-6 ${containerByVariant[variant]} ${isDisabled ? 'opacity-50' : ''} ${className}`}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator testID="button-spinner" />
      ) : (
        <Text className={`font-semibold text-base ${labelByVariant[variant]}`}>{label}</Text>
      )}
    </Pressable>
  );
}
