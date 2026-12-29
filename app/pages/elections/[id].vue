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

      <ElectionResults :ballots-text="analysedText">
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
              One ballot per line, most preferred first, separated by commas.
              Use = for ties (<code>Bob=Carol,Alice</code>) and a count prefix
              for repeated ballots (<code>12: Carol,Alice</code>). Candidates
              left off a ballot rank below the ones on it. Lines starting with #
              are ignored.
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

        <ShareElection :election="election" :dirty="dirty" />
      </ElectionResults>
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
</style>
