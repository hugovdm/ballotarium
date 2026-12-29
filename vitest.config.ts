import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import AutoImport from 'unplugin-auto-import/vite';
import Components from 'unplugin-vue-components/vite';
import { defineConfig } from 'vitest/config';

const app = fileURLToPath(new URL('./app', import.meta.url));

export default defineConfig({
  resolve: { alias: { '~': app, '@': app } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['test/**/*.test.ts'],
          exclude: ['test/browser/**', 'test/rules/**'],
          environment: 'node',
        },
      },
      {
        // firestore.rules against the Firestore emulator; run through
        // `npm run test:rules`, which starts the emulator first.
        extends: true,
        test: {
          name: 'rules',
          include: ['test/rules/**/*.test.ts'],
          environment: 'node',
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
      {
        // Components rendered in a real Chromium and compared with reference
        // screenshots in test/browser/__screenshots__. Outside Nuxt, so the
        // auto-imports Nuxt would add (Vue APIs, app/utils, components) are
        // added here instead. Update references with `npm run test:screenshots:update`.
        extends: true,
        plugins: [
          vue(),
          AutoImport({
            imports: ['vue', 'vue-router'],
            dirs: [`${app}/utils`, `${app}/composables`],
            // Nuxt also auto-imports inside templates.
            vueTemplate: true,
            dts: false,
          }),
          Components({ dirs: [`${app}/components`], dts: false }),
        ],
        // Known up front, so Vite doesn't find it mid-run and reload a test.
        optimizeDeps: { include: ['firebase/firestore'] },
        test: {
          name: 'browser',
          include: ['test/browser/**/*.browser.test.ts'],
          setupFiles: ['test/browser/setup.ts'],
          browser: {
            enabled: true,
            headless: true,
            // Grayscale text antialiasing and no hinting, so text renders the same on
            // every Linux machine (CI otherwise used LCD subpixel antialiasing).
            provider: playwright({
              launchOptions: {
                args: ['--disable-lcd-text', '--font-render-hinting=none'],
              },
            }),
            instances: [
              { browser: 'chromium', viewport: { width: 1000, height: 1200 } },
            ],
            expect: {
              toMatchScreenshot: {
                comparatorName: 'pixelmatch',
                // Tolerate anti-aliasing noise between machines, not layout changes.
                comparatorOptions: {
                  threshold: 0.2,
                  allowedMismatchedPixelRatio: 0.01,
                },
              },
            },
          },
        },
      },
    ],
  },
});
