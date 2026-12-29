<script setup lang="ts">
import type { Election } from '~/data/elections';

const route = useRoute();
const elections = useElections();

const election = ref<Election | null>(null);
const notFound = ref(false);
const error = ref('');

const name = ref('');
const text = ref('');
/** The text the results are computed from, trailing edits by a moment. */
const analysedText = ref('');
const saving = ref(false);
const editing = ref(false);

onMounted(async () => {
  try {
    const e = await elections.get(String(route.params.id));
    if (!e) {
      notFound.value = true;
      return;
    }
    election.value = e;
    name.value = e.name;
    text.value = e.ballotsText;
    analysedText.value = e.ballotsText;
  } catch (e) {
    error.value = String(e);
  }
});

let timer: ReturnType<typeof setTimeout> | undefined;
watch(text, (t) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    analysedText.value = t;
  }, 300);
});
onBeforeUnmount(() => clearTimeout(timer));

const parsed = computed(() => parseBallots(analysedText.value));
const matrix = computed(() => pairwiseMatrix(parsed.value));
const winner = computed(() => condorcetWinner(matrix.value));

const dirty = computed(
  () =>
    election.value !== null &&
    (name.value !== election.value.name ||
      text.value !== election.value.ballotsText),
);

async function save() {
  if (!election.value) return;
  saving.value = true;
  try {
    election.value = await elections.update(election.value.id, {
      name: name.value.trim() || 'Untitled election',
      ballotsText: text.value,
    });
    name.value = election.value.name;
  } catch (e) {
    error.value = String(e);
  } finally {
    saving.value = false;
  }
}

function revert() {
  if (!election.value) return;
  name.value = election.value.name;
  text.value = election.value.ballotsText;
}

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (file) text.value = await file.text();
}

useHead(() => ({
  title: election.value
    ? `${election.value.name} · Ballotarium`
    : 'Ballotarium',
}));
</script>

<template>
  <div>
    <p><NuxtLink to="/">← All elections</NuxtLink></p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notFound">This election isn't saved in this browser.</p>
    <p v-else-if="!election && !error" class="muted">Loading…</p>

    <template v-else-if="election">
      <h1>{{ election.name }}</h1>

      <section>
        <div class="row">
          <strong>{{ parsed.voterCount }}</strong> voters ·
          <strong>{{ parsed.candidates.length }}</strong> candidates ·
          <span v-if="parsed.candidates.length < 2" class="muted"
            >add ballots to see results</span
          >
          <span v-else-if="winner !== null"
            >Condorcet winner:
            <strong>{{ parsed.candidates[winner] }}</strong></span
          >
          <span v-else>No Condorcet winner (there is a cycle at the top)</span>
        </div>
        <details v-if="parsed.issues.length" class="issues">
          <summary class="error">
            {{ parsed.issues.length }} line{{
              parsed.issues.length === 1 ? '' : 's'
            }}
            with problems
          </summary>
          <ul>
            <li v-for="(issue, k) in parsed.issues.slice(0, 50)" :key="k">
              Line {{ issue.line }}: {{ issue.message }}
            </li>
          </ul>
        </details>
      </section>

      <section>
        <div class="row between">
          <h2>Ballots</h2>
          <button type="button" @click="editing = !editing">
            {{ editing ? 'Hide' : 'Edit' }}
          </button>
        </div>
        <template v-if="editing || dirty">
          <p>
            <input v-model="name" type="text" placeholder="Election name" />
          </p>
          <p><textarea v-model="text" rows="12" spellcheck="false" /></p>
          <p class="muted">
            One ballot per line, most preferred first, separated by commas. Use
            = for ties (<code>Bob=Carol,Alice</code>) and a count prefix for
            repeated ballots (<code>12: Carol,Alice</code>). Candidates left off
            a ballot rank below the ones on it. Lines starting with # are
            ignored.
          </p>
          <div class="row">
            <label class="button">
              Replace from file…
              <input
                type="file"
                accept=".txt,.csv,text/plain,text/csv"
                hidden
                @change="onFile"
              />
            </label>
            <button type="button" :disabled="!dirty" @click="revert">
              Discard changes
            </button>
            <button
              type="button"
              class="primary"
              :disabled="!dirty || saving"
              @click="save"
            >
              Save
            </button>
          </div>
        </template>
      </section>

      <template v-if="parsed.candidates.length >= 2">
        <section>
          <h2>Results</h2>
          <VotingResults :parsed="parsed" :matrix="matrix" />
        </section>
        <section>
          <h2>Pairwise preference graph</h2>
          <PairwiseGraph :matrix="matrix" />
        </section>
        <section>
          <h2>Pairwise matrix</h2>
          <PairwiseTable :matrix="matrix" />
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.between {
  justify-content: space-between;
}
.between h2 {
  margin: 0;
}
.issues {
  margin-top: 0.5rem;
  font-size: 0.9rem;
}
</style>
