<script setup lang="ts">
import { findCaseStudy } from '~/data/caseStudies';

/** A public case study: read-only, bundled with the app, no key needed. */
const route = useRoute();
const elections = useElections();

const study = findCaseStudy(String(route.params.slug));
if (!study)
  throw createError({
    statusCode: 404,
    statusMessage: 'No such case study',
    fatal: true,
  });

const error = ref('');
async function saveCopy() {
  try {
    const e = await elections.create({
      name: `${study!.name} (copy)`,
      ballotsText: study!.ballotsText,
    });
    await navigateTo(`/elections/${e.id}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

useHead({ title: `${study.name} · Ballotarium` });
</script>

<template>
  <div v-if="study">
    <p><NuxtLink to="/">← All elections</NuxtLink></p>
    <p v-if="error" class="error">{{ error }}</p>
    <h1>{{ study.name }}</h1>
    <ElectionResults :ballots-text="study.ballotsText">
      <section>
        <h2>About this election</h2>
        <p>{{ study.description }}</p>
        <p class="muted">
          Source<template v-if="study.sources.length > 1">s</template>:
          <template v-for="(s, k) in study.sources" :key="s.url"
            ><template v-if="k > 0">; </template
            ><a :href="s.url" rel="noopener">{{ s.title }}</a></template
          >
        </p>
        <button type="button" @click="saveCopy">Save an editable copy</button>
      </section>
    </ElectionResults>
  </div>
</template>
