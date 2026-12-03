/**
 * Orbyt design tokens — single source of truth for colour, type and shape.
 *
 * Consumed by:
 *  - tailwind.config.js (via require; Tailwind's loader understands TS) → NativeWind classes
 *  - ThemeProvider (CSS variables for the active colour scheme)
 *  - app.config.ts (splash / adaptive icon colours)
 *  - imperative APIs that can't take classNames (maps, StatusBar, navigation)
 *
 * TODO(brand): these purples are PLACEHOLDERS. Replace `palette.brand` and the semantic
 * maps with the exact values from CLAUDE.md once it exists. Keep this file import-free
 * so Tailwind and the Expo config loader can evaluate it.
 */

export const palette = {
  brand: {
    50: '#F5F3FF',
    100: '#EDE9FE',
    200: '#DDD6FE',
    300: '#C4B5FD',
    400: '#A78BFA',
    500: '#8B5CF6',
    600: '#7C3AED',
    700: '#6D28D9',
    800: '#5B21B6',
    900: '#4C1D95',
    950: '#2E1065',
  },
  white: '#FFFFFF',
  black: '#000000',
} as const;

/** Semantic roles. Every key must exist in both schemes (enforced by tests). */
export const semantic = {
  light: {
    background: '#FFFFFF',
    surface: '#F7F5FC',
    'surface-elevated': '#FFFFFF',
    border: '#E6E1F2',
    foreground: '#17112A',
    'foreground-muted': '#5F5975',
    primary: palette.brand[700],
    'primary-foreground': '#FFFFFF',
    'primary-subtle': palette.brand[100],
    accent: palette.brand[400],
    success: '#15803D',
    warning: '#B45309',
    danger: '#DC2626',
    'danger-foreground': '#FFFFFF',
    rating: '#D97706',
  },
  dark: {
    background: '#0E0A1A',
    surface: '#181226',
    'surface-elevated': '#221A35',
    border: '#2E2645',
    foreground: '#F4F1FB',
    'foreground-muted': '#A69FBD',
    primary: palette.brand[400],
    'primary-foreground': '#1A0B3D',
    'primary-subtle': '#2A1B4D',
    accent: palette.brand[600],
    success: '#22C55E',
    warning: '#F59E0B',
    danger: '#F87171',
    'danger-foreground': '#2A0A0A',
    rating: '#FBBF24',
  },
} as const;

export type ColorScheme = keyof typeof semantic;
export type SemanticColor = keyof (typeof semantic)['light'];

export const semanticColorNames = Object.keys(semantic.light) as SemanticColor[];

/** Splash screen / adaptive icon backgrounds. */
export const splash = {
  light: palette.brand[700],
  dark: palette.brand[950],
} as const;

/** Inter, loaded in the root layout under these exact family names. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

/** '#6D28D9' → '109 40 217' (space-separated channels for `rgb(var(--x) / <alpha>)`). */
export function hexToRgbChannels(hex: string): string {
  const digits = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1];
  if (!digits) throw new Error(`Invalid hex colour: ${hex}`);
  const n = parseInt(digits, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export const cssVarName = (name: SemanticColor) => `--color-${name}` as const;

/** CSS variables for one scheme; fed to NativeWind's `vars()` by the ThemeProvider. */
export function cssVariables(scheme: ColorScheme): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of semanticColorNames) {
    out[cssVarName(name)] = hexToRgbChannels(semantic[scheme][name]);
  }
  return out;
}

/** Tailwind colour entries that resolve through the CSS variables (alpha-aware). */
export function tailwindSemanticColors(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of semanticColorNames) {
    out[name] = `rgb(var(${cssVarName(name)}) / <alpha-value>)`;
  }
  return out;
}
