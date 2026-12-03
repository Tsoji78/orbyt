// Tailwind v3's config loader (jiti) can require TypeScript, so tokens stay in one TS file.
const { palette, fonts, radii, tailwindSemanticColors } = require('./src/theme/tokens.ts');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  // Light/dark comes from the CSS variables ThemeProvider sets from useColorScheme, not from
  // `dark:` variants. 'class' stops NativeWind's web runtime throwing when <html>'s class changes.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: palette.brand,
        // background, surface, foreground, primary, ... switch with the colour scheme
        ...tailwindSemanticColors(),
      },
      fontFamily: {
        sans: [fonts.regular],
        medium: [fonts.medium],
        semibold: [fonts.semibold],
        bold: [fonts.bold],
      },
      borderRadius: {
        sm: `${radii.sm}px`,
        md: `${radii.md}px`,
        lg: `${radii.lg}px`,
        xl: `${radii.xl}px`,
      },
    },
  },
  plugins: [],
};
