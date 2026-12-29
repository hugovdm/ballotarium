<script setup lang="ts">
import type { ParsedBallots } from '~/utils/ballots';
import type { PairwiseMatrix } from '~/utils/pairwise';
import type {
  MethodId,
  MethodResult,
  StrengthMeasure,
} from '~/utils/votingMethods';

/**
 * Final results under a chosen voting method: the ranking, then the working
 * behind it (Schulze path strengths, locked pairs, runoff rounds or Borda
 * scores). Above it, a one-line comparison of every method's winner.
 * The chosen method is kept in the URL (?method=...) so it can be linked.
 */
const props = defineProps<{ parsed: ParsedBallots; matrix: PairwiseMatrix }>();

const route = useRoute();
const router = useRouter();

const method = computed<MethodId>({
  get: () => {
    const q = String(route.query.method ?? '');
    return METHODS.find((x) => x.id === q)?.id ?? 'schulze';
  },
  set: (id) => {
    router.replace({ query: { ...route.query, method: id } });
  },
});
const measure = ref<StrengthMeasure>('winning');

const info = computed(() => METHODS.find((x) => x.id === method.value)!);
const isCondorcet = computed(
  () => method.value === 'schulze' || method.value === 'rankedPairs',
);

const result = computed<MethodResult>(() =>
  runMethod(method.value, props.parsed, props.matrix, measure.value),
);
const all = computed(() =>
  METHODS.map((x) => ({
    ...x,
    winners:
      runMethod(x.id, props.parsed, props.matrix, measure.value).ranking[0] ??
      [],
  })),
);

const name = (c: number) => props.matrix.candidates[c];
const names = (g: number[]) => g.map(name).join(', ');

/** Places with ties shown as shared: 1, 2, 2, 4. */
const places = computed(() => {
  let place = 1;
  return result.value.ranking.map((group) => {
    const row = { place, group };
    place += group.length;
    return row;
  });
});

const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
const pct = (x: number, total: number) =>
  total ? `${((100 * x) / total).toFixed(1)}%` : '';

// Schulze: show the path matrix in ranking order.
const order = computed(() => result.value.ranking.flat());

// IRV: candidates in final order, one column per round.
function irvCell(c: number, r: number) {
  if (result.value.method !== 'irv') return '';
  const v = result.value.rounds[r]!.votes[c];
  return v === null || v === undefined ? '' : fmt(v);
}
function irvActive(r: number) {
  if (result.value.method !== 'irv') return 0;
  const round = result.value.rounds[r]!;
  return round.votes.reduce<number>((s, v) => s + (v ?? 0), 0);
}

const showAllPairs = ref(false);
const shownPairs = computed(() => {
  if (result.value.method !== 'rankedPairs') return [];
  // By default the 40 strongest pairs, plus every skipped pair.
  return result.value.pairs.filter(
    (p, k) => showAllPairs.value || k < 40 || !p.locked,
  );
});
</script>

