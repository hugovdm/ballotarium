import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-vue';
import { page } from 'vitest/browser';
import { createMemoryHistory, createRouter } from 'vue-router';
import ElectionResults from '~/components/ElectionResults.vue';
import ShareElection from '~/components/ShareElection.vue';

// No Firebase in component tests: sharing resolves to a fixed link, or fails.
const share = vi.fn(async () => ({
  id: 'abc123',
  url: 'https://ballotarium.example/shared/abc123#key=Zm9vYmFyYmF6cXV4cXV1eA',
}));
vi.mock('~/composables/useSharedElections', () => ({
  useSharedElections: () => ({ share }),
}));

const election = { name: 'Club board', ballotsText: 'A,B,C\nB,C,A\n' };

describe('ShareElection', () => {
  it('offers to create a link', async () => {
    const screen = await render(ShareElection, { props: { election } });
    await expect
      .element(screen.getByRole('button', { name: 'Create encrypted link' }))
      .toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('share-initial');
  });

  it('shows the link once made', async () => {
    const screen = await render(ShareElection, { props: { election } });
    await screen.getByRole('button', { name: 'Create encrypted link' }).click();
    await expect
      .element(screen.getByRole('button', { name: 'Copy link' }))
      .toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('share-link');
  });

  it('says to save first when there are unsaved edits, and shows errors', async () => {
    share.mockRejectedValueOnce(
      new Error(
        'This election is too large to share (1200 KB after compression, the limit is about 975 KB).',
      ),
    );
    const screen = await render(ShareElection, {
      props: { election, dirty: true },
    });
    await screen.getByRole('button', { name: 'Create encrypted link' }).click();
    await expect.element(screen.getByText(/too large to share/)).toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('share-dirty-error');
  });
});

// The voting results inside keep the chosen method in ?method=, so they need a router.
async function showResults(
  ballotsText: string,
  slots?: Record<string, string>,
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => null } }],
  });
  await router.push('/');
  return render(ElectionResults, {
    props: { ballotsText },
    slots,
    global: { plugins: [router] },
  });
}

describe('ElectionResults', () => {
  it('shows the summary, parse problems, the slot, and the pairwise views', async () => {
    await page.viewport(1000, 3000);
    const screen = await showResults(
      '42: Memphis,Nashville,Chattanooga,Knoxville\n26: Nashville,Chattanooga,Knoxville,Memphis\n15: Chattanooga,Knoxville,Nashville,Memphis\n17: Knoxville,Chattanooga,Nashville,Memphis\n-3: Memphis\n',
      { default: '<section>Slot content</section>' },
    );
    await expect
      .element(screen.getByText('Nashville', { exact: true }).first())
      .toBeVisible();
    await screen.getByText('1 line with problems').click();
    await expect
      .element(screen.container)
      .toMatchScreenshot('results-condorcet');
  });

  it('says when there is no Condorcet winner', async () => {
    const screen = await showResults('A,B,C\nB,C,A\nC,A,B\n');
    await expect.element(screen.getByText(/No Condorcet winner/)).toBeVisible();
    await expect
      .element(screen.container.querySelector('section')!)
      .toMatchScreenshot('results-cycle-summary');
  });

  it('asks for more ballots with fewer than two candidates', async () => {
    const screen = await showResults('A\n');
    await expect
      .element(screen.getByText(/add ballots to see results/))
      .toBeVisible();
    await expect.element(screen.container).toMatchScreenshot('results-empty');
  });
});
