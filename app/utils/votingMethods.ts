import type { ParsedBallots } from './ballots';
import type { PairwiseMatrix } from './pairwise';

/**
 * Voting methods that turn ranked ballots into a final result.
 *
 * Every method returns a `ranking`: groups of tied candidates (by index),
 * winners first. A group with more than one candidate is a tie the method
 * could not break. Each method also returns the working behind its result,
 * for display.
 *
 * Ballot conventions (see ballots.ts): candidates left off a ballot are tied
 * below every candidate it names, and `A=B` ties are allowed anywhere.
 */

export type MethodId = 'schulze' | 'rankedPairs' | 'irv' | 'borda';

/**
 * How strong a pairwise win is, for the Condorcet methods.
 * - `winning`: the number of voters on the winning side (winning votes).
 *   This is the usual choice for Schulze and Maximum Majority Voting.
 * - `margin`: winning votes minus losing votes.
 */
export type StrengthMeasure = 'winning' | 'margin';

export const METHODS: { id: MethodId; name: string; summary: string }[] = [
  {
    id: 'schulze',
    name: 'Schulze',
    summary:
      'Condorcet method. A beats B if the strongest chain of pairwise wins from A to B is stronger than the strongest chain from B to A.',
  },
  {
    id: 'rankedPairs',
    name: 'Maximum Majority Voting (Ranked Pairs)',
    summary:
      'Condorcet method. Pairwise wins are locked in from strongest to weakest, skipping any that would contradict wins already locked in.',
  },
  {
    id: 'irv',
    name: 'Instant Runoff Voting',
    summary:
      'Each ballot counts for its highest remaining choice. The candidate with the fewest votes is eliminated, round by round, until one is left.',
  },
  {
    id: 'borda',
    name: 'Borda count',
    summary:
      'A candidate scores one point for each candidate a ballot ranks below them, and half a point for each candidate tied with them.',
  },
];

const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Helpers

/** Groups candidates into tied groups, best first, by a numeric score. */
function groupByScore(scores: number[], higherIsBetter = true): number[][] {
  const order = scores
    .map((_, i) => i)
    .sort((a, b) =>
      higherIsBetter ? scores[b]! - scores[a]! : scores[a]! - scores[b]!,
    );
  const groups: number[][] = [];
  let last = NaN;
  for (const c of order) {
    const s = scores[c]!;
    if (groups.length && Math.abs(s - last) < EPS)
      groups[groups.length - 1]!.push(c);
    else groups.push([c]);
    last = s;
  }
  return groups;
}

/**
 * Turns a "beats" relation into tied groups, best first: each group is the
 * remaining candidates that no remaining candidate beats. For an acyclic
 * relation this is a complete ranking.
 */
function layers(
  n: number,
  beats: (i: number, j: number) => boolean,
): number[][] {
  const remaining = new Set(Array.from({ length: n }, (_, i) => i));
  const groups: number[][] = [];
  while (remaining.size) {
    const top = [...remaining].filter(
      (i) => ![...remaining].some((j) => j !== i && beats(j, i)),
    );
    // A cycle would leave nobody unbeaten; keep the rest tied rather than loop.
    const group = top.length ? top : [...remaining];
    groups.push(group);
    for (const c of group) remaining.delete(c);
  }
  return groups;
}

function strength(
  d: number[][],
  i: number,
  j: number,
  measure: StrengthMeasure,
): number {
  const a = d[i]![j]!,
    b = d[j]![i]!;
  if (a <= b) return 0;
  return measure === 'winning' ? a : a - b;
}

// ---------------------------------------------------------------------------
// Schulze

export interface SchulzeResult {
  method: 'schulze';
  ranking: number[][];
  /** p[i][j]: strength of the strongest path from i to j. */
  paths: number[][];
}

export function schulze(
  m: PairwiseMatrix,
  measure: StrengthMeasure = 'winning',
): SchulzeResult {
  const n = m.candidates.length;
  const p = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) =>
      i === j ? 0 : strength(m.d, i, j, measure),
    ),
  );
  // Widest-path variant of Floyd–Warshall.
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const pik = p[i]![k]!;
      if (pik === 0) continue;
      for (let j = 0; j < n; j++) {
        if (j === i || j === k) continue;
        const via = Math.min(pik, p[k]![j]!);
        if (via > p[i]![j]!) p[i]![j] = via;
      }
    }
  }
  const ranking = layers(n, (i, j) => p[i]![j]! > p[j]![i]!);
  return { method: 'schulze', ranking, paths: p };
}

