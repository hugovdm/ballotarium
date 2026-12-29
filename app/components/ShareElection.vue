<script setup lang="ts">
import type { ElectionInput } from '~/data/elections';

/**
 * Makes an encrypted share link for a snapshot of an election. Ballots are
 * encrypted in this browser; the server only stores the ciphertext, and the
 * key exists only in the link.
 */
const props = defineProps<{ election: ElectionInput; dirty?: boolean }>();

const shared = useSharedElections();
const url = ref('');
const busy = ref(false);
const error = ref('');
const copied = ref(false);

async function share() {
  busy.value = true;
  error.value = '';
  copied.value = false;
  try {
    url.value = (await shared.share(props.election)).url;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value);
    copied.value = true;
  } catch {
    error.value = 'Could not copy. Select the link and copy it by hand.';
  }
}

// A new snapshot is needed after edits; drop the old link from view.
watch(
  () => [props.election.name, props.election.ballotsText],
  () => {
    url.value = '';
  },
);
</script>

<template>
  <section>
    <h2>Share</h2>
    <p class="muted">
      Makes a link to a snapshot of this election. The ballots are encrypted in
      your browser before upload, and the key is only in the link, so the server
      can't read them. Anyone with the link can.
    </p>
    <p v-if="dirty" class="muted">Save your changes first to share them.</p>
    <p v-if="error" class="error">{{ error }}</p>
    <div v-if="url" class="row">
      <input
        :value="url"
        type="text"
        readonly
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button type="button" @click="copy">
        {{ copied ? 'Copied' : 'Copy link' }}
      </button>
    </div>
    <button v-else type="button" :disabled="busy" @click="share">
      {{ busy ? 'Encrypting…' : 'Create encrypted link' }}
    </button>
  </section>
</template>

<style scoped>
.row input {
  flex: 1 1 16rem;
}
</style>
