import { describe, expect, it } from 'vitest';
import { parseBallots } from '../app/utils/ballots';
import { pairwiseMatrix } from '../app/utils/pairwise';
import { sampleBallots } from '../app/utils/sampleBallots';
import {
  borda,
  instantRunoff,
  rankedPairs,
  runMethod,
  schulze,
  METHODS,
} from '../app/utils/votingMethods';

function setup(text: string) {
  const parsed = parseBallots(text);
  const m = pairwiseMatrix(parsed);
  const names = (ranking: number[][]) =>
    ranking.map((g) =>
      g
        .map((c) => parsed.candidates[c])
        .sort()
        .join('='),
    );
  return { parsed, m, names };
}

// The Tennessee capital example from Wikipedia.
const TENNESSEE = `
42: Memphis,Nashville,Chattanooga,Knoxville
26: Nashville,Chattanooga,Knoxville,Memphis
15: Chattanooga,Knoxville,Nashville,Memphis
17: Knoxville,Chattanooga,Nashville,Memphis
`;

// The 45-voter example from Wikipedia's Schulze method article.
const SCHULZE_WIKI = `
5: A,C,B,E,D
5: A,D,E,C,B
8: B,E,D,A,C
3: C,A,B,E,D
7: C,A,E,B,D
2: C,B,A,D,E
7: D,C,E,B,A
8: E,B,A,D,C
`;

describe('Tennessee example', () => {
  const { parsed, m, names } = setup(TENNESSEE);

  it('Schulze and Ranked Pairs pick the Condorcet winner, Nashville', () => {
    expect(names(schulze(m).ranking)).toEqual([
      'Nashville',
      'Chattanooga',
      'Knoxville',
      'Memphis',
    ]);
    expect(names(rankedPairs(m).ranking)).toEqual([
      'Nashville',
      'Chattanooga',
      'Knoxville',
      'Memphis',
    ]);
  });

  it('IRV picks Knoxville', () => {
    const r = instantRunoff(parsed);
    expect(names(r.ranking)).toEqual([
      'Knoxville',
      'Memphis',
      'Nashville',
      'Chattanooga',
    ]);
    expect(
      r.rounds.map((x) => x.eliminated.map((c) => parsed.candidates[c])),
    ).toEqual([['Chattanooga'], ['Nashville'], ['Memphis']]);
    expect(r.rounds[1]!.votes).toEqual([42, 26, null, 32]);
    expect(r.majorityRound).toBe(2);
  });

  it('Borda scores', () => {
    const r = borda(m, parsed.voterCount);
    expect(r.scores).toEqual([126, 194, 173, 107]);
    expect(names(r.ranking)).toEqual([
      'Nashville',
      'Chattanooga',
      'Memphis',
      'Knoxville',
    ]);
  });
});

describe('Schulze', () => {
  it('matches the Wikipedia example', () => {
    const { parsed, m, names } = setup(SCHULZE_WIKI);
    const r = schulze(m);
    const at = (a: string, b: string) =>
      r.paths[parsed.candidates.indexOf(a)]![parsed.candidates.indexOf(b)];
    expect(names(r.ranking)).toEqual(['E', 'A', 'C', 'B', 'D']);
    // Strongest paths from the article: A→B 28, B→A 25, E→D 31.
    expect(at('A', 'B')).toBe(28);
    expect(at('B', 'A')).toBe(25);
    expect(at('E', 'D')).toBe(31);
    expect(at('D', 'E')).toBe(24);
  });

  it('leaves a perfect cycle tied', () => {
    const { m, names } = setup('A,B,C\nB,C,A\nC,A,B');
    expect(names(schulze(m).ranking)).toEqual(['A=B=C']);
  });
});

describe('Ranked Pairs', () => {
  it('skips the weakest pair of a cycle', () => {
    // A>B 7-2, B>C 6-3, C>A 5-4: C>A is skipped.
    const { m, names } = setup('4: A,B,C\n2: B,C,A\n3: C,A,B');
    const r = rankedPairs(m);
    expect(names(r.ranking)).toEqual(['A', 'B', 'C']);
    expect(
      r.pairs.filter((p) => !p.locked).map((p) => [p.winner, p.loser]),
    ).toEqual([[2, 0]]);
    expect(r.tieBreakMattered).toBe(false);
  });

  it('uses the tie-break ranking for equal pairs and says so', () => {
    const { m, names } = setup('A,B,C\nB,C,A\nC,A,B');
    const r = rankedPairs(m, 'winning', [1, 0, 2]);
    expect(r.tieBreakMattered).toBe(true);
    expect(r.ranking.flat()).toHaveLength(3);
    expect(names(r.ranking)[0]).not.toContain('=');
  });
});

describe('IRV with ties and truncated ballots', () => {
  it('splits a tied first choice', () => {
    const { parsed } = setup('A=B\n2: C\nB,A');
    const r = instantRunoff(parsed);
    expect(r.rounds[0]!.votes).toEqual([0.5, 1.5, 2]);
    expect(r.rounds[0]!.eliminated).toEqual([0]);
  });

  it('counts exhausted ballots', () => {
    const { parsed } = setup('3: A\n2: B\n2: C,B');
    const r = instantRunoff(parsed);
    // Round 1: A 3, B 2, C 2; tie for last with no history: both out together.
    expect(r.rounds[0]!.eliminated.sort()).toEqual([1, 2]);
    expect(r.ranking).toEqual([[0], [1, 2]]);
  });

  it('breaks a last-place tie using earlier rounds', () => {
    // Round 1: A 4, B 3, C 2, D 1 → D out, its vote goes to C. Round 2: A 4, B 3, C 3.
    // B and C tie; in round 1 C had fewer, so C goes.
    const { parsed } = setup('4: A\n3: B\n2: C\nD,C');
    const r = instantRunoff(parsed);
    expect(r.rounds[1]!.eliminated).toEqual([2]);
    expect(r.rounds[1]!.tieNote).toMatch(/round 1/);
  });

  it('shares the win when everyone left is tied', () => {
    const { parsed } = setup('A\nB');
    expect(instantRunoff(parsed).ranking).toEqual([[0, 1]]);
  });
});

describe('Borda with ties', () => {
  it('gives tied candidates half points each', () => {
    // A=B,C: A and B get 1.5 each, C 0. C,A: C 2, A 1, B 0 (unranked last).
    const { parsed, m } = setup('A=B,C\nC,A');
    expect(borda(m, parsed.voterCount).scores).toEqual([2.5, 1.5, 2]);
  });
});

describe('runMethod', () => {
  it('runs every method on 2000 ballots of 20 candidates', () => {
    const { parsed, m } = setup(sampleBallots(2000, 20));
    for (const { id } of METHODS) {
      for (const measure of ['winning', 'margin'] as const) {
        const r = runMethod(id, parsed, m, measure);
        expect(r.ranking.flat().sort((a, b) => a - b)).toEqual([
          ...Array(20).keys(),
        ]);
      }
    }
  });
});
