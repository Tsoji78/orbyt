import { Tabs } from 'expo-router';

import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

/** Driver mode lives under the real `/driver` segment so its URLs never clash with rider tabs. */
export default function DriverTabs() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors['foreground-muted'],
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.medium },
        tabBarIconStyle: { display: 'none' }, // TODO: add an icon set
      }}
    >
      <Tabs.Screen name="driver/index" options={{ title: 'Drive' }} />
      <Tabs.Screen name="driver/routes" options={{ title: 'Routes' }} />
      <Tabs.Screen name="driver/earnings" options={{ title: 'Earnings' }} />
    </Tabs>
  );
}
