import { expect, test } from '@playwright/test';
import {
  createElection,
  keySpellings,
  recordRequests,
  resultsText,
  shareElection,
  TENNESSEE,
} from './helpers';
import { stubUmami } from './umamiStub';

test.beforeEach(({ context }) => stubUmami(context));

test('a shared link opens in another browser, and its key never leaves either one', async ({
  page,
  context,
  browser,
}) => {
  const sent = recordRequests(context);
  await createElection(page, 'Capital of Tennessee', TENNESSEE);
  const { link, path, key } = await shareElection(page);
  const original = await resultsText(page);

  const other = await browser.newContext();
  await stubUmami(other);
  const received = recordRequests(other);
  const reader = await other.newPage();
  await reader.goto(link);

  await expect(
    reader.getByRole('heading', { level: 1, name: 'Capital of Tennessee' }),
  ).toBeVisible();
  await expect(reader.getByText('Condorcet winner: Nashville')).toBeVisible();
  expect(await resultsText(reader)).toEqual(original);
  await expect(reader).toHaveURL(path);

  // Navigating within the app makes analytics report the address again.
  await reader.getByLabel('Method').selectOption('irv');
  await expect(reader).toHaveURL(`${path}?method=irv`);
  await reader
    .getByRole('button', { name: 'Save a copy in this browser' })
    .click();
  await expect(reader).toHaveURL(/\/elections\//);

  // The key was only in memory: opening the page again asks for the link.
  await reader.goto(path);
  await expect(
    reader.getByRole('heading', { name: 'Paste the share link' }),
  ).toBeVisible();

  // Make sure the requests that matter were seen before checking them all.
  for (const requests of [sent, received]) {
    expect(
      requests.some((r) => r.url.includes('/google.firestore.v1.Firestore/')),
    ).toBe(true);
    expect(requests.some((r) => r.url.endsWith('/api/send'))).toBe(true);
  }
  expect(sent.some((r) => r.text.includes('ciphertext'))).toBe(true);
  expect(received.some((r) => r.text.includes(`${path}?method=irv`))).toBe(
    true,
  );

  for (const request of [...sent, ...received]) {
    for (const spelling of keySpellings(key))
      expect(request.text).not.toContain(spelling);
    // Nor do the ballots go anywhere in readable form.
    expect(request.text).not.toContain('Chattanooga');
  }
  await other.close();
});

test('links with a wrong, damaged or missing key say what is wrong', async ({
  page,
  browser,
}) => {
  await createElection(page, 'Capital of Tennessee', TENNESSEE);
  const { link, path, key } = await shareElection(page);
  const wrongKey = (key.startsWith('A') ? 'B' : 'A') + key.slice(1);

  const other = await browser.newContext();
  await stubUmami(other);
  /** Opens a link in a new tab, as someone who was sent it would. */
  async function open(url: string) {
    const tab = await other.newPage();
    await tab.goto(url);
    return tab;
  }

  const wrong = await open(`${path}#key=${wrongKey}`);
  await expect(
    wrong.getByText('Could not decrypt: the key is wrong'),
  ).toBeVisible();
  await expect(wrong).toHaveURL(path);

  const cutOff = await open(`${path}#key=${key.slice(0, -3)}`);
  await expect(
    cutOff.getByText('This key is not the right length.'),
  ).toBeVisible();

  const unknown = await open(`/shared/doesnotexist#key=${key}`);
  await expect(
    unknown.getByText('There is no shared election at this link.'),
  ).toBeVisible();

  const missing = await open(path);
  await expect(
    missing.getByRole('heading', { name: 'Paste the share link' }),
  ).toBeVisible();
  await expect(missing.getByRole('heading', { level: 1 })).toHaveCount(0);

  // Pasting the full link recovers.
  await missing.getByRole('textbox').fill(link);
  await missing.getByRole('button', { name: 'Open' }).click();
  await expect(
    missing.getByRole('heading', { level: 1, name: 'Capital of Tennessee' }),
  ).toBeVisible();
  await expect(missing.getByText('Condorcet winner: Nashville')).toBeVisible();
  await other.close();
});
