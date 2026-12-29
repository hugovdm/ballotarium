<script setup lang="ts">
import type { PairwiseEdge, PairwiseMatrix } from '~/utils/pairwise';

/**
 * The pairwise preference graph: one node per candidate on a circle, and an
 * arrow from each pairwise winner to the loser, thicker for larger margins.
 * Nodes are placed clockwise from the top in pairwiseOrder, so most arrows
 * go from an earlier candidate to a later one. Arrows that go back are drawn
 * in orange: they are where the cycles are.
 * Click a candidate, or press Enter on one, to show only their contests.
 */
const props = defineProps<{ matrix: PairwiseMatrix }>();

const MAX_WIDTH = 900;

const selected = ref<number | null>(null);
/** Hide edges whose margin is below this share of the voters, in percent. */
const minMarginPct = ref(0);

// The graph is laid out for the width it gets, rather than scaled down to it,
// so that names stay readable on a phone.
const container = ref<HTMLElement | null>(null);
const width = ref(MAX_WIDTH);
let observer: ResizeObserver | undefined;
onMounted(() => {
  const measure = () => {
    if (container.value)
      width.value = Math.min(MAX_WIDTH, container.value.clientWidth);
  };
  measure();
  // In the next frame, because the new layout changes the observed height.
  observer = new ResizeObserver(() => requestAnimationFrame(measure));
  observer.observe(container.value!);
});
onBeforeUnmount(() => observer?.disconnect());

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
const order = computed(() => pairwiseOrder(props.matrix));

/** Display position of each candidate index. */
const rank = computed(() => {
  const r: number[] = [];
  order.value.forEach((index, k) => {
    r[index] = k;
  });
  return r;
});

const layout = computed(() =>
  graphLayout(
    order.value.map((index) => props.matrix.candidates[index]!),
    width.value,
  ),
);

/** The candidates in display order. */
const nodes = computed(() =>
  order.value.map((index, k) => {
    const { wins, losses } = record.value[index]!;
    return {
      ...layout.value.nodes[k]!,
      index,
      title: `${props.matrix.candidates[index]}: ${wins} wins, ${losses} losses`,
    };
  }),
);

/** In whole numbers: 7 / 100 * 100 is a little more than 7. */
function isHidden(e: PairwiseEdge) {
  return e.margin * 100 < minMarginPct.value * props.matrix.voters;
}

/**
 * Arrows from a lower-placed candidate to a higher one. The order guarantees
 * that each is part of a cycle, and that every cycle has at least one.
 */
const cycleArrows = computed(() => {
  const arrows = edges.value.filter(
    (e) => rank.value[e.winner]! > rank.value[e.loser]!,
  );
  return {
    total: arrows.length,
    hidden: arrows.filter(isHidden).length,
  };
});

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

const visibleEdges = computed(() => {
  const r = layout.value.nodeRadius;
  return (
    edges.value
      .filter((e) => !isHidden(e))
      .filter(
        (e) =>
          selected.value === null ||
          e.winner === selected.value ||
          e.loser === selected.value,
      )
      .map((e) => {
        const from = rank.value[e.winner]!,
          to = rank.value[e.loser]!;
        const a = layout.value.nodes[from]!,
          b = layout.value.nodes[to]!;
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len,
          uy = dy / len;
        const strength = e.margin / maxMargin.value;
        let kind: 'win' | 'loss' | 'plain' | 'upset' =
          from > to ? 'upset' : 'plain';
        if (selected.value !== null)
          kind = e.winner === selected.value ? 'win' : 'loss';
        return {
          ...e,
          key: `${e.winner}-${e.loser}`,
          x1: a.x + ux * r,
          y1: a.y + uy * r,
          x2: b.x - ux * r,
          y2: b.y - uy * r,
          // Arrowhead in the middle of the edge, so heads don't pile up on nodes.
          mx: (a.x + b.x) / 2 + ux * 6,
          my: (a.y + b.y) / 2 + uy * 6,
          width: 1 + (r / 3) * strength,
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

function toggle(i: number) {
  selected.value = selected.value === i ? null : i;
}
</script>

<template>
  <div ref="container" class="graph">
    <div class="controls">
      <label>
        Hide margins under {{ minMarginPct }}% of voters
        <input
          v-model.number="minMarginPct"
          type="range"
          min="0"
          max="100"
          step="1"
        />
      </label>
      <span v-if="selected !== null" class="focus">
        Showing {{ matrix.candidates[selected] }}:
        <span class="win">wins</span> and <span class="loss">losses</span>
        <button type="button" @click="selected = null">Show all</button>
      </span>
      <span v-else class="hint">
        <template v-if="cycleArrows.total > 0">
          <span class="upset"
            >{{ cycleArrows.total }} orange arrow{{
              cycleArrows.total === 1 ? '' : 's'
            }}</span
          >
          run{{ cycleArrows.total === 1 ? 's' : '' }} against the order (part of
          a cycle<template v-if="cycleArrows.hidden > 0"
            >, {{ cycleArrows.hidden }} hidden</template
          >).
        </template>
        <template v-else-if="edges.length === 0"
          >No arrows: every pair is tied.</template
        >
        <template v-else
          >No cycles: clockwise from the top, candidates only beat those after
          them.</template
        >
        Tap a candidate to see only their contests.
      </span>
    </div>

    <svg
      :width="layout.width"
      :height="layout.height"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      :font-size="layout.fontSize"
      role="group"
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
          :markerWidth="layout.arrowSize"
          :markerHeight="layout.arrowSize"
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
        role="button"
        tabindex="0"
        :aria-pressed="selected === node.index"
        :aria-label="node.title"
        @click="toggle(node.index)"
        @keydown.enter.space.prevent="toggle(node.index)"
      >
        <title>{{ node.title }}</title>
        <circle class="hit" :cx="node.x" :cy="node.y" :r="layout.hitRadius" />
        <circle class="dot" :cx="node.x" :cy="node.y" :r="layout.nodeRadius" />
        <text
          :x="node.labelX"
          :y="node.labelY"
          :text-anchor="node.anchor"
          :dominant-baseline="node.baseline"
        >
          {{ node.label }}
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
  display: block;
  /* Label widths are estimates: let one that is wider spill into the margin. */
  overflow: visible;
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
.node:focus {
  outline: none;
}
.node:focus-visible .dot {
  stroke: #ea580c;
  stroke-width: 4;
}
.node .hit {
  fill: transparent;
}
.node .dot {
  fill: #fff;
  stroke: #1e3a8a;
  stroke-width: 2;
}
.node.selected .dot {
  fill: #1e3a8a;
}
.node.dimmed text {
  fill: #888;
}
.node text {
  fill: #111;
  user-select: none;
}
</style>
