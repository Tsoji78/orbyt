import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: 2,
      // Flaky mobile networks: refetch when the app comes back or the network returns.
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0, // state transitions are idempotent server-side; retries are explicit
    },
  },
});

// React Native has no window focus event: map AppState → focusManager.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
}

// TODO: wire onlineManager to @react-native-community/netinfo when it is added.
export { onlineManager };
