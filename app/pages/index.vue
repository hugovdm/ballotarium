<script setup lang="ts">
import { CASE_STUDIES } from '~/data/caseStudies';
import type { ElectionSummary } from '~/data/elections';

const elections = useElections();
const list = ref<ElectionSummary[] | null>(null);
const error = ref('');

const name = ref('');
const text = ref('');
const busy = ref(false);

async function refresh() {
  try {
    list.value = await elections.list();
  } catch (e) {
    error.value = String(e);
  }
}
onMounted(refresh);

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  text.value = await file.text();
  if (!name.value) name.value = file.name.replace(/\.[^.]+$/, '');
}

function useSample() {
  text.value = sampleBallots(2000, 20);
  if (!name.value) name.value = 'Sample: 2000 voters, 20 candidates';
}

async function create() {
  busy.value = true;
  try {
    const e = await elections.create({
      name: name.value.trim() || 'Untitled election',
      ballotsText: text.value,
    });
    await navigateTo(`/elections/${e.id}`);
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}

async function remove(e: ElectionSummary) {
  if (!confirm(`Delete "${e.name}"? This can't be undone.`)) return;
  try {
    await elections.remove(e.id);
  } catch (err) {
    error.value = String(err);
  }
  await refresh();
}

function formatSize(chars: number) {
  return chars < 1024 ? `${chars} B` : `${(chars / 1024).toFixed(0)} KB`;
}
</script>

<template>
  <div>
    <h1>Elections</h1>
    <p v-if="error" class="error">{{ error }}</p>

    <section>
      <h2>Saved in this browser</h2>
      <p v-if="list === null" class="muted">Loading…</p>
      <p v-else-if="list.length === 0" class="muted">
        No elections yet. Add one below.
      </p>
      <ul v-else class="list">
        <li v-for="e in list" :key="e.id">
          <NuxtLink :to="`/elections/${e.id}`">{{ e.name }}</NuxtLink>
          <span class="muted"
            >{{ formatSize(e.size) }} · updated
            {{ new Date(e.updatedAt).toLocaleString() }}</span
          >
          <button type="button" class="danger" @click="remove(e)">
            Delete
          </button>
        </li>
      </ul>
    </section>

    <OpenPrivateElection />

    <section>
      <h2>Case studies</h2>
      <p class="muted">
        Public examples of what Condorcet methods do, and what other methods
        miss.
      </p>
      <ul class="list">
        <li v-for="c in CASE_STUDIES" :key="c.slug">
          <NuxtLink :to="`/case-studies/${c.slug}`">{{ c.name }}</NuxtLink>
          <span class="muted teaser">{{ c.teaser }}</span>
        </li>
      </ul>
    </section>

    <section>
      <h2>New election</h2>
      <form @submit.prevent="create">
        <p><input v-model="name" type="text" placeholder="Election name" /></p>
        <p>
          <textarea
            v-model="text"
            rows="8"
            placeholder="One ballot per line, most preferred first:&#10;Alice,Bob,Carol&#10;Bob=Carol,Alice&#10;12: Carol,Alice"
          />
        </p>
        <div class="row">
          <label class="button">
            Load a file…
            <input
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              hidden
              @change="onFile"
            />
          </label>
          <button type="button" @click="useSample">Use sample ballots</button>
          <button type="submit" class="primary" :disabled="busy">
            Save election
          </button>
        </div>
      </form>
    </section>
  </div>
</template>

<style scoped>
.list {
  list-style: none;
  padding: 0;
  margin: 0;
}
.list li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  align-items: center;
  padding: 0.5rem 0;
  border-bottom: 1px solid #f0f0f0;
}
.list li a {
  font-weight: 600;
  flex: 1 1 12rem;
}
.teaser {
  flex: 2 1 16rem;
}
</style>
