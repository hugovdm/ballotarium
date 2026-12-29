import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { page } from 'vitest/browser';
import PairwiseGraph from '~/components/PairwiseGraph.vue';
import PairwiseTable from '~/components/PairwiseTable.vue';
import { parseBallots } from '~/utils/ballots';
import { pairwiseMatrix } from '~/utils/pairwise';
import { sampleBallots } from '~/utils/sampleBallots';

// Condorcet winner, no cycles.
const tennessee = pairwiseMatrix(
  parseBallots(
    '42: Memphis,Nashville,Chattanooga,Knoxville\n26: Nashville,Chattanooga,Knoxville,Memphis\n15: Chattanooga,Knoxville,Nashville,Memphis\n17: Knoxville,Chattanooga,Nashville,Memphis',
  ),
);
// A three-way cycle at the top, plus a tie.
const cycle = pairwiseMatrix(parseBallots('A,B,C,D\nB,C,A,D\nC,A,B,D\nD\n'));
const large = pairwiseMatrix(parseBallots(sampleBallots(2000, 20)));

async function fontsLoaded() {
  await document.fonts.ready;
}

describe('PairwiseGraph', () => {
  it('draws a graph with a Condorcet winner', async () => {
    const screen = await render(PairwiseGraph, {
      props: { matrix: tennessee },
    });
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-condorcet');
  });

  it('marks arrows that run against the order in a cycle', async () => {
    const screen = await render(PairwiseGraph, { props: { matrix: cycle } });
    await fontsLoaded();
    await expect.element(screen.getByText(/orange arrow/)).toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-cycle');
  });

  it("shows one candidate's contests when tapped", async () => {
    const screen = await render(PairwiseGraph, {
      props: { matrix: tennessee },
    });
    await screen.getByText('Nashville', { exact: true }).click();
    await expect
      .element(screen.getByText(/beats Memphis, 58 to 42/))
      .toBeVisible();
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-selected');
  });

  it('draws 20 candidates', async () => {
    const screen = await render(PairwiseGraph, { props: { matrix: large } });
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-large');
  });
});

describe('PairwiseTable', () => {
  it('colours wins, losses and ties', async () => {
    const screen = await render(PairwiseTable, { props: { matrix: cycle } });
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('table-cycle');
  });

  it('scrolls sideways with 20 candidates', async () => {
    await page.viewport(600, 1200);
    const screen = await render(PairwiseTable, { props: { matrix: large } });
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('table-large');
  });
});
