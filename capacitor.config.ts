import type { CapacitorConfig } from '@capacitor/cli';

// The iPhone app is a native shell around the live StudyLamb app, so web updates reach installed apps without a rebuild.
// Native features: Apple in-app purchases for BrainBucks (see src/lib/iap.ts).
const config: CapacitorConfig = {
  appId: 'com.waiwiser.studylamb',
  appName: 'StudyLamb',
  webDir: 'native-shell',
  server: {
    url: 'https://studylamb.com',
    errorPath: 'offline.html', // Bundled recovery UI if the remote WebView fails to load.
    cleartext: false,
    allowNavigation: ['studylamb.com', 'studylamb.waiwiser.com'],
  },
  // Full-bleed web view: the page paints under the status bar and home bar and pads itself with env(safe-area-inset-*).
  ios: { contentInset: 'never', backgroundColor: '#c4a7f5' },
  // Android shell: same live app. Google Play Billing for BrainBucks goes through the same plugin (see src/lib/iap.ts).
  android: {
    backgroundColor: '#c4a7f5',
    allowMixedContent: false,
    // Remote push is APNs-only until Firebase is configured. Keep Android local reminders and purchases.
    includePlugins: ['@capacitor/local-notifications', '@capgo/native-purchases'],
  },
};

export default config;
