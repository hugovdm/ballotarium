<script setup lang="ts">
/**
 * Voter and candidate counts, the Condorcet winner, parse problems, the
 * results under each voting method, and the pairwise graph and matrix for a
 * ballot text. The default slot goes between the summary and the results.
 */
const props = defineProps<{ ballotsText: string }>();

const parsed = computed(() => parseBallots(props.ballotsText));
const matrix = computed(() => pairwiseMatrix(parsed.value));
const winner = computed(() => condorcetWinner(matrix.value));
</script>

<template>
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

  <slot />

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

<style scoped>
.issues {
  margin-top: 0.5rem;
  font-size: 0.9rem;
}
</style>
