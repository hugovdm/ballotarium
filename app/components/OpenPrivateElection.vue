<script setup lang="ts">
/**
 * Opens a private (encrypted) election from its link, without putting the key
 * in the address bar. Lists the ones already unlocked since the page loaded.
 */
const router = useRouter();
const shared = useSharedElections();
const { unlocked } = shared;

const pasted = ref('');
const error = ref('');

async function open() {
  const link = parseShareLink(pasted.value);
  if (!link) {
    error.value = 'Paste the full link, including the part after #key=.';
    return;
  }
  error.value = '';
  stashShareKey(sharedPath(link.id), link.key);
  await router.push(sharedPath(link.id));
}
</script>

<template>
  <section>
    <h2>Private elections</h2>
    <p class="muted">
      Encrypted: the ballots can only be read with the key in the link. Unlocked
      elections stay in the list until you lock them or reload the page, then
      need their link again. To make one, open a saved election and choose
      "Create encrypted link".
    </p>
    <ul v-if="unlocked.size" class="unlocked">
      <li v-for="e in unlocked.values()" :key="e.id">
        <RouterLink :to="sharedPath(e.id)">{{ e.name }}</RouterLink>
        <button type="button" @click="shared.lock(e.id)">Lock</button>
      </li>
    </ul>
    <p v-if="error" class="error">{{ error }}</p>
    <form class="row" @submit.prevent="open">
      <input
        v-model="pasted"
        type="text"
        autocomplete="off"
        spellcheck="false"
        aria-label="Private election link"
        placeholder="https://…/shared/…#key=…"
      />
      <button type="submit" class="primary" :disabled="!pasted.trim()">
        Unlock
      </button>
    </form>
  </section>
</template>

<style scoped>
form input {
  flex: 1 1 16rem;
}
.unlocked {
  list-style: none;
  padding: 0;
  margin: 0 0 0.75rem;
}
.unlocked li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  align-items: center;
  padding: 0.5rem 0;
  border-bottom: 1px solid #f0f0f0;
}
.unlocked a {
  font-weight: 600;
  flex: 1 1 12rem;
}
</style>