// ---------------------------------------------------------------------------
// Ranked Pairs / Maximum Majority Voting

export interface LockedPair {
  winner: number;
  loser: number;
  votesFor: number;
  votesAgainst: number;
  locked: boolean;
  /** True when another pair had exactly the same strength. */
  tiedStrength: boolean;
}

export interface RankedPairsResult {
  method: 'rankedPairs';
  ranking: number[][];
  /** Every pairwise win, in the order it was considered. */
  pairs: LockedPair[];
  /**
   * True when a skipped pair had the same strength as another pair, so the
   * order chosen between them (by the tie-break ranking) may matter.
   */
  tieBreakMattered: boolean;
}

/**
 * Ranked Pairs as Maximum Majority Voting does it: pairs are ordered by
 * winning votes (or margin), then by fewer opposing votes. Pairs that are
 * still equal are ordered with a tie-break ranking of the candidates: the
 * pair whose loser is ranked lower comes first, then the pair whose winner is
 * ranked higher. MMV draws that tie-break ranking from random ballots; here
 * it is the Borda ranking, then ballot order, so results are reproducible.
 */
export function rankedPairs(
  m: PairwiseMatrix,
  measure: StrengthMeasure = 'winning',
  tieBreak: number[] = m.candidates.map((_, i) => i),
): RankedPairsResult {
  const n = m.candidates.length;
  const tbPos = new Array<number>(n);
  tieBreak.forEach((c, r) => {
    tbPos[c] = r;
  });

  const pairs: LockedPair[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = m.d[i]![j]!,
        b = m.d[j]![i]!;
      if (i !== j && a > b)
        pairs.push({
          winner: i,
          loser: j,
          votesFor: a,
          votesAgainst: b,
          locked: false,
          tiedStrength: false,
        });
    }
  }
  const primary = (p: LockedPair) =>
    measure === 'winning' ? p.votesFor : p.votesFor - p.votesAgainst;
  const secondary = (p: LockedPair) =>
    measure === 'winning' ? -p.votesAgainst : p.votesFor;
  pairs.sort(
    (x, y) =>
      primary(y) - primary(x) ||
      secondary(y) - secondary(x) ||
      tbPos[y.loser]! - tbPos[x.loser]! ||
      tbPos[x.winner]! - tbPos[y.winner]!,
  );
  for (let k = 0; k < pairs.length; k++) {
    const p = pairs[k]!;
    const same = (q?: LockedPair) =>
      q !== undefined &&
      primary(q) === primary(p) &&
      secondary(q) === secondary(p);
    p.tiedStrength = same(pairs[k - 1]) || same(pairs[k + 1]);
  }

  // reach[i][j]: j is reachable from i through locked pairs.
  const reach = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => i === j),
  );
  let tieBreakMattered = false;
  for (const p of pairs) {
    if (reach[p.loser]![p.winner]) {
      if (p.tiedStrength) tieBreakMattered = true;
      continue;
    }
    p.locked = true;
    for (let i = 0; i < n; i++) {
      if (!reach[i]![p.winner]) continue;
      for (let j = 0; j < n; j++) {
        if (reach[p.loser]![j]) reach[i]![j] = true;
      }
    }
  }
  const ranking = layers(n, (i, j) => i !== j && reach[i]![j]!);
  return { method: 'rankedPairs', ranking, pairs, tieBreakMattered };
}

// ---------------------------------------------------------------------------
// Instant Runoff Voting

export interface IrvRound {
  /** Votes per candidate this round; null for candidates already out. */
  votes: (number | null)[];
  /** Ballots with no remaining candidate ranked. */
  exhausted: number;
  /** Candidates eliminated at the end of this round. */
  eliminated: number[];
  /** How a tie for last place was settled, if there was one. */
  tieNote?: string;
}

export interface IrvResult {
  method: 'irv';
  ranking: number[][];
  rounds: IrvRound[];
  /** First round in which a candidate had a majority of active votes, if any. */
  majorityRound: number | null;
}

/**
 * Instant Runoff Voting. A ballot whose top remaining choice is a tie of k
 * candidates gives each of them 1/k of its vote. Ballots that rank no
 * remaining candidate are exhausted. Rounds continue until one candidate is
 * left, so the result is a full ranking (winner, then the others in reverse
 * order of elimination).
 *
 * A tie for last place is broken by the earlier round with the fewest votes
 * among the tied candidates, going back one round at a time. If they are tied
 * in every round, they are all eliminated together; if that would eliminate
 * everyone left, they share the win.
 */
