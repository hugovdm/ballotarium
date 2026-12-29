import { expect, test } from '@playwright/test';
import {
  createElection,
  keySpellings,
  recordRequests,
  shareElection,
  TENNESSEE,
} from './helpers';
import { stubUmami } from './umamiStub';

test.beforeEach(({ context }) => stubUmami(context));

test('case studies are public and rendered by the server', async ({
  page,
  request,
}) => {
  const html = await (
    await request.get('/case-studies/burlington-2009')
  ).text();
  expect(html).toContain('Montroll');
  expect((await request.get('/case-studies/nope')).status()).toBe(404);

  await page.goto('/');
  await page.getByRole('link', { name: 'Burlington mayor, 2009' }).click();
  await expect(page.getByText('Condorcet winner: Montroll')).toBeVisible();

  // Switching keeps the voting method.
  await page.getByLabel('Method').selectOption('irv');
  await expect(page.locator('.winner')).toHaveText('Winner: Kiss');
  await page
    .getByLabel('Switch election')
    .selectOption('Alaska special election, August 2022');
  await expect(page).toHaveURL('/case-studies/alaska-2022?method=irv');
  await expect(page.locator('.winner')).toHaveText('Winner: Peltola');

  await page.getByRole('button', { name: 'Save an editable copy' }).click();
  await expect(page).toHaveURL(/\/elections\//);
  await expect(
    page.getByLabel('Switch election').locator('option:checked'),
  ).toHaveText('Alaska special election, August 2022 (copy)');
});

test('switches between public, saved and private elections; private ones need the key again after a reload', async ({
  page,
  browser,
}) => {
  await createElection(page, 'Committee vote', TENNESSEE);
  const { link, path, key } = await shareElection(page);

  const other = await browser.newContext();
  await stubUmami(other);
  const requests = recordRequests(other);
  const reader = await other.newPage();
  const switcher = reader.getByLabel('Switch election');
  await reader.goto('/');
  await expect(reader.getByText('No elections yet')).toBeVisible();
  await reader.getByLabel('Private election link').fill(link);
  await reader.getByRole('button', { name: 'Unlock' }).click();
  await expect(
    reader.getByRole('heading', { level: 1, name: 'Committee vote' }),
  ).toBeVisible();
  await expect(reader).toHaveURL(path);

  // Away to a public election and back, without the link.
  await switcher.selectOption('The Condorcet paradox');
  await expect(
    reader.getByRole('heading', { level: 1, name: 'The Condorcet paradox' }),
  ).toBeVisible();
  await switcher.selectOption('Committee vote');
  await expect(reader.getByText('Condorcet winner: Nashville')).toBeVisible();

  // Locking forgets it at once.
  await reader.getByRole('button', { name: 'Lock', exact: true }).click();
  await expect(
    reader.getByRole('heading', { name: 'Paste the share link' }),
  ).toBeVisible();
  await expect(
    switcher.locator('option', { hasText: 'Committee vote' }),
  ).toHaveCount(0);

  // So does a reload.
  await reader.getByRole('textbox').fill(link);
  await reader.getByRole('button', { name: 'Open' }).click();
  await expect(
    switcher.locator('option', { hasText: 'Committee vote' }),
  ).toHaveCount(1);
  await reader.reload();
  await expect(
    reader.getByRole('heading', { name: 'Paste the share link' }),
  ).toBeVisible();
  await expect(
    switcher.locator('option', { hasText: 'Committee vote' }),
  ).toHaveCount(0);

  // Nothing about it was written to the device, and the key was never sent.
  const stored = JSON.stringify(await other.storageState({ indexedDB: true }));
  for (const secret of [...keySpellings(key), 'Committee vote', 'Chattanooga'])
    expect(stored).not.toContain(secret);
  for (const r of requests)
    for (const spelling of keySpellings(key))
      expect(r.text).not.toContain(spelling);
  await other.close();
});

test('asks before unsaved edits are lost by switching', async ({ page }) => {
  await createElection(page, 'Committee vote', TENNESSEE);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByPlaceholder('Election name').fill('Renamed');

  const switcher = page.getByLabel('Switch election');
  page.once('dialog', (d) => d.dismiss());
  await switcher.selectOption('The Condorcet paradox');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Committee vote' }),
  ).toBeVisible();
  await expect(switcher.locator('option:checked')).toHaveText('Committee vote');

  // Saving renames it in the switcher too.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(switcher.locator('option:checked')).toHaveText('Renamed');
});
