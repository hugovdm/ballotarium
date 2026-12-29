import type { ParsedBallots } from './ballots';

/**
 * Pairwise preference counts: `d[i][j]` is the number of voters who rank
 * candidate i strictly above candidate j. This matrix is the input to every
 * Condorcet method (Schulze, Ranked Pairs, Copeland, Minimax, ...).
 */
export interface PairwiseMatrix {
  candidates: string[];
  /** Everyone who voted, including those who tie or leave out a pair. */
  voters: number;
  d: number[][];
}

/**
 * The most candidates to compare and draw. The work grows with the square of
 * the number of candidates, so a file with, say, a voter ID on every line
 * (each read as a candidate) would otherwise freeze the page.
 */
export const MAX_CANDIDATES = 100;

export function pairwiseMatrix(parsed: ParsedBallots): PairwiseMatrix {
  const { candidates, ballots } = parsed;
  const n = candidates.length;
  const d = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  // Position of each candidate on the current ballot; unranked share the
  // lowest position.
  const pos = new Array<number>(n);

  for (const { ranking, count } of ballots) {
    pos.fill(ranking.length);
    ranking.forEach((group, r) => {
      for (const c of group) pos[c] = r;
    });
    for (let i = 0; i < n; i++) {
      const row = d[i]!;
      const pi = pos[i]!;
      for (let j = 0; j < n; j++) {
        if (pi < pos[j]!) row[j]! += count;
      }
    }
  }
  return { candidates, voters: parsed.voterCount, d };
}

/** A directed edge from the pairwise winner to the loser. */
export interface PairwiseEdge {
  winner: number;
  loser: number;
  /** Voters preferring winner over loser. */
  votesFor: number;
  /** Voters preferring loser over winner. */
  votesAgainst: number;
  margin: number;
}

/**
 * One edge per pair of candidates that is not exactly tied, pointing from
 * winner to loser. Sorted by margin, largest first.
 */
export function pairwiseEdges({ d }: PairwiseMatrix): PairwiseEdge[] {
  const edges: PairwiseEdge[] = [];
  const n = d.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = d[i]![j]!;
      const b = d[j]![i]!;
      if (a === b) continue;
      const [winner, loser, votesFor, votesAgainst] =
        a > b ? [i, j, a, b] : [j, i, b, a];
      edges.push({
        winner,
        loser,
        votesFor,
        votesAgainst,
        margin: votesFor - votesAgainst,
      });
    }
  }
  return edges.sort((x, y) => y.margin - x.margin);
}

/** Pairwise wins, losses and ties per candidate (the Copeland tally). */
export function pairwiseRecord({ d }: PairwiseMatrix) {
  const n = d.length;
  return Array.from({ length: n }, (_, i) => {
    let wins = 0,
      losses = 0,
      ties = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const a = d[i]![j]!,
        b = d[j]![i]!;
      if (a > b) wins++;
      else if (a < b) losses++;
      else ties++;
    }
    return { wins, losses, ties };
  });
}

/** The candidate who beats every other one pairwise, or null if none does. */
export function condorcetWinner(m: PairwiseMatrix): number | null {
  const n = m.candidates.length;
  const rec = pairwiseRecord(m);
  const idx = rec.findIndex((r) => r.wins === n - 1);
  return idx === -1 ? null : idx;
}

/**
 * Candidates who lose to nobody. When there is no Condorcet winner, these are
 * tied with someone; if there are none either, the top is a cycle.
 */
export function unbeatenCandidates(m: PairwiseMatrix): number[] {
  return pairwiseRecord(m).flatMap((r, i) => (r.losses === 0 ? [i] : []));
}

/**
 * Candidate indices in display order: by pairwise wins minus losses, except
 * that a candidate always comes after anyone who beats them, directly or
 * through others, without being beaten back. So a candidate who beats someone
 * placed higher is always part of a cycle, also when there are ties.
 */
export function pairwiseOrder(m: PairwiseMatrix): number[] {
  const { d } = m;
  const n = d.length;
  // reach[i][j]: i beats j directly, or beats someone who does, and so on.
  const reach = d.map((row, i) => row.map((votes, j) => votes > d[j]![i]!));
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      if (reach[i]![k])
        for (let j = 0; j < n; j++) if (reach[k]![j]) reach[i]![j] = true;

  const net = pairwiseRecord(m).map((r) => r.wins - r.losses);
  const remaining = net.map((_, i) => i).sort((a, b) => net[b]! - net[a]!);
  const order: number[] = [];
  while (remaining.length > 0) {
    const next = remaining.findIndex((c) =>
      remaining.every((other) => !reach[other]![c] || reach[c]![other]),
    );
    order.push(...remaining.splice(next, 1));
  }
  return order;
}
