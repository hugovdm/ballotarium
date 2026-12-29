<script setup lang="ts">
import type { Election, ElectionInput } from '~/data/elections';

const route = useRoute();
const elections = useElections();

const election = ref<Election | null>(null);
const notFound = ref(false);
const error = ref('');
/** About the file that was loaded. */
const notice = ref('');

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
const tooMany = computed(() => parsed.value.candidates.length > MAX_CANDIDATES);
/** Null when there is nothing to compare, or too much. */
const matrix = computed(() =>
  parsed.value.candidates.length < 2 || tooMany.value
    ? null
    : pairwiseMatrix(parsed.value),
);

/** Who wins, or why nobody does. */
const outcome = computed(() => {
  if (!matrix.value) return null;
  const { candidates } = matrix.value;
  const winner = condorcetWinner(matrix.value);
  if (winner !== null) return { winner: candidates[winner]!, reason: '' };
  const unbeaten = unbeatenCandidates(matrix.value);
  if (unbeaten.length === 0)
    return { winner: null, reason: 'there is a cycle at the top' };
  if (unbeaten.length === 1)
    return {
      winner: null,
      reason: `${candidates[unbeaten[0]!]} is unbeaten, but not without ties`,
    };
  return {
    winner: null,
    reason:
      unbeaten.length <= 3
        ? `${unbeaten.map((i) => candidates[i]).join(' and ')} are unbeaten, but tied`
        : `${unbeaten.length} candidates are unbeaten, but tied`,
  };
});

const MAX_ISSUES = 50;
const problemLines = computed(
  () => new Set(parsed.value.issues.map((issue) => issue.line)).size,
);

const dirty = computed(
  () =>
    election.value !== null &&
    (name.value !== election.value.name ||
      text.value !== election.value.ballotsText),
);

useUnsavedWarning(dirty);

async function save() {
  const base = election.value;
  if (!base) return;
  const sent = { name: name.value, text: text.value };

  // Send only what was edited here, so that saving a new name doesn't put back
  // ballots that were since changed in another tab.
  const patch: Partial<ElectionInput> = {};
  const newName = sent.name.trim() || 'Untitled election';
  if (newName !== base.name) patch.name = newName;
  if (sent.text !== base.ballotsText) patch.ballotsText = sent.text;

  saving.value = true;
  error.value = '';
  try {
    if (patch.ballotsText !== undefined) {
      const stored = await elections.get(base.id);
      if (
        stored &&
        stored.ballotsText !== base.ballotsText &&
        stored.ballotsText !== patch.ballotsText &&
        !confirm(
          'These ballots were changed in another tab after you opened them here. Replace them with yours?',
        )
      )
        return;
    }
    const saved = await elections.update(base.id, patch);
    election.value = saved;
    // Show what is stored now, but keep anything typed while saving.
    if (name.value === sent.name) name.value = saved.name;
    if (text.value === sent.text) text.value = saved.ballotsText;
  } catch (e) {
    error.value = String(e);
  } finally {
    saving.value = false;
  }
}

function revert() {
  if (!election.value) return;
  notice.value = '';
  name.value = election.value.name;
  text.value = election.value.ballotsText;
}

async function onFile(event: Event) {
  error.value = '';
  try {
    const file = await readBallotsFile(event);
    if (!file) return;
    text.value = file.text;
    notice.value = file.notice;
  } catch (e) {
    error.value = String(e);
  }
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
          <strong>{{ parsed.voterCount }}</strong>
          {{ parsed.voterCount === 1 ? 'voter' : 'voters' }} ·
          <strong>{{ parsed.candidates.length }}</strong>
          {{ parsed.candidates.length === 1 ? 'candidate' : 'candidates' }} ·
          <span v-if="parsed.candidates.length === 0" class="muted"
            >add ballots to see results</span
          >
          <span v-else-if="parsed.candidates.length === 1" class="muted"
            >nobody to compare {{ parsed.candidates[0] }} with</span
          >
          <span v-else-if="tooMany" class="error">too many to compare</span>
          <span v-else-if="outcome?.winner"
            >Condorcet winner: <strong>{{ outcome.winner }}</strong></span
          >
          <span v-else>No Condorcet winner ({{ outcome?.reason }})</span>
        </div>
        <p v-if="tooMany" class="hint">
          The graph and matrix are shown for up to {{ MAX_CANDIDATES }}
          candidates. Every name between commas counts as a candidate, so check
          that lines don't start with something else, such as a voter ID or a
          date. Names found include
          <template v-for="(c, k) in parsed.candidates.slice(0, 3)" :key="c"
            ><template v-if="k > 0">, </template><code>{{ c }}</code></template
          >.
        </p>
        <details v-if="parsed.issues.length" class="issues">
          <summary class="error">
            {{ problemLines }} line{{ problemLines === 1 ? '' : 's' }} with
            problems
          </summary>
          <ul>
            <li
              v-for="(issue, k) in parsed.issues.slice(0, MAX_ISSUES)"
              :key="k"
            >
              Line {{ issue.line }}: {{ issue.message }}
            </li>
            <li v-if="parsed.issues.length > MAX_ISSUES">
              and {{ parsed.issues.length - MAX_ISSUES }} more
            </li>
          </ul>
        </details>
      </section>

      <section>
        <div class="row between">
          <h2>Ballots</h2>
          <span v-if="dirty && !editing" class="muted">Unsaved changes</span>
          <button type="button" @click="editing = !editing">
            {{ editing ? 'Hide' : 'Edit' }}
          </button>
        </div>
        <template v-if="editing">
          <p>
            <input v-model="name" type="text" placeholder="Election name" />
          </p>
          <p><textarea v-model="text" rows="12" spellcheck="false" /></p>
          <p v-if="notice" class="muted">{{ notice }}</p>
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
                class="visually-hidden"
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

      <template v-if="matrix">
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
.hint {
  margin: 0.5rem 0 0;
}
.issues {
  margin-top: 0.5rem;
  font-size: 0.9rem;
}
</style>
