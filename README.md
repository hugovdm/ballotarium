# Ballotarium

Save ranked-ballot elections in the browser and look at their pairwise
preferences, as groundwork for Condorcet methods.

## Ballot format

One ballot per line, most preferred first:

```
Alice,Bob,Carol        Alice, then Bob, then Carol
Bob=Carol,Alice        Bob and Carol tied first, then Alice
12: Carol,Alice        this ballot cast 12 times
# comment              ignored, as are blank lines
```

Candidates a ballot leaves out rank below every candidate on it.

## Layout

- `app/utils/ballots.ts`: parses ballot text.
- `app/utils/pairwise.ts`: the pairwise matrix (`d[i][j]` = voters ranking i
  above j), edges, win/loss records, Condorcet winner. Condorcet methods
  should take a `PairwiseMatrix` as input.
- `app/data/elections.ts`: the `ElectionRepository` interface.
  `app/data/indexedDbElections.ts` implements it with IndexedDB.
- `app/composables/useElections.ts`: the only place that picks the storage
  implementation. Swap it there to move to Firebase.
- `app/components/PairwiseGraph.vue`, `PairwiseTable.vue`: the graph and matrix,
  drawn for up to 100 candidates.
- `app/utils/graphLayout.ts`: where the graph draws each candidate, for the
  width it has.

## Development

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run typecheck
```

Ballot names can't contain `,` or `=`. A line that starts with digits and `:`
is always a count prefix; any other `:` is part of a name.

## Linting and formatting

Prettier formats the code (semicolons, single quotes) and ESLint checks it for
problems. CI runs both.

```bash
npm run format    # reformat everything
npm run lint:fix  # lint, fixing what can be fixed
```
