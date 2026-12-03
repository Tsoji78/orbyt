import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput as RNTextInput, Text, View } from 'react-native';

import { cn } from '@/lib/cn';

export interface OTPInputProps {
  value: string;
  onChange: (code: string) => void;
  /** Fires once when all digits are entered (typed, pasted or SMS-autofilled). */
  onComplete?: (code: string) => void;
  length?: number;
  label?: string;
  error?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  testID?: string;
}

/**
 * One real (invisible) TextInput drives N display boxes. This gives auto-advance and
 * backspace for free, and paste / iOS "From Messages" / Android SMS autofill land whole.
 */
export function OTPInput({
  value,
  onChange,
  onComplete,
  length = 6,
  label = 'Verification code',
  error,
  autoFocus = false,
  disabled = false,
  testID,
}: OTPInputProps) {
  const inputRef = useRef<ComponentRef<typeof RNTextInput>>(null);
  const [focused, setFocused] = useState(false);
  const digits = value.slice(0, length);
  const activeIndex = Math.min(digits.length, length - 1);

  const handleChange = (text: string) => {
    const next = text.replace(/\D/g, '').slice(0, length);
    if (next === value) return;
    onChange(next);
    if (next.length === length && value.length !== length) onComplete?.(next);
  };

  return (
    <View className="gap-2">
      <Pressable
        accessible={false}
        disabled={disabled}
        onPress={() => inputRef.current?.focus()}
        className="relative flex-row justify-between gap-2"
      >
        {Array.from({ length }, (_, i) => {
          const char = digits[i] ?? '';
          const isActive = focused && i === activeIndex;
          return (
            <View
              key={i}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className={cn(
                'h-14 min-w-11 flex-1 items-center justify-center rounded-md border-2 bg-surface',
                error ? 'border-danger' : isActive ? 'border-primary' : 'border-border',
                disabled && 'opacity-50',
              )}
            >
              <Text className="font-semibold text-2xl text-foreground">{char}</Text>
            </View>
          );
        })}
        <RNTextInput
          ref={inputRef}
          testID={testID}
          value={digits}
          onChangeText={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={!disabled}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          caretHidden
          contextMenuHidden={false}
          accessibilityLabel={`${label}, ${length} digits`}
          accessibilityHint={error}
          accessibilityValue={{ text: digits.split('').join(' ') || 'empty' }}
          aria-invalid={!!error}
          // Covers the boxes so a tap anywhere focuses it; invisible but still focusable.
          className="absolute inset-0 text-transparent"
          style={{ opacity: 0.02 }}
        />
      </Pressable>
      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="text-sm text-danger"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
