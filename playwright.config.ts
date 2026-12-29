import { defineConfig, devices } from '@playwright/test';
import { UMAMI_SRC, UMAMI_WEBSITE_ID } from './test/e2e/umamiStub';

/**
 * End-to-end tests: the production build in a real browser, with the Firestore
 * emulator standing in for Firebase. Run them with `npm run test:e2e`, which
 * builds the app and starts the emulator first.
 */
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
if (!emulatorHost)
  throw new Error(
    'The Firestore emulator is not running. Use `npm run test:e2e`.',
  );

const PORT = 4183;

export default defineConfig({
  testDir: 'test/e2e',
  outputDir: '.playwright/results',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [
        ['list'],
        ['html', { open: 'never', outputFolder: '.playwright/report' }],
      ]
    : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'node .output/server/index.mjs',
    url: `http://localhost:${PORT}`,
    env: {
      PORT: String(PORT),
      // The emulator accepts any values here, but the app wants them all set.
      NUXT_PUBLIC_FIREBASE_API_KEY: 'e2e',
      NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'e2e',
      NUXT_PUBLIC_FIREBASE_APP_ID: 'e2e',
      NUXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-ballotarium',
      NUXT_PUBLIC_FIREBASE_EMULATOR_HOST: emulatorHost,
      NUXT_PUBLIC_UMAMI_WEBSITE_ID: UMAMI_WEBSITE_ID,
      NUXT_PUBLIC_UMAMI_SRC: UMAMI_SRC,
    },
  },
});
