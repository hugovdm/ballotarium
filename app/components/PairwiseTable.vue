<script setup lang="ts">
import type { PairwiseMatrix } from '~/utils/pairwise';

/**
 * The pairwise matrix: the cell in row A, column B is the number of voters
 * who rank A above B. Green where A wins that contest, red where A loses.
 * Rows are ordered by pairwise wins minus losses.
 */
const props = defineProps<{ matrix: PairwiseMatrix }>();

const record = computed(() => pairwiseRecord(props.matrix));
const order = computed(() =>
  props.matrix.candidates
    .map((_, i) => i)
    .sort((a, b) => {
      const ra = record.value[a]!,
        rb = record.value[b]!;
      return rb.wins - rb.losses - (ra.wins - ra.losses);
    }),
);

function cellClass(i: number, j: number) {
  if (i === j) return 'self';
  const a = props.matrix.d[i]![j]!,
    b = props.matrix.d[j]![i]!;
  return a > b ? 'win' : a < b ? 'loss' : 'tie';
}
</script>

<template>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th
            class="corner"
            title="Each cell counts the voters who rank the row candidate above the column candidate"
          >
            Row over column
          </th>
          <th v-for="j in order" :key="j" class="col">
            <span>{{ matrix.candidates[j] }}</span>
          </th>
          <th>W–L–T</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="i in order" :key="i">
          <th class="row">{{ matrix.candidates[i] }}</th>
          <td v-for="j in order" :key="j" :class="cellClass(i, j)">
            {{ i === j ? '' : matrix.d[i]![j] }}
          </td>
          <td class="record">
            {{ record[i]!.wins }}–{{ record[i]!.losses }}–{{ record[i]!.ties }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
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
/* Fixed minimum widths, so column widths don't depend on how each machine
   measures the digits (and screenshots line up everywhere). */
td,
th.col {
  min-width: 3rem;
}
th.row,
th.corner {
  min-width: 6rem;
}
.record {
  min-width: 4.5rem;
}
th.row {
  text-align: left;
  position: sticky;
  left: 0;
  background: #fff;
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
th.corner {
  font-weight: normal;
  color: #666;
  text-align: left;
  vertical-align: bottom;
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
.record {
  white-space: nowrap;
}
</style>
