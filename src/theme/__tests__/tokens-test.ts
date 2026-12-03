import {
  cssVariables,
  hexToRgbChannels,
  semantic,
  semanticColorNames,
  tailwindSemanticColors,
} from '../tokens';

/** WCAG relative luminance contrast ratio. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, b] = hexToRgbChannels(hex)
      .split(' ')
      .map(Number)
      .map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('tokens', () => {
  it('converts hex to space-separated rgb channels', () => {
    expect(hexToRgbChannels('#6D28D9')).toBe('109 40 217');
    expect(hexToRgbChannels('ffffff')).toBe('255 255 255');
    expect(() => hexToRgbChannels('#fff')).toThrow();
  });

  it('defines the same semantic keys for light and dark', () => {
    expect(Object.keys(semantic.dark).sort()).toEqual(Object.keys(semantic.light).sort());
  });

  it('exposes one CSS variable and one Tailwind colour per semantic key', () => {
    const vars = cssVariables('dark');
    const tw = tailwindSemanticColors();
    for (const name of semanticColorNames) {
      expect(vars[`--color-${name}`]).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/);
      expect(tw[name]).toBe(`rgb(var(--color-${name}) / <alpha-value>)`);
    }
  });

  it.each(['light', 'dark'] as const)('meets WCAG AA text contrast in %s mode', (scheme) => {
    const c = semantic[scheme];
    expect(contrast(c.foreground, c.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c['foreground-muted'], c.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c['primary-foreground'], c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c['danger-foreground'], c.danger)).toBeGreaterThanOrEqual(4.5);
    // non-text UI (stars, borders of focused inputs) needs 3:1
    expect(contrast(c.rating, c.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.primary, c.background)).toBeGreaterThanOrEqual(3);
  });
});
