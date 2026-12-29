/**
 * Generates realistic-looking test ballots: candidates and voters get random
 * positions in a 2D opinion space, and each voter ranks candidates by
 * distance, with some noise. Some voters only rank their top few. Seeded, so
 * the same arguments always give the same text.
 */

const NAMES = [
  'Ada',
  'Bram',
  'Chloe',
  'Dmitri',
  'Elif',
  'Farid',
  'Greta',
  'Hiro',
  'Ines',
  'Jonas',
  'Kemi',
  'Lars',
  'Maya',
  'Nico',
  'Olga',
  'Pedro',
  'Quinn',
  'Rosa',
  'Sven',
  'Tara',
  'Umar',
  'Vera',
  'Wim',
  'Xena',
  'Yusuf',
  'Zoe',
];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleBallots(
  voters = 2000,
  candidateCount = 20,
  seed = 1,
): string {
  const rand = mulberry32(seed);
  const gauss = () =>
    Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const names = Array.from({ length: candidateCount }, (_, i) =>
    i < NAMES.length ? NAMES[i]! : `Candidate ${i + 1}`,
  );
  const pos = names.map(() => [gauss(), gauss()] as const);

  const lines: string[] = [];
  for (let v = 0; v < voters; v++) {
    const vx = gauss(),
      vy = gauss();
    const scored = names.map((name, i) => ({
      name,
      dist: Math.hypot(pos[i]![0] - vx, pos[i]![1] - vy) + 0.6 * gauss(),
    }));
    scored.sort((a, b) => a.dist - b.dist);
    // Half the voters rank everyone; the rest stop somewhere after 3.
    const depth =
      rand() < 0.5
        ? candidateCount
        : 3 + Math.floor(rand() * (candidateCount - 3));
    lines.push(
      scored
        .slice(0, depth)
        .map((s) => s.name)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}
