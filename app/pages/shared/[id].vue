<script setup lang="ts">
import type { ElectionInput } from '~/data/elections';

/**
 * Opens a shared election. The link's #key=... was already taken out of the
 * address bar before any other script ran (utils/scrubShareKeyScript.ts), so
 * it isn't in history, bookmarks or analytics. The key stays in memory so
 * people can switch to other elections and back; after a reload or "Lock" it
 * is gone, and the user pastes the link again.
 */
const route = useRoute();
const id = String(route.params.id);
const shared = useSharedElections();
const elections = useElections();

const election = ref<ElectionInput | null>(null);
const needsKey = ref(false);
const notFound = ref(false);
const error = ref('');
const busy = ref(false);
const pasted = ref('');
/** Kept only to rebuild the link for copying; never stored. */
let keyText = '';

async function open(key: string) {
  busy.value = true;
  error.value = '';
  try {
    const e = await shared.open(id, key);
    if (!e) {
      notFound.value = true;
      return;
    }
    keyText = key;
    election.value = e;
    needsKey.value = false;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    needsKey.value = true;
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  const key =
    shared.takeLinkKey(route.path) ?? shared.unlocked.get(id)?.keyText;
  if (key) open(key);
  else needsKey.value = true;
});

async function saveCopy() {
  if (!election.value) return;
  try {
    const e = await elections.create(election.value);
    await navigateTo(`/elections/${e.id}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

function lock() {
  shared.lock(id);
  keyText = '';
  pasted.value = '';
  election.value = null;
  needsKey.value = true;
}

const copied = ref(false);
async function copyLink() {
  await navigator.clipboard.writeText(shareUrl(id, keyText));
  copied.value = true;
}

useHead(() => ({
  title: election.value
    ? `${election.value.name} · Ballotarium`
    : 'Shared election · Ballotarium',
}));
</script>

<template>
  <div>
    <p><NuxtLink to="/">← All elections</NuxtLink></p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notFound">There is no shared election at this link.</p>

    <section v-else-if="needsKey">
      <h2>Paste the share link</h2>
      <p class="muted">
        This election is encrypted. Paste the full link you were sent (or just
        its key) to open it. The key stays in this browser.
      </p>
      <form class="row" @submit.prevent="open(keyFromPastedText(pasted))">
        <input
          v-model="pasted"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="https://…#key=…"
        />
        <button
          type="submit"
          class="primary"
          :disabled="busy || !pasted.trim()"
        >
          Open
        </button>
      </form>
    </section>

    <p v-else-if="!election" class="muted">Decrypting…</p>

    <template v-else>
      <h1>{{ election.name }}</h1>
      <ElectionResults :ballots-text="election.ballotsText">
        <section>
          <p class="muted">
            A private election: a read-only, encrypted snapshot, unlocked until
            you lock it or reload the page. A saved copy is not encrypted.
          </p>
          <div class="row">
            <button type="button" class="primary" @click="saveCopy">
              Save a copy in this browser
            </button>
            <button type="button" @click="copyLink">
              {{ copied ? 'Copied' : 'Copy link' }}
            </button>
            <button type="button" @click="lock">Lock</button>
          </div>
        </section>
      </ElectionResults>
    </template>
  </div>
</template>

<style scoped>
form input {
  flex: 1 1 16rem;
}
</style>
