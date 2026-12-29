<script setup lang="ts">
import type { PairwiseMatrix } from '~/utils/pairwise';

/**
 * The pairwise preference graph: one node per candidate on a circle, and an
 * arrow from each pairwise winner to the loser, thicker for larger margins.
 * Nodes are placed clockwise from the top by pairwise wins, so most arrows
 * run clockwise; arrows running the other way are drawn in orange, since
 * every Condorcet cycle needs at least one.
 * Click a candidate to show only their contests.
 */
const props = defineProps<{ matrix: PairwiseMatrix }>();

const SIZE = 800;
const CENTER = SIZE / 2;
const RADIUS = 300;
const NODE_R = 14;

const selected = ref<number | null>(null);
/** Hide edges whose margin is below this share of the voters, in percent. */
const minMarginPct = ref(0);

// Every edit re-parses into a new candidates array; only drop the selection
// when the candidates themselves change.
watch(
  () => props.matrix.candidates.join('\n'),
  () => {
    selected.value = null;
  },
);

const record = computed(() => pairwiseRecord(props.matrix));
const edges = computed(() => pairwiseEdges(props.matrix));
const maxMargin = computed(() => edges.value[0]?.margin ?? 1);

/** Total voters who expressed a preference between at least one pair. */
const voters = computed(() => {
  const { d } = props.matrix;
  let max = 0;
  for (let i = 0; i < d.length; i++)
    for (let j = i + 1; j < d.length; j++)
      max = Math.max(max, d[i]![j]! + d[j]![i]!);
  return max || 1;
});

/** Candidate indices in display order: most pairwise wins first. */
const order = computed(() =>
  props.matrix.candidates
    .map((_, i) => i)
    .sort((a, b) => {
      const ra = record.value[a]!,
        rb = record.value[b]!;
      return rb.wins - rb.losses - (ra.wins - ra.losses);
    }),
);

/** Display position of each candidate index. */
const rank = computed(() => {
  const r: number[] = [];
  order.value.forEach((index, k) => {
    r[index] = k;
  });
  return r;
});

const upsetCount = computed(
  () =>
    edges.value.filter((e) => rank.value[e.winner]! > rank.value[e.loser]!)
      .length,
);

/** The selected candidate's contests, for reading on touch screens where hover titles don't show. */
const contests = computed(() => {
  const s = selected.value;
  if (s === null) return [];
  const { d, candidates } = props.matrix;
  return order.value
    .filter((j) => j !== s)
    .map((j) => ({
      name: candidates[j]!,
      votesFor: d[s]![j]!,
      votesAgainst: d[j]![s]!,
    }));
});

const nodes = computed(() => {
  const n = order.value.length;
  const out: {
    index: number;
    name: string;
    x: number;
    y: number;
    angle: number;
    wins: number;
    losses: number;
  }[] = [];
  order.value.forEach((index, k) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * k) / Math.max(n, 1);
    out[index] = {
      index,
      name: props.matrix.candidates[index]!,
      x: CENTER + RADIUS * Math.cos(angle),
      y: CENTER + RADIUS * Math.sin(angle),
      angle,
      wins: record.value[index]!.wins,
      losses: record.value[index]!.losses,
    };
  });
  return out;
});

const visibleEdges = computed(() => {
  const threshold = (minMarginPct.value / 100) * voters.value;
  return (
    edges.value
      .filter((e) => e.margin >= threshold)
      .filter(
        (e) =>
          selected.value === null ||
          e.winner === selected.value ||
          e.loser === selected.value,
      )
      .map((e) => {
        const a = nodes.value[e.winner]!,
          b = nodes.value[e.loser]!;
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len,
          uy = dy / len;
        const strength = e.margin / maxMargin.value;
        // Arrows that run against the display order (a lower-placed candidate
        // beating a higher one) are where cycles live, so they get their own colour.
        let kind: 'win' | 'loss' | 'plain' | 'upset' =
          rank.value[e.winner]! > rank.value[e.loser]! ? 'upset' : 'plain';
        if (selected.value !== null)
          kind = e.winner === selected.value ? 'win' : 'loss';
        return {
          ...e,
          key: `${e.winner}-${e.loser}`,
          x1: a.x + ux * NODE_R,
          y1: a.y + uy * NODE_R,
          x2: b.x - ux * NODE_R,
          y2: b.y - uy * NODE_R,
          // Arrowhead in the middle of the edge, so heads don't pile up on nodes.
          mx: (a.x + b.x) / 2 + ux * 6,
          my: (a.y + b.y) / 2 + uy * 6,
          width: 1 + 5 * strength,
          opacity:
            selected.value !== null
              ? 0.85
              : kind === 'upset'
                ? 0.9
                : 0.1 + 0.5 * strength,
          kind,
          label: `${props.matrix.candidates[e.winner]} beats ${props.matrix.candidates[e.loser]}: ${e.votesFor} to ${e.votesAgainst} (margin ${e.margin})`,
        };
      })
      // Draw the strongest edges last so they sit on top.
      .reverse()
  );
});

