# Ballotarium

Save ranked-ballot elections in the browser and look at their pairwise
preferences, as groundwork for Condorcet methods.

## Kinds of elections

The switcher in the header moves between all of them:

- **Case studies**: public, bundled with the app (`app/data/caseStudies.ts`).
- **Saved in this browser**: yours to edit, stored unencrypted in IndexedDB.
- **Private**: encrypted snapshots, readable only with the key in their link.
  Unlocked ones stay in the switcher until you lock them or reload the page.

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
- `app/data/sealedElections.ts`: the store for encrypted shares;
  `app/composables/useSharedElections.ts` encrypts, decrypts and picks the
  Firestore implementation. `app/plugins/firebase.client.ts` loads the
  Firebase SDK lazily, in the browser only.
- `app/components/PairwiseGraph.vue`, `PairwiseTable.vue`: the graph and matrix.

## Encrypted sharing

"Create encrypted link" on an election uploads a snapshot that only people
with the link can read:

1. The browser makes a random 128-bit AES-GCM key, gzips the election, and
   encrypts it (`app/utils/encryption.ts`). The Firestore document id is bound
   in as authenticated data.
2. Only `{ v, iv, ciphertext, createdAt }` goes to Firestore
   (`app/data/firestoreSealedElections.ts`). `firestore.rules` allows create
   and get-by-id, and nothing else.
3. The link is `/shared/<id>#key=<key>`. Browsers never send the `#fragment`
   to a server, so the key isn't in server logs or Referer headers.
4. On load, an inline script that runs first in `<head>`
   (`app/utils/scrubShareKeyScript.ts`) takes the key out and calls
   `history.replaceState`, before Nuxt, the router or analytics run. The key
   then lives only in memory, along with the list of unlocked elections; after
   a reload the page asks for the link again.

Any script running on the page could still read the key while it is in memory,
so don't add third-party scripts you don't trust.

### Firebase setup

1. In the [Firebase console](https://console.firebase.google.com), create a
   project, add a Web app, and create a Firestore database.
2. Copy `.env.example` to `.env` and fill in the four
   `NUXT_PUBLIC_FIREBASE_*` values from the web app's config. They identify the
   project and are not secrets.
3. Deploy the rules: `npx firebase-tools deploy --only firestore:rules`
   (after `npx firebase-tools login` and `use <project-id>`).

For local work without a project, run
`npx firebase-tools emulators:start --only firestore --project demo-ballotarium`
and set `NUXT_PUBLIC_FIREBASE_PROJECT_ID=demo-ballotarium` and
`NUXT_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1:8080` (the other values can be
any non-empty text).

### Umami

Set `NUXT_PUBLIC_UMAMI_WEBSITE_ID` to turn on Umami (`app/plugins/umami.ts`).
It loads with `data-exclude-hash`, and a `data-before-send` hook that strips
any fragment containing `key=` from every payload field. By then the key is
already gone from the URL anyway.

## Development

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # all tests: unit (Node) and browser (Chromium)
npm run test:unit
npm run test:browser
npm run test:rules  # firestore.rules on the Firestore emulator (needs Java 21+)
npm run test:e2e    # builds the app, then whole journeys in Chromium (needs Java 21+)
npm run typecheck
```

Browser tests (`test/browser/*.browser.test.ts`) render components in
headless Chromium with Vitest browser mode and compare them against reference
screenshots in `test/browser/__screenshots__`. They use the Chromium that
matches the pinned `playwright` version (`npx playwright install chromium`)
and a bundled font, so references made on Linux match CI. After an intended
visual change, run `npm run test:screenshots:update`, look at the new PNGs,
and commit them. When a comparison fails, the diff is in `.vitest/attachments`
(and in the CI run's `screenshot-diffs` artifact).

End-to-end tests (`test/e2e/*.spec.ts`) use Playwright Test to drive the
production build in Chromium, with the Firestore emulator in place of Firebase
and a stand-in for Umami. They cover saving an election, switching voting
methods, switching between public and private elections, opening a share
link in a second browser, and bad links. The sharing
test also searches every request both browsers make for the key and the
ballots. `npm run test:e2e:built` skips the build and tests the last one.

Ballot names can't contain `,` or `=`. A line that starts with digits and `:`
is always a count prefix; any other `:` is part of a name.

## Linting and formatting

Prettier formats the code (semicolons, single quotes) and ESLint checks it for
problems. CI runs both.

```bash
npm run format    # reformat everything
npm run lint:fix  # lint, fixing what can be fixed
```
