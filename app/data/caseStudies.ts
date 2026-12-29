/**
 * Well-known elections for exploring Condorcet methods. They are public, ship
 * with the app, and can't be edited; "Save an editable copy" on their page
 * makes a copy in the browser. Ballot format: utils/ballots.ts.
 *
 * test/caseStudies.test.ts checks each one against the pairwise totals and
 * winners its sources give, so a mistyped count fails a test.
 */

export interface CaseStudy {
  /** Used in the address: /case-studies/<slug>. */
  slug: string;
  name: string;
  /** One line for lists. */
  teaser: string;
  /** What to look for, shown on the election's page. */
  description: string;
  sources: { title: string; url: string }[];
  ballotsText: string;
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    slug: 'burlington-2009',
    name: 'Burlington mayor, 2009',
    teaser: 'Instant runoff passed over the candidate who beat every rival.',
    description:
      'Andy Montroll would have beaten each opponent one on one, but had the fewest first choices of the final three and was eliminated. Bob Kiss won the instant runoff. These are the rankings among the last three candidates, after two minor ones and write-ins were removed, so totals differ by a few votes from the official count.',
    sources: [
      {
        title:
          'McCune and McCune: The Curious Case of the 2021 Minneapolis Ward 2 City Council Election, table 1',
        url: 'https://arxiv.org/abs/2111.09846',
      },
      {
        title: 'Wikipedia: 2009 Burlington mayoral election',
        url: 'https://en.wikipedia.org/wiki/2009_Burlington,_Vermont_mayoral_election',
      },
    ],
    ballotsText: `2043: Kiss,Montroll,Wright
371: Kiss,Wright,Montroll
568: Kiss
1332: Montroll,Kiss,Wright
767: Montroll,Wright,Kiss
455: Montroll
495: Wright,Kiss,Montroll
1513: Wright,Montroll,Kiss
1289: Wright
`,
  },
  {
    slug: 'alaska-2022',
    name: 'Alaska special election, August 2022',
    teaser: 'Another Condorcet winner eliminated first by instant runoff.',
    description:
      'Nick Begich would have beaten both Mary Peltola and Sarah Palin one on one, but had the fewest first choices, so he was eliminated and Peltola won. Write-ins are left out. The rankings come from an analysis of the published results and may differ slightly from the certified count.',
    sources: [
      {
        title:
          'Graham-Squire and McCune: A Mathematical Analysis of the 2022 Alaska Special Election for US House, table 1',
        url: 'https://arxiv.org/abs/2209.04764v1',
      },
    ],
    ballotsText: `27053: Begich,Palin,Peltola
15467: Begich,Peltola,Palin
11290: Begich
34049: Palin,Begich,Peltola
3652: Palin,Peltola,Begich
21272: Palin
47407: Peltola,Begich,Palin
4645: Peltola,Palin,Begich
23747: Peltola
`,
  },
  {
    slug: 'minneapolis-2021-ward-2',
    name: 'Minneapolis Ward 2, 2021',
    teaser: 'A real election with a cycle and no Condorcet winner.',
    description:
      'Yusra Arab beat Cam Gordon, Gordon beat Robin Worlobah, and Worlobah beat Arab by 19 votes. Worlobah won the instant runoff. The Schulze winner depends on how you measure a win: try switching between winning votes and margin. These are the rankings among the last three candidates.',
    sources: [
      {
        title:
          'McCune and McCune: The Curious Case of the 2021 Minneapolis Ward 2 City Council Election, table 2',
        url: 'https://arxiv.org/abs/2111.09846',
      },
    ],
    ballotsText: `801: Gordon,Arab,Worlobah
1177: Gordon,Worlobah,Arab
822: Gordon
908: Arab,Gordon,Worlobah
756: Arab,Worlobah,Gordon
1572: Arab
1088: Worlobah,Arab,Gordon
1298: Worlobah,Gordon,Arab
493: Worlobah
`,
  },
  {
    slug: 'condorcet-1785',
    name: "Condorcet's case against Borda",
    teaser:
      'His 81-voter example, where the Borda count misses the Condorcet winner.',
    description:
      'A beats both B and C one on one, yet B gets the most Borda points. Condorcet used this example to argue against counting points by position.',
    sources: [
      {
        title: "MAA Convergence: Condorcet's view of the Borda count",
        url: 'https://old.maa.org/press/periodicals/convergence/the-french-connection-borda-condorcet-and-the-mathematics-of-voting-theory-condorcet-s-view-of-the',
      },
    ],
    ballotsText: `30: A,B,C
1: A,C,B
10: C,A,B
29: B,A,C
10: B,C,A
1: C,B,A
`,
  },
  {
    slug: 'condorcet-paradox',
    name: 'The Condorcet paradox',
    teaser: 'Three voters, three candidates, and a perfect cycle.',
    description:
      'Every voter has a consistent ranking, but the majority does not: A beats B, B beats C, and C beats A, each by two votes to one. No method can pick a winner here without breaking a tie.',
    sources: [
      {
        title: 'Encyclopedia of Mathematics: Condorcet paradox',
        url: 'https://encyclopediaofmath.org/wiki/Condorcet_paradox',
      },
    ],
    ballotsText: 'A,B,C\nB,C,A\nC,A,B\n',
  },
  {
    slug: 'tennessee',
    name: "Tennessee's capital",
    teaser:
      'The textbook example: four cities, each voter prefers the nearest.',
    description:
      'An invented vote on where to put the state capital. Nashville beats every other city one on one, Memphis has the most first choices, and instant runoff picks Knoxville.',
    sources: [
      {
        title: 'Wikipedia: Condorcet method',
        url: 'https://en.wikipedia.org/wiki/Condorcet_method',
      },
    ],
    ballotsText: `42: Memphis,Nashville,Chattanooga,Knoxville
26: Nashville,Chattanooga,Knoxville,Memphis
15: Chattanooga,Knoxville,Nashville,Memphis
17: Knoxville,Chattanooga,Nashville,Memphis
`,
  },
  {
    slug: 'schulze-example',
    name: "Schulze's 45-voter example",
    teaser:
      'Five candidates in a cycle, where Schulze and Ranked Pairs disagree.',
    description:
      'There is no Condorcet winner. The Schulze method picks E while Ranked Pairs picks A, from the same pairwise totals.',
    sources: [
      {
        title: 'Wikipedia: Schulze method',
        url: 'https://en.wikipedia.org/wiki/Schulze_method',
      },
    ],
    ballotsText: `5: A,C,B,E,D
5: A,D,E,C,B
8: B,E,D,A,C
3: C,A,B,E,D
7: C,A,E,B,D
2: C,B,A,D,E
7: D,C,E,B,A
8: E,B,A,D,C
`,
  },
];

export function findCaseStudy(slug: string): CaseStudy | undefined {
  return CASE_STUDIES.find((c) => c.slug === slug);
}
