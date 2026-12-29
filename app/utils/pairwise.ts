import type { ParsedBallots } from './ballots';

/**
 * Pairwise preference counts: `d[i][j]` is the number of voters who rank
 * candidate i strictly above candidate j. This matrix is the input to every
 * Condorcet method (Schulze, Ranked Pairs, Copeland, Minimax, ...).
 */
export interface PairwiseMatrix {
  candidates: string[];
  d: number[][];
}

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
  return { candidates, d };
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
