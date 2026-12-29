<script setup lang="ts">
import type { ElectionSummary } from '~/data/elections';

const elections = useElections();
const list = ref<ElectionSummary[] | null>(null);
const error = ref('');
/** About the file that was loaded. */
const notice = ref('');
const loadFailed = ref(false);

const name = ref('');
const text = ref('');
const busy = ref(false);

/** The sample as generated: no need to ask before dropping that. */
let sample = '';
/** What the sample button or a file last put in the text box. */
let filled = '';
const dirty = computed(() => text.value.trim() !== '' && text.value !== sample);
useUnsavedWarning(dirty);

/** The name last suggested for a sample or a file, not typed. */
let suggested = '';
function suggestName(newName: string) {
  if (name.value && name.value !== suggested) return;
  suggested = newName;
  name.value = newName;
}

/** Puts a sample or a file in the text box, unless that would lose typing. */
function fill(ballots: string): boolean {
  const typed = text.value.trim() !== '' && text.value !== filled;
  if (typed && !confirm('Replace the ballots you entered?')) return false;
  filled = ballots;
  notice.value = '';
  text.value = ballots;
  return true;
}

async function refresh() {
  try {
    list.value = await elections.list();
  } catch (e) {
    loadFailed.value = true;
    error.value = String(e);
  }
}
onMounted(refresh);

async function onFile(event: Event) {
  error.value = '';
  try {
    const file = await readBallotsFile(event);
    if (!file || !fill(file.text)) return;
    notice.value = file.notice;
    suggestName(file.name.replace(/\.[^.]+$/, ''));
  } catch (e) {
    error.value = String(e);
  }
}

function useSample() {
  const ballots = sampleBallots(2000, 20);
  if (!fill(ballots)) return;
  sample = ballots;
  suggestName('Sample: 2000 voters, 20 candidates');
}

async function create() {
  busy.value = true;
  error.value = '';
  try {
    const e = await elections.create({
      name: name.value.trim() || 'Untitled election',
      ballotsText: text.value,
    });
    // Saved, so there is nothing left to lose by leaving.
    text.value = '';
    await navigateTo(`/elections/${e.id}`);
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}

async function remove(e: ElectionSummary) {
  if (!confirm(`Delete "${e.name}"? This can't be undone.`)) return;
  error.value = '';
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
      <p v-if="list === null" class="muted">
        {{ loadFailed ? "Couldn't load your elections." : 'Loading…' }}
      </p>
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
        <p v-if="notice" class="muted">{{ notice }}</p>
        <div class="row">
          <label class="button">
            Load a file…
            <input
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              class="visually-hidden"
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
</style>