function labelPos(node: { x: number; y: number; angle: number }) {
  const r = RADIUS + NODE_R + 8;
  const cos = Math.cos(node.angle);
  return {
    x: CENTER + r * cos,
    y: CENTER + r * Math.sin(node.angle),
    anchor: Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end',
    baseline:
      Math.sin(node.angle) < -0.8
        ? 'auto'
        : Math.sin(node.angle) > 0.8
          ? 'hanging'
          : 'middle',
  };
}

function toggle(i: number) {
  selected.value = selected.value === i ? null : i;
}
</script>

<template>
  <div class="graph">
    <div class="controls">
      <label>
        Hide margins under {{ minMarginPct }}% of voters
        <input
          v-model.number="minMarginPct"
          type="range"
          min="0"
          max="50"
          step="1"
        />
      </label>
      <span v-if="selected !== null" class="focus">
        Showing {{ matrix.candidates[selected] }}:
        <span class="win">wins</span> and <span class="loss">losses</span>
        <button type="button" @click="selected = null">Show all</button>
      </span>
      <span v-else class="hint">
        <template v-if="upsetCount > 0">
          <span class="upset"
            >{{ upsetCount }} orange arrow{{
              upsetCount === 1 ? '' : 's'
            }}</span
          >
          run{{ upsetCount === 1 ? 's' : '' }} against the order (part of a
          cycle).
        </template>
        <template v-else>No cycles: every arrow runs clockwise.</template>
        Tap a candidate to see only their contests.
      </span>
    </div>

    <svg
      :viewBox="`-60 -20 ${SIZE + 120} ${SIZE + 40}`"
      role="img"
      aria-label="Pairwise preference graph"
    >
      <defs>
        <marker
          v-for="kind in ['plain', 'upset', 'win', 'loss']"
          :id="`arrow-${kind}`"
          :key="kind"
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="14"
          markerHeight="14"
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 z" :class="`head-${kind}`" />
        </marker>
      </defs>

      <polyline
        v-for="e in visibleEdges"
        :key="e.key"
        :points="`${e.x1},${e.y1} ${e.mx},${e.my} ${e.x2},${e.y2}`"
        :stroke-width="e.width"
        :stroke-opacity="e.opacity"
        fill="none"
        :class="`edge-${e.kind}`"
        :marker-mid="`url(#arrow-${e.kind})`"
      >
        <title>{{ e.label }}</title>
      </polyline>

      <g
        v-for="node in nodes"
        :key="node.index"
        class="node"
        :class="{
          selected: selected === node.index,
          dimmed: selected !== null && selected !== node.index,
        }"
        @click="toggle(node.index)"
      >
        <title>
          {{ node.name }}: {{ node.wins }} wins, {{ node.losses }} losses
        </title>
        <circle :cx="node.x" :cy="node.y" :r="NODE_R" />
        <text
          :x="labelPos(node).x"
          :y="labelPos(node).y"
          :text-anchor="labelPos(node).anchor"
          :dominant-baseline="labelPos(node).baseline"
        >
          {{ node.name }}
        </text>
      </g>
    </svg>

    <ul v-if="selected !== null" class="contests">
      <li
        v-for="c in contests"
        :key="c.name"
        :class="
          c.votesFor > c.votesAgainst
            ? 'win'
            : c.votesFor < c.votesAgainst
              ? 'loss'
              : ''
        "
      >
        {{
          c.votesFor > c.votesAgainst
            ? 'beats'
            : c.votesFor < c.votesAgainst
              ? 'loses to'
              : 'ties'
        }}
        {{ c.name }}, {{ c.votesFor }} to {{ c.votesAgainst }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.graph svg {
  width: 100%;
  max-width: 900px;
  height: auto;
  display: block;
  margin: 0 auto;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  align-items: center;
  font-size: 0.9rem;
}
.controls label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}
.hint {
  color: #666;
}
.win {
  color: #15803d;
  font-weight: 600;
}
.loss {
  color: #b91c1c;
  font-weight: 600;
}
.upset {
  color: #ea580c;
  font-weight: 600;
}
.contests {
  columns: 14rem;
  font-size: 0.85rem;
  padding-left: 1.2rem;
}
.contests li {
  font-weight: normal;
}
.edge-plain {
  stroke: #1e3a8a;
}
.edge-upset {
  stroke: #ea580c;
}
.edge-win {
  stroke: #16a34a;
}
.edge-loss {
  stroke: #dc2626;
}
.head-plain {
  fill: #1e3a8a;
}
.head-upset {
  fill: #ea580c;
}
.head-win {
  fill: #16a34a;
}
.head-loss {
  fill: #dc2626;
}
.node {
  cursor: pointer;
}
.node circle {
  fill: #fff;
  stroke: #1e3a8a;
  stroke-width: 2;
}
.node.selected circle {
  fill: #1e3a8a;
}
.node.dimmed text {
  fill: #888;
}
.node text {
  font-size: 18px;
  fill: #111;
  user-select: none;
}
</style>
