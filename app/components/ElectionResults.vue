<script setup lang="ts">
/**
 * Voter and candidate counts, who wins, parse problems, and the pairwise
 * graph and matrix for a ballot text. The default slot goes between the
 * summary and the graph.
 */
const props = defineProps<{ ballotsText: string }>();

const parsed = computed(() => parseBallots(props.ballotsText));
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
</script>

<template>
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
      candidates. Every name between commas counts as a candidate, so check that
      lines don't start with something else, such as a voter ID or a date. Names
      found include
      <template v-for="(c, k) in parsed.candidates.slice(0, 3)" :key="c"
        ><template v-if="k > 0">, </template><code>{{ c }}</code></template
      >.
    </p>
    <details v-if="parsed.issues.length" class="issues">
      <summary class="error">
        {{ problemLines }} line{{ problemLines === 1 ? '' : 's' }} with problems
      </summary>
      <ul>
        <li v-for="(issue, k) in parsed.issues.slice(0, MAX_ISSUES)" :key="k">
          Line {{ issue.line }}: {{ issue.message }}
        </li>
        <li v-if="parsed.issues.length > MAX_ISSUES">
          and {{ parsed.issues.length - MAX_ISSUES }} more
        </li>
      </ul>
    </details>
  </section>

  <slot />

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

<style scoped>
.hint {
  margin: 0.5rem 0 0;
}
.issues {
  margin-top: 0.5rem;
  font-size: 0.9rem;
}
</style>
