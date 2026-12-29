import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { page } from 'vitest/browser';
import { createMemoryHistory, createRouter } from 'vue-router';
import VotingResults from '~/components/VotingResults.vue';
import { parseBallots } from '~/utils/ballots';
import { pairwiseMatrix } from '~/utils/pairwise';
import { sampleBallots } from '~/utils/sampleBallots';

// The component keeps the chosen method in ?method=, so it needs a router.
async function show(text: string, method?: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => null } }],
  });
  await router.push(method ? `/?method=${method}` : '/');
  const parsed = parseBallots(text);
  return render(VotingResults, {
    props: { parsed, matrix: pairwiseMatrix(parsed) },
    global: { plugins: [router] },
  });
}

// Tennessee capital example: Nashville is the Condorcet winner, IRV picks Knoxville.
const tennessee =
  '42: Memphis,Nashville,Chattanooga,Knoxville\n26: Nashville,Chattanooga,Knoxville,Memphis\n15: Chattanooga,Knoxville,Nashville,Memphis\n17: Knoxville,Chattanooga,Nashville,Memphis\n';
// Wikipedia's Schulze example: a cycle, Schulze picks E, Ranked Pairs picks A.
const schulzeWiki =
  '5: A,C,B,E,D\n5: A,D,E,C,B\n8: B,E,D,A,C\n3: C,A,B,E,D\n7: C,A,E,B,D\n2: C,B,A,D,E\n7: D,C,E,B,A\n8: E,B,A,D,C\n';

describe('VotingResults', () => {
  for (const method of ['schulze', 'rankedPairs', 'irv', 'borda']) {
    it(`shows ${method} with its working`, async () => {
      await page.viewport(1000, 1600);
      const screen = await show(schulzeWiki, method);
      await expect.element(screen.getByText('Final ranking')).toBeVisible();
      await expect
        .element(screen.container)
        .toMatchScreenshot(`${method}-schulze-example`);
    });
  }

  it("compares every method's winner", async () => {
    const screen = await show(tennessee);
    await screen.getByText('Winner under each method').click();
    await expect
      .element(screen.getByText(/Instant Runoff Voting:/))
      .toBeVisible();
    await expect
      .element(screen.container.querySelector('.compare')!)
      .toMatchScreenshot('compare-tennessee');
  });

  it('shows a tie for first in a perfect cycle', async () => {
    const screen = await show('A,B,C\nB,C,A\nC,A,B\n', 'schulze');
    await expect.element(screen.getByText(/Tie for first/)).toBeVisible();
    await expect
      .element(screen.container)
      .toMatchScreenshot('schulze-perfect-cycle');
  });

  it('lists IRV rounds for 20 candidates', async () => {
    await page.viewport(1000, 1600);
    const screen = await show(sampleBallots(2000, 20), 'irv');
    await expect.element(screen.getByText('Final ranking')).toBeVisible();
    await expect.element(screen.container).toMatchScreenshot('irv-large');
  });
});
