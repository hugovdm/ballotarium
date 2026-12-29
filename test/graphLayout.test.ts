import { describe, expect, it } from 'vitest';
import {
  fitText,
  graphLayout,
  shortenNames,
  textWidth,
} from '../app/utils/graphLayout';

const names = (n: number) => Array.from({ length: n }, (_, i) => `Name ${i}`);

const long = [
  'Alexandria Montgomery-Fitzgerald',
  'Bartholomew van der Westhuizen',
  'Christina Papadopoulos-Jones',
  'Dimitri Konstantinopoulos',
  'Evangeline Rutherford-Smith',
  'Fitzwilliam Darcy',
];

describe('fitText', () => {
  it('leaves a short name alone and shortens a long one', () => {
    expect(fitText('Ada', 10)).toBe('Ada');
    const short = fitText(long[0]!, 10);
    expect(short).toMatch(/^Alexand.*…$/);
    expect(textWidth(short)).toBeLessThanOrEqual(10);
  });

  it('does not cut a character in half', () => {
    expect(fitText('🗳️🗳️🗳️🗳️🗳️🗳️', 3)).not.toMatch(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/,
    );
  });
});

describe('shortenNames', () => {
  it('keeps names that fit, and cuts others at the end', () => {
    expect(shortenNames(['Ada', long[0]!], 6)).toEqual(['Ada', 'Alexandri…']);
  });

  it.each([
    [names(12).map((n) => n.replace('Name', 'Candidate'))],
    [['Proposal North', 'Proposal South', 'Proposal East', 'Proposal West']],
    [['Plan North one', 'Plan North two', 'Plan South']],
    [['Alexandrina', 'Alexandria', 'Alexandrine', 'Alexandra', 'Alexandr']],
    [['Maria Fernandez-Gonzalez', 'Maria Fernandez-Gonzaga', 'Maria Lopez']],
  ])('keeps similar names apart: %j', (list) => {
    const labels = shortenNames(list, 5);
    expect(new Set(labels).size).toBe(list.length);
    for (const label of labels) expect(textWidth(label)).toBeLessThanOrEqual(5);
  });

  it('shows the word that differs', () => {
    expect(shortenNames(['Candidate 1', 'Candidate 12'], 5.4)).toEqual([
      'Candid…1',
      'Candi…12',
    ]);
  });
});

describe('graphLayout', () => {
  it.each([
    ['a phone', 300, long],
    ['a phone, 20 names', 300, names(20)],
    ['a desktop', 900, long],
    ['a desktop, 100 names', 900, names(100)],
  ])('keeps every label inside the drawing on %s', (_, width, list) => {
    const g = graphLayout(list, width);
    for (const n of g.nodes) {
      const w = textWidth(n.label) * g.fontSize;
      const left =
        n.anchor === 'start'
          ? n.labelX
          : n.anchor === 'end'
            ? n.labelX - w
            : n.labelX - w / 2;
      expect(left).toBeGreaterThanOrEqual(-0.01);
      expect(left + w).toBeLessThanOrEqual(g.width + 0.01);
      expect(n.labelY).toBeGreaterThan(g.fontSize);
      expect(n.labelY).toBeLessThan(g.height - g.fontSize);
    }
  });

  it('keeps text readable and candidates tappable on a phone', () => {
    const g = graphLayout(names(20), 300);
    expect(g.fontSize).toBeGreaterThanOrEqual(12);
    expect(g.hitRadius * 2).toBeGreaterThanOrEqual(24);
    g.nodes.forEach((a, i) => {
      const b = g.nodes[(i + 1) % g.nodes.length]!;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20);
    });
  });

  it('starts at the top and goes clockwise', () => {
    const [top, right, bottom, left] = graphLayout(names(4), 900).nodes;
    expect(top!.y).toBeLessThan(right!.y);
    expect(right!.x).toBeGreaterThan(left!.x);
    expect(bottom!.y).toBeGreaterThan(right!.y);
  });
});
