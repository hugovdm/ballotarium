<script setup lang="ts">
import { CASE_STUDIES } from '~/data/caseStudies';
import type { ElectionSummary } from '~/data/elections';

/**
 * Jumps between elections of every kind: saved in this browser, private ones
 * unlocked since the page loaded, and the public case studies. Keeps the
 * chosen voting method, so the same method can be compared across elections.
 */
const route = useRoute();
const router = useRouter();
const elections = useElections();
const { unlocked } = useSharedElections();

const saved = ref<ElectionSummary[]>([]);
async function refresh() {
  try {
    saved.value = await elections.list();
  } catch {
    // The pages report storage problems; the other groups still work here.
    saved.value = [];
  }
}
onMounted(refresh);
watch(electionsRevision, refresh);

const groups = computed(() =>
  [
    {
      label: 'Saved in this browser',
      items: saved.value.map((e) => ({
        path: `/elections/${e.id}`,
        name: e.name,
      })),
    },
    {
      label: 'Private, unlocked',
      items: [...unlocked.values()].map((e) => ({
        path: sharedPath(e.id),
        name: e.name,
      })),
    },
    {
      label: 'Case studies',
      items: CASE_STUDIES.map((c) => ({
        path: `/case-studies/${c.slug}`,
        name: c.name,
      })),
    },
  ].filter((g) => g.items.length > 0),
);

/** The current page's option, or '' on pages that aren't a listed election. */
const current = computed(() =>
  groups.value.some((g) => g.items.some((i) => i.path === route.path))
    ? route.path
    : '',
);

async function go(event: Event) {
  const select = event.target as HTMLSelectElement;
  const { method } = route.query;
  await router.push({ path: select.value, query: method ? { method } : {} });
  // If the page refused to leave (unsaved edits), show where we still are.
  select.value = current.value;
}
</script>

<template>
  <select
    :value="current"
    aria-label="Switch election"
    class="switcher"
    @change="go"
  >
    <option value="" disabled>Switch election…</option>
    <optgroup v-for="g in groups" :key="g.label" :label="g.label">
      <option v-for="i in g.items" :key="i.path" :value="i.path">
        {{ i.name }}
      </option>
    </optgroup>
  </select>
</template>

<style scoped>
.switcher {
  font: inherit;
  padding: 0.3rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #fff;
  color: #111;
  min-width: 0;
  max-width: 100%;
  flex: 0 1 20rem;
}
</style>
