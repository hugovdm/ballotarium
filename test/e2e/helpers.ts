import type { BrowserContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';

/** Wikipedia's Tennessee example: Nashville is the Condorcet winner, IRV picks Knoxville. */
export const TENNESSEE = `42: Memphis,Nashville,Chattanooga,Knoxville
26: Nashville,Chattanooga,Knoxville,Memphis
15: Chattanooga,Knoxville,Nashville,Memphis
17: Knoxville,Chattanooga,Nashville,Memphis`;

/** Pastes ballots on the home page and saves them, ending on the election's page. */
export async function createElection(
  page: Page,
  name: string,
  ballots: string,
) {
  await page.goto('/');
  // Shown once the app is running in the browser; typing before that is lost.
  await expect(page.getByText('No elections yet')).toBeVisible();
  await page.getByPlaceholder('Election name').fill(name);
  await page.getByPlaceholder('One ballot per line').fill(ballots);
  await page.getByRole('button', { name: 'Save election' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

/** Shares the election on the current page and returns the link with its parts. */
export async function shareElection(page: Page) {
  await page.getByRole('button', { name: 'Create encrypted link' }).click();
  const section = sectionOf(page, 'Share');
  await expect(
    section.getByRole('button', { name: 'Copy link' }),
  ).toBeVisible();
  const link = await section.getByRole('textbox').inputValue();
  const [, path, key] =
    /^http:\/\/[^/]+(\/shared\/[^/#]+)#key=([\w-]{22})$/.exec(link) ?? [];
  if (!path || !key) throw new Error(`Unexpected share link: ${link}`);
  return { link, path, key };
}

export function sectionOf(page: Page, heading: string) {
  return page
    .locator('section')
    .filter({
      has: page.getByRole('heading', { level: 2, name: heading, exact: true }),
    });
}

/** The text of everything computed from the ballots, to compare between pages. */
export async function resultsText(page: Page) {
  const texts: string[] = [];
  for (const heading of [
    'Results',
    'Pairwise preference graph',
    'Pairwise matrix',
  ]) {
    texts.push((await sectionOf(page, heading).textContent()) ?? '');
  }
  return texts;
}

/** Collects the URL, headers and body of every request a browser makes from now on. */
export function recordRequests(context: BrowserContext) {
  const requests: { url: string; text: string }[] = [];
  context.on('request', (request) => {
    const raw = [
      request.url(),
      JSON.stringify(request.headers()),
      request.postData() ?? '',
    ].join('\n');
    requests.push({
      url: request.url(),
      text: `${raw}\n${percentDecoded(raw)}`,
    });
  });
  return requests;
}

function percentDecoded(text: string) {
  return text.replace(/(?:%[0-9a-f]{2})+/gi, (escapes) => {
    try {
      return decodeURIComponent(escapes);
    } catch {
      return escapes;
    }
  });
}

/** The ways a key could be written: as in the link, as plain base64, and as hex. */
export function keySpellings(key: string) {
  const bytes = Buffer.from(key, 'base64url');
  return [
    key,
    bytes.toString('base64').replace(/=+$/, ''),
    bytes.toString('hex'),
  ];
}
