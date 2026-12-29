// https://nuxt.com/docs/api/configuration/nuxt-config
import { scrubShareKeyScript } from './app/utils/scrubShareKeyScript';

export default defineNuxtConfig({
  modules: ['@nuxt/eslint'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],

  app: {
    head: {
      script: [
        // Must run before any other script, analytics included: it takes the
        // decryption key out of the address bar. See scrubShareKeyScript.ts.
        {
          innerHTML: scrubShareKeyScript,
          tagPosition: 'head',
          tagPriority: -100,
        },
      ],
    },
  },

  runtimeConfig: {
    public: {
      // Filled from environment variables at build or start time, e.g.
      // NUXT_PUBLIC_FIREBASE_API_KEY. Copy them from the Firebase console:
      // Project settings > General > Your apps > Web app > SDK setup and config.
      // These identify the project; they are not secrets.
      firebase: {
        apiKey: '',
        authDomain: '',
        projectId: '',
        appId: '',
        // For local development against `firebase emulators:start`,
        // e.g. NUXT_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1:8080.
        emulatorHost: '',
      },
      // Optional. NUXT_PUBLIC_UMAMI_WEBSITE_ID turns Umami on;
      // NUXT_PUBLIC_UMAMI_SRC points at a self-hosted tracker.
      umami: {
        websiteId: '',
        src: 'https://cloud.umami.is/script.js',
      },
    },
  },
});
