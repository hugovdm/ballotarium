import type { Ref } from 'vue';

const MESSAGE = 'Leave without saving your changes?';

/**
 * Asks before the person leaves the page while `dirty` is true, whether by a
 * link inside the app or by closing or reloading the tab. Call it from a
 * page's setup.
 */
export function useUnsavedWarning(dirty: Ref<boolean>) {
  onBeforeRouteLeave(() => !dirty.value || confirm(MESSAGE));
  // Same page, another election. A change of only the query stays here.
  onBeforeRouteUpdate(
    (to, from) => to.path === from.path || !dirty.value || confirm(MESSAGE),
  );

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (dirty.value) event.preventDefault();
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload));
  onBeforeUnmount(() =>
    window.removeEventListener('beforeunload', onBeforeUnload),
  );
}
