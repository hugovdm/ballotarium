import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { page, userEvent } from 'vitest/browser';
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

describe('PairwiseGraph on a phone', () => {
  beforeEach(() => page.viewport(360, 800));
  afterEach(() => page.viewport(1000, 1200));

  it('keeps 20 candidates readable', async () => {
    const screen = await render(PairwiseGraph, { props: { matrix: large } });
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-phone');
  });

  it('keeps names with the same start apart', async () => {
    const names = Array.from(
      { length: 6 },
      (_, i) => `Council candidate ${i + 1}`,
    );
    const screen = await render(PairwiseGraph, {
      props: { matrix: pairwiseMatrix(parseBallots(names.join(','))) },
    });
    await fontsLoaded();
    await expect.element(screen.getByText(/^Coun.*…1$/)).toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-phone-similar-names');
  });

  it('shortens long names, and shows the full one when selected', async () => {
    const full = 'Alexandria Montgomery-Fitzgerald';
    const screen = await render(PairwiseGraph, {
      props: {
        matrix: pairwiseMatrix(
          parseBallots(
            `Bartholomew van der Westhuizen,${full},Christina Papadopoulos-Jones,Fitzwilliam Darcy,Evangeline Rutherford-Smith`,
          ),
        ),
      },
    });
    await fontsLoaded();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('graph-phone-long-names');
    await screen.getByText(/^Alexandria.*…$/).click();
    await expect
      .element(screen.getByText(new RegExp(`Showing ${full}`)))
      .toBeVisible();
  });
});

describe('PairwiseGraph interaction', () => {
  it('shows an arrow at exactly the smallest margin', async () => {
    // 7 / 100 * 100 is a little more than 7 in floating point.
    const matrix = pairwiseMatrix(parseBallots('53: A,B\n46: B,A\n1: A=B'));
    const screen = await render(PairwiseGraph, { props: { matrix } });
    const arrows = () => screen.container.querySelectorAll('polyline').length;
    await screen.getByRole('slider').fill('7');
    await expect.element(screen.getByText(/under 7%/)).toBeVisible();
    expect(arrows()).toBe(1);
    await screen.getByRole('slider').fill('8');
    await expect.poll(arrows).toBe(0);
  });

  it('selects a candidate with the keyboard', async () => {
    const screen = await render(PairwiseGraph, {
      props: { matrix: tennessee },
    });
    const node = screen.getByRole('button', { name: /^Nashville/ });
    (node.element() as SVGElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(node).toHaveAttribute('aria-pressed', 'true');
    await expect
      .element(screen.getByText(/beats Memphis, 58 to 42/))
      .toBeVisible();
    await userEvent.keyboard(' ');
    await expect.element(node).toHaveAttribute('aria-pressed', 'false');
  });

  it('hides margins as a share of all voters, ties included', async () => {
    const screen = await render(PairwiseGraph, {
      props: { matrix: pairwiseMatrix(parseBallots('9: A=B\n1: A,B')) },
    });
    const arrows = () => screen.container.querySelectorAll('polyline').length;
    await screen.getByRole('slider').fill('10');
    expect(arrows()).toBe(1);
    await screen.getByRole('slider').fill('11');
    await expect.poll(arrows).toBe(0);
  });

  it('says when every pair is tied', async () => {
    const screen = await render(PairwiseGraph, {
      props: { matrix: pairwiseMatrix(parseBallots('A,B\nB,A')) },
    });
    await expect.element(screen.getByText(/every pair is tied/)).toBeVisible();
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
