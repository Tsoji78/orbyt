import { router } from 'expo-router';

import { useSession, type AppMode } from '@/stores/session';

import { SegmentedToggle, type SegmentOption } from './ui/SegmentedToggle';

const MODES: readonly SegmentOption<AppMode>[] = [
  { value: 'rider', label: 'Ride', accessibilityHint: 'Find and book seats' },
  { value: 'driver', label: 'Drive', accessibilityHint: 'Offer seats on your commute' },
];

/** "Ride | Drive" switch wired to the session store; moves to that mode's home tab. */
export function ModeToggle({ className }: { className?: string }) {
  const mode = useSession((s) => s.mode);
  const setMode = useSession((s) => s.setMode);
  return (
    <SegmentedToggle
      accessibilityLabel="App mode"
      options={MODES}
      value={mode}
      onChange={(next) => {
        setMode(next);
        router.replace(next === 'driver' ? '/driver' : '/home');
      }}
      className={className}
    />
  );
}
