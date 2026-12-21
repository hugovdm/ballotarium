import { describe, expect, it } from 'vitest'
import { parseBallots } from '../app/utils/ballots'
import { condorcetWinner, pairwiseEdges, pairwiseMatrix } from '../app/utils/pairwise'
import { sampleBallots } from '../app/utils/sampleBallots'

describe('parseBallots', () => {
  it('reads rankings, ties, counts and comments', () => {
    const p = parseBallots('# comment\nA,B,C\n\nB=C,A\n3: C,A\n0: A\n')
    expect(p.candidates).toEqual(['A', 'B', 'C'])
    expect(p.ballots).toEqual([
      { ranking: [[0], [1], [2]], count: 1 },
      { ranking: [[1, 2], [0]], count: 1 },
      { ranking: [[2], [0]], count: 3 },
    ])
    expect(p.voterCount).toBe(5)
    expect(p.issues).toEqual([])
  })

  it('reports duplicates and empty lines', () => {
    const p = parseBallots('A,B,A\n , ,\n')
    expect(p.ballots[0]!.ranking).toEqual([[0], [1]])
    expect(p.issues.map(i => i.line)).toEqual([1, 2])
  })
})

describe('pairwiseMatrix', () => {
  it('counts unranked candidates as below ranked ones', () => {
    const m = pairwiseMatrix(parseBallots('A,B,C\nB=C,A\n3: C,A'))
    // A,B,C: A>B A>C B>C. B=C,A: B>A C>A. C,A x3: C>A, C>B, A>B.
    expect(m.d).toEqual([
      [0, 4, 1],
      [1, 0, 1],
      [4, 3, 0],
    ])
    expect(condorcetWinner(m)).toBe(2)
  })

  it('finds no winner in a cycle', () => {
    const m = pairwiseMatrix(parseBallots('A,B,C\nB,C,A\nC,A,B'))
    expect(condorcetWinner(m)).toBeNull()
    expect(pairwiseEdges(m).map(e => [e.winner, e.loser, e.margin])).toEqual(
      expect.arrayContaining([[0, 1, 1], [1, 2, 1], [2, 0, 1]]))
  })

  it('handles 2000 ballots of 20 candidates', () => {
    const p = parseBallots(sampleBallots(2000, 20))
    expect(p.voterCount).toBe(2000)
    expect(p.candidates).toHaveLength(20)
    const m = pairwiseMatrix(p)
    for (let i = 0; i < 20; i++)
      for (let j = 0; j < 20; j++)
        if (i !== j) expect(m.d[i]![j]! + m.d[j]![i]!).toBeLessThanOrEqual(2000)
  })
})
