import { Text, View } from 'react-native';

import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const tones: Record<BadgeTone, { box: string; text: string }> = {
  neutral: { box: 'bg-surface border border-border', text: 'text-foreground-muted' },
  primary: { box: 'bg-primary-subtle', text: 'text-primary' },
  success: { box: 'bg-success/15', text: 'text-success' },
  warning: { box: 'bg-warning/15', text: 'text-warning' },
  danger: { box: 'bg-danger/15', text: 'text-danger' },
};

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  /** Extra context for screen readers, e.g. "Booking status: Confirmed". */
  accessibilityLabel?: string;
  className?: string;
}

/** Non-interactive status label (e.g. "Women only", "Same org", "Confirmed"). */
export function Badge({ label, tone = 'neutral', accessibilityLabel, className }: BadgeProps) {
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      className={cn('self-start rounded-full px-2.5 py-1', tones[tone].box, className)}
    >
      <Text className={cn('font-semibold text-xs', tones[tone].text)}>{label}</Text>
    </View>
  );
}
