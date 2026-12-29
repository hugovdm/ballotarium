import { describe, expect, it } from 'vitest';
import { CASE_STUDIES, findCaseStudy } from '../app/data/caseStudies';
import { parseBallots } from '../app/utils/ballots';
import { condorcetWinner, pairwiseMatrix } from '../app/utils/pairwise';
import type { MethodId, StrengthMeasure } from '../app/utils/votingMethods';
import { runMethod } from '../app/utils/votingMethods';

function analyse(slug: string) {
  const parsed = parseBallots(findCaseStudy(slug)!.ballotsText);
  const matrix = pairwiseMatrix(parsed);
  const index = (name: string) => {
    const i = parsed.candidates.indexOf(name);
    if (i < 0) throw new Error(`No candidate ${name}`);
    return i;
  };
  const winner = condorcetWinner(matrix);
  return {
    voters: parsed.voterCount,
    condorcet: winner === null ? null : parsed.candidates[winner],
    /** Votes for and against a in its contest with b. */
    contest: (a: string, b: string) => [
      matrix.d[index(a)]![index(b)],
      matrix.d[index(b)]![index(a)],
    ],
    winners: (method: MethodId, measure: StrengthMeasure = 'winning') =>
      runMethod(method, parsed, matrix, measure).ranking[0]!.map(
        (c) => parsed.candidates[c],
      ),
  };
}

describe('case studies', () => {
  it('have unique addresses, sources and clean ballots', () => {
    expect(new Set(CASE_STUDIES.map((c) => c.slug)).size).toBe(
      CASE_STUDIES.length,
    );
    for (const c of CASE_STUDIES) {
      expect(c.slug).toMatch(/^[a-z0-9-]+$/);
      expect(c.sources.length).toBeGreaterThan(0);
      expect(parseBallots(c.ballotsText).issues).toEqual([]);
    }
  });

  // The expected totals below are the ones the sources state.
  it('Burlington: Montroll beats everyone, instant runoff picks Kiss', () => {
    const e = analyse('burlington-2009');
    expect(e.contest('Montroll', 'Kiss')).toEqual([4067, 3477]);
    expect(e.contest('Montroll', 'Wright')).toEqual([4597, 3668]);
    expect(e.condorcet).toBe('Montroll');
    expect(e.winners('irv')).toEqual(['Kiss']);
  });

  it('Alaska: Begich beats everyone, instant runoff picks Peltola', () => {
    const e = analyse('alaska-2022');
    expect(e.voters).toBe(188_582);
    expect(e.contest('Begich', 'Peltola')).toEqual([87_859, 79_451]);
    expect(e.contest('Begich', 'Palin')).toEqual([101_217, 63_618]);
    expect(e.condorcet).toBe('Begich');
    expect(e.winners('irv')).toEqual(['Peltola']);
  });

  it('Minneapolis: a cycle whose Schulze winner depends on the measure', () => {
    const e = analyse('minneapolis-2021-ward-2');
    expect(e.contest('Arab', 'Gordon')).toEqual([4324, 4098]);
    expect(e.contest('Gordon', 'Worlobah')).toEqual([3708, 3635]);
    expect(e.contest('Worlobah', 'Arab')).toEqual([4056, 4037]);
    expect(e.condorcet).toBeNull();
    expect(e.winners('irv')).toEqual(['Worlobah']);
    expect(e.winners('schulze', 'winning')).toEqual(['Worlobah']);
    expect(e.winners('schulze', 'margin')).toEqual(['Arab']);
  });

  it('Condorcet 1785: A is the Condorcet winner, Borda picks B', () => {
    const e = analyse('condorcet-1785');
    expect(e.voters).toBe(81);
    expect(e.condorcet).toBe('A');
    expect(e.winners('borda')).toEqual(['B']);
  });

  it('the paradox is a three-way tie', () => {
    const e = analyse('condorcet-paradox');
    expect(e.condorcet).toBeNull();
    expect(e.winners('schulze')).toHaveLength(3);
  });

  it('Tennessee: Nashville beats everyone, instant runoff picks Knoxville', () => {
    const e = analyse('tennessee');
    expect(e.condorcet).toBe('Nashville');
    expect(e.winners('irv')).toEqual(['Knoxville']);
  });

  it('Schulze example: Schulze picks E, Ranked Pairs picks A', () => {
    const e = analyse('schulze-example');
    expect(e.voters).toBe(45);
    expect(e.condorcet).toBeNull();
    expect(e.winners('schulze')).toEqual(['E']);
    expect(e.winners('rankedPairs')).toEqual(['A']);
  });
});
