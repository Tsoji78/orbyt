import { vars } from 'nativewind';
import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme, View } from 'react-native';

import { cssVariables, semantic, type ColorScheme } from './tokens';

interface ThemeValue {
  scheme: ColorScheme;
  /** Resolved hex colours for APIs that can't take classNames (maps, navigation, StatusBar). */
  colors: (typeof semantic)[ColorScheme];
}

const ThemeContext = createContext<ThemeValue>({ scheme: 'light', colors: semantic.light });

// Precompute both variable sets once.
const schemeVars = {
  light: vars(cssVariables('light')),
  dark: vars(cssVariables('dark')),
};

/**
 * Follows the OS appearance via useColorScheme and exposes the semantic tokens as CSS
 * variables, so classes like `bg-background` / `text-foreground` switch automatically.
 */
export function ThemeProvider({ children }: PropsWithChildren) {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const value = useMemo(() => ({ scheme, colors: semantic[scheme] }), [scheme]);

  return (
    <ThemeContext.Provider value={value}>
      <View style={[{ flex: 1 }, schemeVars[scheme]]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
