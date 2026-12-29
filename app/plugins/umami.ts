/**
 * Optional Umami analytics, on only when NUXT_PUBLIC_UMAMI_WEBSITE_ID is set.
 *
 * Share links carry their decryption key in the URL fragment. Umami records
 * the fragment by default, so two guards keep keys out of it:
 * - data-exclude-hash: Umami drops the fragment from every URL it records.
 * - data-before-send: a hook (defined in utils/scrubShareKeyScript.ts) that
 *   strips any fragment containing key= from every payload field.
 * And the key has already left the address bar before Umami loads, because
 * the scrub script runs first in <head>.
 */
export default defineNuxtPlugin(() => {
  const { websiteId, src } = useRuntimeConfig().public.umami;
  if (!websiteId) return;
  useHead({
    script: [
      {
        src: src,
        defer: true,
        'data-website-id': websiteId,
        'data-exclude-hash': 'true',
        'data-before-send': '__ballotariumUmamiBeforeSend',
      },
    ],
  });
});
