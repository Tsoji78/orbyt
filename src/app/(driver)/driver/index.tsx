import { ModeToggle } from '@/components/ModeToggle';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

export default function DriverHome() {
  return (
    <Screen title="Today" subtitle="Your next trip and seat requests will show here.">
      <ModeToggle />
      <EmptyState
        title="No trips today"
        message="Publish your commute route and riders going your way can request a seat."
      />
    </Screen>
  );
}
