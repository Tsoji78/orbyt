import type { ConfigContext, ExpoConfig } from 'expo/config';

// Mirrors `splash` in src/theme/tokens.ts (the Expo config loader can't import app TS modules).
// Kept in sync by src/theme/__tests__/app-config-test.ts.
export const splash = { light: '#6D28D9', dark: '#2E1065' } as const;

// Native builds bake the Maps key into AndroidManifest / Info.plist, so it is read at config time.
const googleMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Orbyt',
  slug: 'orbyt',
  scheme: 'orbyt',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'ng.orbyt.app',
  },
  android: {
    package: 'ng.orbyt.app',
    adaptiveIcon: {
      backgroundColor: splash.light,
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-font',
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        backgroundColor: splash.light,
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        dark: {
          backgroundColor: splash.dark,
          image: './assets/images/splash-icon.png',
        },
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Orbyt uses your location to find rides near you and show your pickup point.',
        locationAlwaysAndWhenInUsePermission:
          'While you are driving a trip, Orbyt shares your location with your riders, even when the app is in the background.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    ['expo-notifications', { color: splash.light }],
    [
      'react-native-maps',
      { iosGoogleMapsApiKey: googleMapsKey, androidGoogleMapsApiKey: googleMapsKey },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
