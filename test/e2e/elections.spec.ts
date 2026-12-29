import { expect, test } from '@playwright/test';
import { createElection, resultsText, sectionOf, TENNESSEE } from './helpers';
import { stubUmami } from './umamiStub';

test.beforeEach(({ context }) => stubUmami(context));

test('a saved election is still there after a reload', async ({ page }) => {
  await createElection(page, 'Capital of Tennessee', TENNESSEE);
  const before = await resultsText(page);

  await page.reload();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Capital of Tennessee' }),
  ).toBeVisible();
  await expect(page.getByText('Condorcet winner: Nashville')).toBeVisible();
  await expect(
    page
      .getByRole('img', { name: 'Pairwise preference graph' })
      .locator('.node'),
  ).toHaveCount(4);
  // Rows run from most to fewest pairwise wins; 58 of 100 voters prefer Nashville to Memphis.
  await expect(
    sectionOf(page, 'Pairwise matrix').locator('tbody tr'),
  ).toHaveText([
    /^Nashville.*58.*3–0–0$/,
    /^Chattanooga.*2–1–0$/,
    /^Knoxville.*1–2–0$/,
    /^Memphis.*0–3–0$/,
  ]);
  expect(await resultsText(page)).toEqual(before);

  await page.getByRole('link', { name: 'All elections' }).click();
  await expect(
    page.getByRole('link', { name: 'Capital of Tennessee' }),
  ).toBeVisible();
});

test('switching voting methods changes the winner', async ({ page }) => {
  await createElection(page, 'Capital of Tennessee', TENNESSEE);
  const results = sectionOf(page, 'Results');
  const method = results.getByLabel('Method');

  await expect(results.locator('.winner')).toHaveText('Winner: Nashville');
  for (const [name, id, winner] of [
    ['Instant Runoff Voting', 'irv', 'Knoxville'],
    ['Borda count', 'borda', 'Nashville'],
    ['Maximum Majority Voting', 'rankedPairs', 'Nashville'],
    ['Schulze', 'schulze', 'Nashville'],
  ] as const) {
    await method.selectOption(id);
    await expect(method.locator('option:checked')).toContainText(name);
    await expect(page).toHaveURL(new RegExp(`\\?method=${id}$`));
    await expect(results.locator('.winner')).toHaveText(`Winner: ${winner}`);
  }

  // The method is in the address, so a reload keeps it.
  await method.selectOption('irv');
  await expect(page).toHaveURL(/\?method=irv$/);
  await page.reload();
  await expect(results.locator('.winner')).toHaveText('Winner: Knoxville');
});
