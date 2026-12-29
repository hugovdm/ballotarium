/**
 * An inline script placed first in <head>, so it runs before Nuxt, the router
 * and any analytics script. Share links look like /shared/<id>#key=<key>. The
 * script moves the key out of the URL into a hidden property on window, then
 * rewrites the address with history.replaceState so the key is no longer in
 * the address bar, the history entry, or anything that reads location later.
 *
 * The fragment (#...) is never sent to a server, so the key also never shows
 * up in server logs or Referer headers. Only scripts in the page could see it,
 * and this one runs before they do. plugins/shareKey.client.ts picks it up.
 *
 * It also defines the Umami before-send hook (see plugins/umami.ts), as a
 * second guard in case a key ever reaches a payload.
 *
 * Kept as a plain ES5 string because it is inlined as-is, unbundled.
 */
export const scrubShareKeyScript = `(function () {
  var KEY_RE = /(^|&)key=[^&]*/g;
  window.__ballotariumUmamiBeforeSend = function (type, payload) {
    if (!payload) return payload;
    for (var k in payload) {
      if (typeof payload[k] === 'string' && payload[k].indexOf('key=') !== -1) {
        payload[k] = payload[k].replace(/#.*$/, '');
      }
    }
    return payload;
  };
  var hash = location.hash.slice(1);
  var match = /(?:^|&)key=([^&]*)/.exec(hash);
  if (!match) return;
  var key;
  try { key = decodeURIComponent(match[1]); } catch (e) { key = match[1]; }
  Object.defineProperty(window, '__ballotariumShareKey', { value: key, configurable: true, enumerable: false });
  var rest = hash.replace(KEY_RE, '').replace(/^&/, '');
  history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : ''));
})();`;
