import { vars } from 'nativewind';
import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';

import { cssVariables, semantic, type ColorScheme } from './tokens';

interface ThemeValue {
  scheme: ColorScheme;
  /** Resolved hex colours for APIs that can't take classNames (maps, navigation, StatusBar). */
  colors: (typeof semantic)[ColorScheme];
}

const ThemeContext = createContext<ThemeValue>({ scheme: 'light', colors: semantic.light });

/** NativeWind CSS-variable styles per scheme, computed once. */
export const schemeVars = {
  light: vars(cssVariables('light')),
  dark: vars(cssVariables('dark')),
} as const;

interface ThemeProviderProps extends PropsWithChildren {
  /** Force a scheme for this subtree (e.g. the component gallery). Defaults to the OS setting. */
  scheme?: ColorScheme;
  style?: StyleProp<ViewStyle>;
}

/**
 * Follows the OS appearance via useColorScheme (unless `scheme` is forced) and exposes the
 * semantic tokens as CSS variables, so `bg-background` / `text-foreground` switch automatically.
 * Providers can be nested; the innermost one wins for its subtree.
 */
export function ThemeProvider({ children, scheme: forced, style }: ThemeProviderProps) {
  const system: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = forced ?? system;
  const value = useMemo(() => ({ scheme, colors: semantic[scheme] }), [scheme]);

  return (
    <ThemeContext.Provider value={value}>
      <View style={[{ flex: 1 }, schemeVars[scheme], style]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
