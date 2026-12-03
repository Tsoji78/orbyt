import { Text, type TextProps } from 'react-native';

import { cn } from '@/lib/cn';
import { formatKobo, spokenKobo, type KoboDisplay } from '@/lib/money';

export interface MoneyTextProps extends Omit<TextProps, 'children'> {
  /** Integer kobo (number or bigint). 150000 → "₦1,500". */
  kobo: number | bigint;
  /** 'auto' (default) shows kobo only when non-zero; 'always' → ₦1,500.00; 'never' rounds. */
  display?: KoboDisplay;
  className?: string;
}

/** Renders kobo as naira with tabular digits; screen readers hear "1,500 naira". */
export function MoneyText({ kobo, display = 'auto', className, style, ...rest }: MoneyTextProps) {
  return (
    <Text
      accessibilityLabel={spokenKobo(kobo, display)}
      className={cn('font-semibold text-foreground', className)}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
      {...rest}
    >
      {formatKobo(kobo, display)}
    </Text>
  );
}
