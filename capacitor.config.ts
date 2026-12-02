import type { CapacitorConfig } from '@capacitor/cli';

// The iPhone app is a native shell around the live StudyLamb app, so web updates reach installed apps without a rebuild.
// Native features: Apple in-app purchases for BrainBucks (see src/lib/iap.ts).
const config: CapacitorConfig = {
  appId: 'com.waiwiser.studylamb',
  appName: 'StudyLamb',
  webDir: 'native-shell',
  server: {
    url: 'https://gummy-flip-learn-cards.orange-smoke-b50e.workers.dev',
    cleartext: false,
    allowNavigation: ['gummy-flip-learn-cards.orange-smoke-b50e.workers.dev'],
  },
  // Full-bleed web view: the page paints under the status bar and home bar and pads itself with env(safe-area-inset-*).
  ios: { contentInset: 'never', backgroundColor: '#f2f6fa' },
};

export default config;
