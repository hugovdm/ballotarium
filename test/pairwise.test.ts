import { describe, expect, it } from 'vitest';
import { parseBallots } from '../app/utils/ballots';
import {
  condorcetWinner,
  pairwiseEdges,
  pairwiseMatrix,
  pairwiseOrder,
  pairwiseRecord,
  unbeatenCandidates,
} from '../app/utils/pairwise';
import { sampleBallots } from '../app/utils/sampleBallots';

describe('parseBallots', () => {
  it('reads rankings, ties, counts and comments', () => {
    const p = parseBallots('# comment\nA,B,C\n\nB=C,A\n3: C,A\n0: A\n');
    expect(p.candidates).toEqual(['A', 'B', 'C']);
    expect(p.ballots).toEqual([
      { ranking: [[0], [1], [2]], count: 1 },
      { ranking: [[1, 2], [0]], count: 1 },
      { ranking: [[2], [0]], count: 3 },
    ]);
    expect(p.voterCount).toBe(5);
    expect(p.issues).toEqual([]);
  });

  it('reports duplicates and empty lines', () => {
    const p = parseBallots('A,B,A\n , ,\n');
    expect(p.ballots[0]!.ranking).toEqual([[0], [1]]);
    expect(p.issues.map((i) => i.line)).toEqual([1, 2]);
  });
});

describe('parseBallots edge cases', () => {
  it('reads Windows line endings', () => {
    const p = parseBallots('A,B\r\n2: B,A\r\n');
    expect(p.ballots).toEqual([
      { ranking: [[0], [1]], count: 1 },
      { ranking: [[1], [0]], count: 2 },
    ]);
    expect(p.issues).toEqual([]);
  });

  it('keeps a colon that is not a count prefix as part of the name', () => {
    const p = parseBallots('Team: Red,Blue\n3: Team: Red,Blue');
    expect(p.candidates).toEqual(['Team: Red', 'Blue']);
    expect(p.voterCount).toBe(4);
  });

  it('reads = as a tie, so names cannot contain it', () => {
    const p = parseBallots('A=B=C,D');
    expect(p.candidates).toEqual(['A', 'B', 'C', 'D']);
    expect(p.ballots[0]!.ranking).toEqual([[0, 1, 2], [3]]);
  });

  it('reports a count with nothing after it', () => {
    const p = parseBallots('12:\nA,B');
    expect(p.issues).toEqual([
      { line: 1, message: 'No candidates on this line' },
    ]);
    expect(p.voterCount).toBe(1);
  });

  it('reports negative, fractional and huge counts instead of reading them as names', () => {
    const p = parseBallots(
      '-3: A,B\n2.5: A,B\n+2: A\n99999999999999999999: A\nB,A',
    );
    expect(p.candidates).toEqual(['B', 'A']);
    expect(p.voterCount).toBe(1);
    expect(p.issues.map((i) => i.line)).toEqual([1, 2, 3, 4]);
  });

  it('ignores a leading byte order mark and surrounding spaces', () => {
    const p = parseBallots('\uFEFF A , B = C \n');
    expect(p.candidates).toEqual(['A', 'B', 'C']);
  });
});

describe('pairwiseMatrix', () => {
  it('counts unranked candidates as below ranked ones', () => {
    const m = pairwiseMatrix(parseBallots('A,B,C\nB=C,A\n3: C,A'));
    // A,B,C: A>B A>C B>C. B=C,A: B>A C>A. C,A x3: C>A, C>B, A>B.
    expect(m.d).toEqual([
      [0, 4, 1],
      [1, 0, 1],
      [4, 3, 0],
    ]);
    expect(condorcetWinner(m)).toBe(2);
  });

  it('finds no winner in a cycle', () => {
    const m = pairwiseMatrix(parseBallots('A,B,C\nB,C,A\nC,A,B'));
    expect(condorcetWinner(m)).toBeNull();
    expect(pairwiseEdges(m).map((e) => [e.winner, e.loser, e.margin])).toEqual(
      expect.arrayContaining([
        [0, 1, 1],
        [1, 2, 1],
        [2, 0, 1],
      ]),
    );
  });

  it('handles 2000 ballots of 20 candidates', () => {
    const p = parseBallots(sampleBallots(2000, 20));
    expect(p.voterCount).toBe(2000);
    expect(p.candidates).toHaveLength(20);
    const m = pairwiseMatrix(p);
    for (let i = 0; i < 20; i++)
      for (let j = 0; j < 20; j++)
        if (i !== j)
          expect(m.d[i]![j]! + m.d[j]![i]!).toBeLessThanOrEqual(2000);
  });
});

/**
 * Ballots where exactly the given pairs are decided ('AB': A beats B by 2)
 * and all others are tied.
 */
function contests(candidates: string, beats: string[]) {
  const text = beats.flatMap((pair) => {
    const [x, y] = [...pair];
    const rest = [...candidates].filter((c) => !pair.includes(c)).join('=');
    return [`${x},${y},${rest}`, `${rest},${x},${y}`];
  });
  return pairwiseMatrix(parseBallots(text.join('\n')));
}

function orderNames(m: ReturnType<typeof pairwiseMatrix>) {
  return pairwiseOrder(m)
    .map((i) => m.candidates[i])
    .join('');
}

/** Arrows from a lower-placed candidate to a higher one, as 'winner>loser'. */
function backwardArrows(m: ReturnType<typeof pairwiseMatrix>) {
  const order = pairwiseOrder(m);
  return pairwiseEdges(m)
    .filter((e) => order.indexOf(e.winner) > order.indexOf(e.loser))
    .map((e) => `${m.candidates[e.winner]}>${m.candidates[e.loser]}`);
}

describe('ties', () => {
  it('counts every voter, also those without a preference', () => {
    expect(pairwiseMatrix(parseBallots('9: A=B\n1: A,B')).voters).toBe(10);
  });

  it('tells a tie at the top from a cycle', () => {
    const tie = pairwiseMatrix(parseBallots('A,B\nB,A'));
    expect(condorcetWinner(tie)).toBeNull();
    expect(unbeatenCandidates(tie)).toEqual([0, 1]);

    const cycle = pairwiseMatrix(parseBallots('A,B,C\nB,C,A\nC,A,B'));
    expect(condorcetWinner(cycle)).toBeNull();
    expect(unbeatenCandidates(cycle)).toEqual([]);
  });
});

describe('pairwiseOrder', () => {
  it('puts the most wins first', () => {
    const m = pairwiseMatrix(parseBallots('C,A,B\nC,A,B\nA,C,B'));
    expect(orderNames(m)).toBe('CAB');
  });

  it('has no backward arrow without a cycle, even with ties', () => {
    // A beats B, but B has the better balance of wins and losses.
    const m = contests('ABCDEF', ['AB', 'BE', 'BF', 'CA', 'DA']);
    const net = pairwiseRecord(m).map((r) => r.wins - r.losses);
    expect(net[m.candidates.indexOf('A')]).toBeLessThan(
      net[m.candidates.indexOf('B')]!,
    );
    expect(backwardArrows(m)).toEqual([]);
  });

  it('has backward arrows only between candidates in the cycle', () => {
    // A, B and C beat each other in a circle; D loses to C only.
    const m = contests('ABCD', ['AB', 'BC', 'CA', 'CD']);
    const arrows = backwardArrows(m);
    expect(arrows).toHaveLength(1);
    expect(['A>B', 'B>C', 'C>A']).toContain(arrows[0]);
    expect(orderNames(m).at(-1)).toBe('D');
  });
});
