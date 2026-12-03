import type { ExpoConfig } from 'expo/config';

import appConfig, { splash as configSplash } from '../../../app.config';
import { splash } from '../tokens';

describe('app.config.ts', () => {
  const config = appConfig({ config: {} } as Parameters<typeof appConfig>[0]) as ExpoConfig;

  it('uses the splash colours from the design tokens', () => {
    expect(configSplash).toEqual(splash);
    expect(config.android?.adaptiveIcon?.backgroundColor).toBe(splash.light);
  });

  it('enables typed routes and the Orbyt scheme', () => {
    expect(config.scheme).toBe('orbyt');
    expect(config.experiments?.typedRoutes).toBe(true);
  });
});