export function instantRunoff(parsed: ParsedBallots): IrvResult {
  const n = parsed.candidates.length;
  const active = new Set(Array.from({ length: n }, (_, i) => i));
  const rounds: IrvRound[] = [];
  const eliminatedOrder: number[][] = [];
  let majorityRound: number | null = null;

  while (active.size > 1) {
    const votes: (number | null)[] = Array.from({ length: n }, (_, i) =>
      active.has(i) ? 0 : null,
    );
    let exhausted = 0;
    for (const { ranking, count } of parsed.ballots) {
      const top = ranking
        .map((g) => g.filter((c) => active.has(c)))
        .find((g) => g.length > 0);
      if (!top) {
        // Unranked candidates are tied last on every ballot, so a ballot that
        // names none of the remaining candidates is exhausted.
        exhausted += count;
        continue;
      }
      for (const c of top) votes[c]! += count / top.length;
    }
    const live = [...active];
    const total = live.reduce((s, c) => s + votes[c]!, 0);
    if (majorityRound === null && live.some((c) => votes[c]! > total / 2 + EPS))
      majorityRound = rounds.length;

    const min = Math.min(...live.map((c) => votes[c]!));
    let tied = live.filter((c) => votes[c]! < min + EPS);
    let tieNote: string | undefined;
    if (tied.length > 1) {
      for (let r = rounds.length - 1; r >= 0 && tied.length > 1; r--) {
        const prev = rounds[r]!.votes;
        const lo = Math.min(...tied.map((c) => prev[c]!));
        tied = tied.filter((c) => prev[c]! < lo + EPS);
        if (tied.length === 1)
          tieNote = `Tie for last place broken by round ${r + 1} votes`;
      }
      if (tied.length > 1)
        tieNote = 'Tied for last place in every round; eliminated together';
    }
    if (tied.length === active.size) {
      // Everyone left is tied: they share the win.
      rounds.push({
        votes,
        exhausted,
        eliminated: [],
        tieNote: 'All remaining candidates are tied',
      });
      break;
    }
    rounds.push({ votes, exhausted, eliminated: tied, tieNote });
    eliminatedOrder.push(tied);
    for (const c of tied) active.delete(c);
  }

  if (active.size === 1 && rounds.length > 0 && majorityRound === null)
    majorityRound = rounds.length - 1;
  const ranking = [[...active], ...eliminatedOrder.reverse()].filter(
    (g) => g.length > 0,
  );
  return { method: 'irv', ranking, rounds, majorityRound };
}

// ---------------------------------------------------------------------------
// Borda count

export interface BordaResult {
  method: 'borda';
  ranking: number[][];
  scores: number[];
  /** Highest possible score: (candidates − 1) × voters. */
  maxScore: number;
}

/**
 * Borda count with tied candidates sharing the points of the places they
 * occupy: on each ballot a candidate gets 1 point per candidate ranked below
 * them and ½ point per candidate tied with them. Candidates left off a ballot
 * are tied last, so they split the bottom places. Computed from the pairwise
 * matrix, which gives the same totals.
 */
export function borda(m: PairwiseMatrix, voterCount: number): BordaResult {
  const n = m.candidates.length;
  const scores = Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const a = m.d[i]![j]!,
        b = m.d[j]![i]!;
      s += a + (voterCount - a - b) / 2;
    }
    return s;
  });
  return {
    method: 'borda',
    ranking: groupByScore(scores),
    scores,
    maxScore: (n - 1) * voterCount,
  };
}

// ---------------------------------------------------------------------------

export type MethodResult =
  SchulzeResult | RankedPairsResult | IrvResult | BordaResult;

export function runMethod(
  id: MethodId,
  parsed: ParsedBallots,
  m: PairwiseMatrix,
  measure: StrengthMeasure = 'winning',
): MethodResult {
  switch (id) {
    case 'schulze':
      return schulze(m, measure);
    case 'rankedPairs':
      return rankedPairs(
        m,
        measure,
        borda(m, parsed.voterCount).ranking.flat(),
      );
    case 'irv':
      return instantRunoff(parsed);
    case 'borda':
      return borda(m, parsed.voterCount);
  }
}
