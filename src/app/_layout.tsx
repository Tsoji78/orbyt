import '../../global.css';

import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { onSessionExpired } from '@/api/client';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { queryClient } from '@/lib/query-client';
import { routeAccess, useSession } from '@/stores/session';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const status = useSession((s) => s.status);
  const hydrate = useSession((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // A failed token refresh means the session is gone: drop cached data and sign out
  // (the Stack.Protected guards then route to welcome).
  useEffect(
    () =>
      onSessionExpired(() => {
        queryClient.clear();
        useSession.getState().signOut();
      }),
    [],
  );

  const ready = (fontsLoaded || !!fontError) && status !== 'loading';

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null; // the purple native splash stays up

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <BottomSheetModalProvider>
              <RootNavigator />
            </BottomSheetModalProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Route groups are only mounted when the session allows them (see routeAccess). */
function RootNavigator() {
  const { scheme, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const access = useSession(
    useShallow((s) =>
      routeAccess({ status: s.status, onboardingComplete: s.onboardingComplete, mode: s.mode }),
    ),
  );

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Screen name="index" />
        <Stack.Protected guard={access.auth || access.onboarding}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={access.rider}>
          <Stack.Screen name="(rider)" />
        </Stack.Protected>
        <Stack.Protected guard={access.driver}>
          <Stack.Screen name="(driver)" />
        </Stack.Protected>
        <Stack.Protected guard={access.shared}>
          <Stack.Screen name="(shared)" />
        </Stack.Protected>
        {/* Hidden component gallery: reachable by URL (/dev/components) in dev builds only. */}
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="dev/components" />
        </Stack.Protected>
      </Stack>
      {/* Overlays the top of every screen while offline; never blocks touches. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, top: insets.top }}
      >
        <OfflineBanner />
      </View>
    </>
  );
}
