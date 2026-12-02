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
  ios: { contentInset: 'automatic' },
};

export default config;
