import { stashShareKey } from '~/composables/useSharedElections';

/**
 * Takes the key that the inline head script (utils/scrubShareKeyScript.ts)
 * moved out of the URL, and keeps it only in this module's memory. Runs
 * before other plugins. If the inline script somehow didn't run, it scrubs
 * the URL here instead.
 */
export default defineNuxtPlugin({
  name: 'share-key',
  enforce: 'pre',
  setup() {
    const w = window as unknown as { __ballotariumShareKey?: string };
    let key = w.__ballotariumShareKey;
    delete w.__ballotariumShareKey;

    const hash = location.hash.slice(1);
    const match = /(?:^|&)key=([^&]*)/.exec(hash);
    if (match) {
      key ??= decodeURIComponent(match[1] ?? '');
      const rest = hash.replace(/(^|&)key=[^&]*/g, '').replace(/^&/, '');
      history.replaceState(
        history.state,
        '',
        location.pathname + location.search + (rest ? `#${rest}` : ''),
      );
    }
    if (key) stashShareKey(location.pathname, key);
  },
});
