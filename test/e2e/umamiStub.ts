import type { BrowserContext } from '@playwright/test';

/** Never contacted: every request to this host is answered by stubUmami(). */
const UMAMI_ORIGIN = 'https://umami.test';
export const UMAMI_SRC = `${UMAMI_ORIGIN}/script.js`;
export const UMAMI_WEBSITE_ID = 'e2e';

/**
 * A stand-in for Umami's tracker that is careless on purpose: it reports the
 * full address, fragment included, on load and on every navigation, and
 * ignores data-exclude-hash and data-before-send. So a key that is in the
 * address bar at any point after analytics loads shows up in its requests.
 */
const TRACKER = `(function () {
  function send() {
    fetch('${UMAMI_ORIGIN}/api/send', {
      method: 'POST',
      body: JSON.stringify({ url: location.href, referrer: document.referrer }),
    });
  }
  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      send();
      return result;
    };
  });
  send();
})();`;

export async function stubUmami(context: BrowserContext) {
  await context.route(`${UMAMI_ORIGIN}/**`, (route) =>
    route.request().url() === UMAMI_SRC
      ? route.fulfill({ contentType: 'text/javascript', body: TRACKER })
      : route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          body: '',
        }),
  );
}
