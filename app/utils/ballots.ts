/**
 * Parsing of ranked ballots from plain text.
 *
 * Format, one ballot per line:
 *
 *   Alice,Bob,Carol        Alice first, then Bob, then Carol
 *   Bob=Carol,Alice        Bob and Carol tied for first, then Alice
 *   12: Carol,Alice        the same ballot cast 12 times
 *   # a comment            ignored, as are blank lines
 *
 * Candidates a ballot leaves out are ranked below every candidate it names,
 * tied with each other.
 *
 * Names can't contain ',' or '=', and a line that starts with digits and ':'
 * is always read as a count prefix. Any other ':' is part of the name.
 * A count prefix must be a whole number; a line with a negative, fractional
 * or huge count is reported and skipped rather than read as a name. The candidate list is every name that appears on any
 * ballot, in order of first appearance.
 */

/** One ballot: groups of tied candidates (by index), most preferred first. */
export interface Ballot {
  ranking: number[][];
  count: number;
}

export interface BallotIssue {
  line: number;
  message: string;
}

export interface ParsedBallots {
  candidates: string[];
  ballots: Ballot[];
  /** Total voters, the sum of every ballot's count. */
  voterCount: number;
  issues: BallotIssue[];
}

const COUNT_PREFIX = /^(\d+)\s*:\s*(.*)$/;
/** Something that was clearly meant as a count but isn't a whole number. */
const BAD_COUNT_PREFIX = /^[-+]?\d*[.,]?\d+\s*:/;

export function parseBallots(text: string): ParsedBallots {
  const candidates: string[] = [];
  const indexOf = new Map<string, number>();
  const ballots: Ballot[] = [];
  const issues: BallotIssue[] = [];
  let voterCount = 0;

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const lineNo = i + 1;
    let line = raw.trim();
    if (line === '' || line.startsWith('#')) return;

    let count = 1;
    const m = COUNT_PREFIX.exec(line);
    if (m) {
      count = Number(m[1]);
      line = m[2]!;
      if (!Number.isSafeInteger(count)) {
        issues.push({
          line: lineNo,
          message: `Count ${m[1]} is too large; line skipped`,
        });
        return;
      }
      if (count === 0) return;
    } else if (BAD_COUNT_PREFIX.test(line)) {
      issues.push({
        line: lineNo,
        message:
          'The count before ":" must be a whole number of 0 or more; line skipped',
      });
      return;
    }

    const seen = new Set<number>();
    const ranking: number[][] = [];
    for (const item of line.split(',')) {
      const group: number[] = [];
      for (const rawName of item.split('=')) {
        const name = rawName.trim();
        if (name === '') continue;
        let idx = indexOf.get(name);
        if (idx === undefined) {
          idx = candidates.length;
          candidates.push(name);
          indexOf.set(name, idx);
        }
        if (seen.has(idx)) {
          issues.push({
            line: lineNo,
            message: `"${name}" is ranked more than once; later mentions ignored`,
          });
          continue;
        }
        seen.add(idx);
        group.push(idx);
      }
      if (group.length > 0) ranking.push(group);
    }

    if (ranking.length === 0) {
      issues.push({ line: lineNo, message: 'No candidates on this line' });
      return;
    }
    ballots.push({ ranking, count });
    voterCount += count;
  });

  return { candidates, ballots, voterCount, issues };
}
