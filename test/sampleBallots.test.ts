import { describe, expect, it } from 'vitest';
import { parseBallots } from '../app/utils/ballots';
import { sampleBallots } from '../app/utils/sampleBallots';

function lines(text: string) {
  return text
    .trimEnd()
    .split('\n')
    .map((l) => l.split(','));
}

describe('sampleBallots', () => {
  it('gives the same text for the same seed, and different text for another', () => {
    expect(sampleBallots(200, 10, 7)).toBe(sampleBallots(200, 10, 7));
    expect(sampleBallots(200, 10, 7)).not.toBe(sampleBallots(200, 10, 8));
  });

  it('writes one line per voter, ending with a newline', () => {
    const text = sampleBallots(123, 8);
    expect(text.endsWith('\n')).toBe(true);
    expect(lines(text)).toHaveLength(123);
  });

  it('ranks at least 3 candidates per ballot, each at most once', () => {
    for (const ballot of lines(sampleBallots(2000, 20))) {
      expect(ballot.length).toBeGreaterThanOrEqual(3);
      expect(ballot.length).toBeLessThanOrEqual(20);
      expect(new Set(ballot).size).toBe(ballot.length);
    }
  });

  it('has both full and truncated ballots', () => {
    const lengths = lines(sampleBallots(2000, 20)).map((b) => b.length);
    const full = lengths.filter((n) => n === 20).length;
    // About half the voters rank everyone.
    expect(full).toBeGreaterThan(800);
    expect(full).toBeLessThan(1200);
    expect(lengths.some((n) => n === 3)).toBe(true);
  });

  it('names candidates past the 26th by number', () => {
    const p = parseBallots(sampleBallots(500, 30));
    expect(p.candidates).toHaveLength(30);
    expect(p.candidates).toContain('Zoe');
    expect(p.candidates).toEqual(
      expect.arrayContaining(['Candidate 27', 'Candidate 30']),
    );
    expect(p.issues).toEqual([]);
  });

  it('makes valid ballots with fewer than 3 candidates', () => {
    for (const n of [1, 2, 3]) {
      for (const ballot of lines(sampleBallots(50, n))) {
        expect(ballot.length).toBe(n);
        expect(new Set(ballot).size).toBe(n);
      }
    }
  });
});