<template>
  <div>
    <div class="row">
      <label>
        Method
        <select v-model="method">
          <option v-for="x in METHODS" :key="x.id" :value="x.id">
            {{ x.name }}
          </option>
        </select>
      </label>
      <label v-if="isCondorcet">
        Strength of a win
        <select v-model="measure">
          <option value="winning">Winning votes</option>
          <option value="margin">Margin</option>
        </select>
      </label>
    </div>
    <p class="muted">{{ info.summary }}</p>

    <div class="winner">
      <template v-if="result.ranking[0]!.length === 1">
        Winner: <strong>{{ name(result.ranking[0]![0]!) }}</strong>
      </template>
      <template v-else>
        Tie for first: <strong>{{ names(result.ranking[0]!) }}</strong>
      </template>
    </div>

    <details class="compare">
      <summary>Winner under each method</summary>
      <ul>
        <li v-for="x in all" :key="x.id">
          {{ x.name }}: <strong>{{ names(x.winners) }}</strong>
        </li>
      </ul>
    </details>

    <h3>Final ranking</h3>
    <ol class="ranking">
      <li v-for="row in places" :key="row.place" :value="row.place">
        {{ names(row.group) }}
        <span v-if="row.group.length > 1" class="muted">(tied)</span>
        <span v-if="result.method === 'borda'" class="muted">
          · {{ fmt(result.scores[row.group[0]!]!) }} points
        </span>
      </li>
    </ol>

    <!-- Schulze -->
    <template v-if="result.method === 'schulze'">
      <h3>Strongest paths</h3>
      <p class="muted">
        Row A, column B: the strength of the strongest chain of pairwise wins
        from A to B (a chain is as strong as its weakest link). A ranks above B
        when that beats the reverse.
      </p>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th />
              <th v-for="j in order" :key="j" class="col">
                <span>{{ name(j) }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="i in order" :key="i">
              <th class="rowh">{{ name(i) }}</th>
              <td
                v-for="j in order"
                :key="j"
                :class="
                  i === j
                    ? 'self'
                    : result.paths[i]![j]! > result.paths[j]![i]!
                      ? 'win'
                      : result.paths[i]![j]! < result.paths[j]![i]!
                        ? 'loss'
                        : 'tie'
                "
              >
                {{ i === j ? '' : result.paths[i]![j] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Ranked Pairs -->
    <template v-else-if="result.method === 'rankedPairs'">
      <h3>Pairs, strongest first</h3>
      <p v-if="result.tieBreakMattered" class="warn">
        Some pairs had exactly equal strength and one of them was skipped, so
        the order between them mattered. It was set by a tie-break ranking (the
        Borda ranking); Maximum Majority Voting proper draws that ranking from
        random ballots.
      </p>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th class="left">Pair</th>
              <th>For</th>
              <th>Against</th>
              <th class="left">Result</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(p, k) in shownPairs"
              :key="k"
              :class="p.locked ? '' : 'skipped'"
            >
              <td class="left">{{ name(p.winner) }} › {{ name(p.loser) }}</td>
              <td>{{ p.votesFor }}</td>
              <td>{{ p.votesAgainst }}</td>
              <td class="left">
                {{ p.locked ? 'locked' : 'skipped (would form a cycle)'
                }}{{ p.tiedStrength ? ' · equal strength' : '' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="result.pairs.length > 40" class="muted">
        <button type="button" @click="showAllPairs = !showAllPairs">
          {{
            showAllPairs
              ? 'Show fewer'
              : `Show all ${result.pairs.length} pairs`
          }}
        </button>
        Skipped pairs: {{ result.pairs.filter((p) => !p.locked).length }}
      </p>
    </template>

    <!-- IRV -->
    <template v-else-if="result.method === 'irv'">
      <h3>Rounds</h3>
      <p class="muted">
        A ballot whose top remaining choice is a tie splits its vote equally
        between them.
        <template v-if="result.majorityRound !== null"
          >A candidate first had a majority of active votes in round
          {{ result.majorityRound + 1 }}.</template
        >
      </p>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th />
              <th v-for="(_, r) in result.rounds" :key="r">
                Round {{ r + 1 }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in order" :key="c">
              <th class="rowh">{{ name(c) }}</th>
              <td
                v-for="(round, r) in result.rounds"
                :key="r"
                :class="round.eliminated.includes(c) ? 'loss' : ''"
                :title="
                  round.votes[c] != null
                    ? pct(round.votes[c]!, irvActive(r))
                    : ''
                "
              >
                {{ irvCell(c, r) }}
              </td>
            </tr>
            <tr class="foot">
              <th class="rowh">Exhausted</th>
              <td v-for="(round, r) in result.rounds" :key="r">
                {{ fmt(round.exhausted) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul class="notes">
        <li
          v-for="(round, r) in result.rounds.filter((x) => x.tieNote)"
          :key="r"
        >
          Round {{ result.rounds.indexOf(round) + 1 }}: {{ round.tieNote }}
          <template v-if="round.eliminated.length"
            >({{ names(round.eliminated) }})</template
          >
        </li>
      </ul>
    </template>

    <!-- Borda -->
    <template v-else-if="result.method === 'borda'">
      <p class="muted">
        Points out of a possible {{ fmt(result.maxScore) }}. Candidates left off
        a ballot share its bottom places.
      </p>
    </template>
  </div>
</template>

<style scoped>
label {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
  max-width: 100%;
}
select {
  font: inherit;
  padding: 0.3rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  max-width: 100%;
}
h3 {
  font-size: 1rem;
  margin: 1rem 0 0.5rem;
}
.winner {
  font-size: 1.15rem;
  margin: 0.5rem 0;
}
.compare {
  font-size: 0.9rem;
}
.compare ul {
  margin: 0.25rem 0;
}
.ranking {
  margin: 0;
  padding-left: 2rem;
}
.warn {
  background: #fef9c3;
  padding: 0.5rem;
  border-radius: 6px;
  font-size: 0.9rem;
}
.notes {
  font-size: 0.85rem;
  color: #666;
}
.scroll {
  overflow-x: auto;
}
table {
  border-collapse: collapse;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 0.2rem 0.35rem;
  text-align: right;
  border: 1px solid #e5e7eb;
}
.left {
  text-align: left;
}
th.rowh {
  text-align: left;
  position: sticky;
  left: 0;
  background: #fff;
  white-space: nowrap;
}
th.col {
  vertical-align: bottom;
  height: 6rem;
}
th.col span {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
  white-space: nowrap;
}
.win {
  background: #dcfce7;
}
.loss {
  background: #fee2e2;
}
.tie {
  background: #fef9c3;
}
.self {
  background: #f3f4f6;
}
.skipped {
  color: #b91c1c;
}
.foot th,
.foot td {
  color: #666;
}
</style>
