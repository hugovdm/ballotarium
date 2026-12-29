import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-vue';
import { page } from 'vitest/browser';
import { shallowReactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import ElectionSwitcher from '~/components/ElectionSwitcher.vue';
import OpenPrivateElection from '~/components/OpenPrivateElection.vue';

const unlocked = shallowReactive(
  new Map<string, { id: string; name: string; keyText: string }>(),
);
const stash = vi.hoisted(() => vi.fn());
// The link helpers are real; Firebase and the key store are not.
vi.mock('~/composables/useSharedElections', async (original) => ({
  ...(await original<typeof import('~/composables/useSharedElections')>()),
  stashShareKey: stash,
  useSharedElections: () => ({
    unlocked,
    lock: (id: string) => unlocked.delete(id),
  }),
}));
vi.mock('~/composables/useElections', async (original) => ({
  ...(await original<typeof import('~/composables/useElections')>()),
  useElections: () => ({
    list: async () => [
      { id: 's1', name: 'Club board', createdAt: 0, updatedAt: 0, size: 3 },
    ],
  }),
}));

const KEY = 'Zm9vYmFyYmF6cXV4cXV1eA';

beforeEach(() => {
  unlocked.clear();
  stash.mockClear();
});

async function show(
  component: typeof ElectionSwitcher | typeof OpenPrivateElection,
  path = '/',
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:any(.*)*', component: { render: () => null } }],
  });
  await router.push(path);
  return {
    router,
    screen: await render(component, { global: { plugins: [router] } }),
  };
}

describe('ElectionSwitcher', () => {
  it('lists every kind of election and shows the current one', async () => {
    unlocked.set('p1', { id: 'p1', name: 'Secret vote', keyText: KEY });
    const { screen } = await show(ElectionSwitcher, '/shared/p1');
    await expect
      .poll(() =>
        [...screen.container.querySelectorAll('optgroup')].map((g) => g.label),
      )
      .toEqual(['Saved in this browser', 'Private, unlocked', 'Case studies']);
    await expect
      .element(screen.getByRole('combobox'))
      .toHaveValue('/shared/p1');
    await expect
      .element(screen.getByRole('combobox'))
      .toMatchScreenshot('switcher');
  });

  it('goes to the chosen election and keeps the voting method', async () => {
    const { router, screen } = await show(
      ElectionSwitcher,
      '/case-studies/tennessee?method=irv',
    );
    await screen.getByRole('combobox').selectOptions('Burlington mayor, 2009');
    await expect
      .poll(() => router.currentRoute.value.fullPath)
      .toBe('/case-studies/burlington-2009?method=irv');
  });

  it('stays on the current election when the page refuses to leave', async () => {
    const { router, screen } = await show(
      ElectionSwitcher,
      '/case-studies/tennessee',
    );
    router.beforeEach(() => false);
    await screen.getByRole('combobox').selectOptions('Burlington mayor, 2009');
    await expect
      .element(screen.getByRole('combobox'))
      .toHaveValue('/case-studies/tennessee');
  });
});

describe('OpenPrivateElection', () => {
  it('opens a pasted link without the key in the address', async () => {
    const { router, screen } = await show(OpenPrivateElection);
    await screen
      .getByRole('textbox')
      .fill(`https://ballotarium.example/shared/abc123?method=irv#key=${KEY}`);
    await screen.getByRole('button', { name: 'Unlock' }).click();
    await expect
      .poll(() => router.currentRoute.value.fullPath)
      .toBe('/shared/abc123');
    expect(stash).toHaveBeenCalledWith('/shared/abc123', KEY);
  });

  it('asks for the full link when the key is missing', async () => {
    await page.viewport(1000, 800);
    const { screen } = await show(OpenPrivateElection);
    await screen
      .getByRole('textbox')
      .fill('https://ballotarium.example/shared/abc123');
    await screen.getByRole('button', { name: 'Unlock' }).click();
    await expect.element(screen.getByText(/Paste the full link/)).toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('private-missing-key');
  });

  it('lists unlocked elections and locks them', async () => {
    await page.viewport(1000, 800);
    unlocked.set('p1', { id: 'p1', name: 'Secret vote', keyText: KEY });
    const { screen } = await show(OpenPrivateElection);
    await expect
      .element(screen.getByRole('link', { name: 'Secret vote' }))
      .toBeVisible();
    await expect
      .element(screen.container.firstElementChild!)
      .toMatchScreenshot('private-unlocked');
    await screen.getByRole('button', { name: 'Lock', exact: true }).click();
    await expect
      .element(screen.getByRole('link', { name: 'Secret vote' }))
      .not.toBeInTheDocument();
  });
});
