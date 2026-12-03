import { useState } from 'react';
import { TextInput as RNTextInput, Text, View, type TextInputProps as RNProps } from 'react-native';

import { cn } from '@/lib/cn';
import { formatNgNational, NG_COUNTRY_CODE, toNgNationalDigits } from '@/lib/phone';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

export interface TextInputProps extends Omit<RNProps, 'style'> {
  label: string;
  /** Shown in red under the field and announced to screen readers. */
  error?: string;
  /** Helper text shown when there is no error. */
  hint?: string;
  /**
   * 'phone': Nigerian mobile with a fixed +234 prefix. `value` / `onChangeText` use the
   * 10 national digits ("8031234567"); typed or pasted "0803…" / "+234 803…" is normalised.
   */
  variant?: 'default' | 'phone';
  className?: string;
}

export function TextInput({
  label,
  error,
  hint,
  variant = 'default',
  className,
  value,
  onChangeText,
  onFocus,
  onBlur,
  editable = true,
  accessibilityLabel,
  ...rest
}: TextInputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const isPhone = variant === 'phone';
  const helper = error ?? hint;

  const displayValue = isPhone ? formatNgNational(value ?? '') : value;
  const handleChange = (text: string) => onChangeText?.(isPhone ? toNgNationalDigits(text) : text);

  return (
    <View className={cn('gap-1.5', className)}>
      {/* Visual label only: the field itself carries the label, so it isn't read twice and
          iOS/Android announce the same thing (accessibilityLabelledBy is Android-only). */}
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="font-medium text-sm text-foreground"
      >
        {label}
      </Text>
      <View
        className={cn(
          'min-h-12 flex-row items-center rounded-md border bg-surface',
          error ? 'border-danger' : focused ? 'border-primary' : 'border-border',
          !editable && 'opacity-60',
        )}
      >
        {isPhone ? (
          <View
            className="h-full justify-center border-r border-border px-3"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text className="font-medium text-base text-foreground">+{NG_COUNTRY_CODE}</Text>
          </View>
        ) : null}
        <RNTextInput
          accessibilityLabel={
            accessibilityLabel ?? (isPhone ? `${label}, Nigerian number after +234` : label)
          }
          accessibilityHint={helper}
          accessibilityState={{ disabled: !editable }}
          aria-invalid={!!error}
          editable={editable}
          value={displayValue}
          onChangeText={handleChange}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={colors['foreground-muted']}
          className="min-h-12 flex-1 px-3 text-base text-foreground"
          style={{ fontFamily: fonts.regular }}
          {...(isPhone
            ? {
                keyboardType: 'phone-pad' as const,
                textContentType: 'telephoneNumber' as const,
                autoComplete: 'tel-national' as const,
                placeholder: rest.placeholder ?? '803 123 4567',
                maxLength: 20, // room to paste "+234 (0)803 123 4567" before normalising
              }
            : null)}
          {...rest}
        />
      </View>
      {helper ? (
        <Text
          // Errors are announced live; plain hints are already the field's accessibilityHint.
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          accessibilityRole={error ? 'alert' : undefined}
          accessibilityElementsHidden={!error}
          importantForAccessibility={error ? 'auto' : 'no-hide-descendants'}
          className={cn('text-sm', error ? 'text-danger' : 'text-foreground-muted')}
        >
          {helper}
        </Text>
      ) : null}
    </View>
  );
}
