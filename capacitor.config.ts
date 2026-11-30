import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android app shell around the same web build (dist/). Web assets are bundled into the
 * APK, so it works offline from first launch; new versions arrive as a new APK.
 */
const config: CapacitorConfig = {
  appId: 'io.github.redkenn22.hybrid',
  appName: 'Hybrid',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      iconColor: '#a3e635',
    },
  },
};

export default config;
