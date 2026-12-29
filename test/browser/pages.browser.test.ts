import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-vue';
import { createMemoryHistory, createRouter, RouterLink } from 'vue-router';
import type { ElectionInput } from '~/data/elections';
import ElectionPage from '~/pages/elections/[id].vue';
import IndexPage from '~/pages/index.vue';

const elections = useElections();
let confirmSpy: ReturnType<typeof vi.spyOn<typeof window, 'confirm'>>;

/** Shows a page the way the app does, with the few Nuxt helpers it uses. */
async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: IndexPage },
      { path: '/elections/:id', component: ElectionPage },
    ],
  });
  vi.stubGlobal('useHead', () => {});
  vi.stubGlobal('navigateTo', (to: string) => router.push(to));
  await router.push(path);
  const screen = await render(
    { template: '<RouterView :key="$route.path" />' },
    { global: { plugins: [router], components: { NuxtLink: RouterLink } } },
  );
  return { screen, router };
}

async function openElection(input: ElectionInput) {
  const e = await elections.create(input);
  const { screen, router } = await open(`/elections/${e.id}`);
  await expect
    .element(screen.getByRole('heading', { name: input.name }))
    .toBeVisible();
  return { id: e.id, screen, router };
}

beforeEach(() => {
  confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const e of await elections.list()) await elections.remove(e.id);
});

describe('election page', () => {
  it('explains instead of drawing thousands of candidates', async () => {
    const ballotsText = Array.from(
      { length: 2000 },
      (_, i) => `voter${i},Ada,Bram`,
    ).join('\n');
    const { screen } = await openElection({ name: 'IDs', ballotsText });
    await expect.element(screen.getByText('too many to compare')).toBeVisible();
    expect(screen.container.querySelector('svg')).toBeNull();
  });

  it('tells a tie from a cycle', async () => {
    const tie = await openElection({ name: 'Tie', ballotsText: 'A,B\nB,A' });
    await expect
      .element(tie.screen.getByText(/A and B are unbeaten, but tied/))
      .toBeVisible();
    await tie.screen.unmount();

    const cycle = await openElection({
      name: 'Cycle',
      ballotsText: 'A,B,C\nB,C,A\nC,A,B',
    });
    await expect
      .element(cycle.screen.getByText(/there is a cycle at the top/))
      .toBeVisible();
  });

  it('counts lines with problems, not problems', async () => {
    const { screen } = await openElection({
      name: 'Problems',
      ballotsText: 'A,B,A,B\nB,A',
    });
    await expect
      .element(screen.getByText('1 line with problems'))
      .toBeVisible();
  });

  it('asks before leaving with unsaved changes', async () => {
    const { screen, router } = await openElection({
      name: 'Draft',
      ballotsText: 'A,B',
    });
    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('textbox').nth(1).fill('B,A');
    await screen.getByRole('button', { name: 'Hide' }).click();
    await expect.element(screen.getByText('Unsaved changes')).toBeVisible();

    confirmSpy.mockReturnValue(false);
    await screen.getByRole('link', { name: /All elections/ }).click();
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalledOnce());
    expect(router.currentRoute.value.path).toMatch(/^\/elections\//);

    confirmSpy.mockReturnValue(true);
    await screen.getByRole('link', { name: /All elections/ }).click();
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/'));
  });

  it('keeps ballots saved in another tab when saving a new name', async () => {
    const { id, screen } = await openElection({
      name: 'Old',
      ballotsText: 'A,B',
    });
    await elections.update(id, { ballotsText: 'B,A' });
    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('textbox').nth(0).fill('New');
    await screen.getByRole('button', { name: 'Save' }).click();
    await expect
      .element(screen.getByRole('heading', { name: 'New' }))
      .toBeVisible();
    expect(await elections.get(id)).toMatchObject({
      name: 'New',
      ballotsText: 'B,A',
    });
    await expect.element(screen.getByRole('textbox').nth(1)).toHaveValue('B,A');
  });

  it('asks before replacing ballots changed in another tab', async () => {
    const { id, screen } = await openElection({
      name: 'Both',
      ballotsText: 'A,B',
    });
    await elections.update(id, { ballotsText: 'B,A' });
    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('textbox').nth(1).fill('C,A');
    confirmSpy.mockReturnValue(false);
    const save = screen.getByRole('button', { name: 'Save' });
    await save.click();
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalledOnce());
    expect((await elections.get(id))!.ballotsText).toBe('B,A');

    confirmSpy.mockReturnValue(true);
    await save.click();
    await vi.waitFor(async () =>
      expect((await elections.get(id))!.ballotsText).toBe('C,A'),
    );
  });

  it('clears an old error once saving works', async () => {
    const { screen } = await openElection({ name: 'Err', ballotsText: 'A,B' });
    await screen.getByRole('button', { name: 'Edit' }).click();
    await screen.getByRole('textbox').nth(0).fill('Err 2');
    vi.spyOn(elections, 'update').mockRejectedValueOnce(new Error('disk full'));
    const save = screen.getByRole('button', { name: 'Save' });
    await save.click();
    await expect.element(screen.getByText(/disk full/)).toBeVisible();
    await save.click();
    await expect
      .element(screen.getByRole('heading', { name: 'Err 2' }))
      .toBeVisible();
    await expect.element(screen.getByText(/disk full/)).not.toBeInTheDocument();
  });

  it('says why one candidate has no results', async () => {
    const { screen } = await openElection({ name: 'One', ballotsText: 'Ada' });
    await expect
      .element(
        screen.getByText(/1 voter · 1 candidate · nobody to compare Ada/),
      )
      .toBeVisible();
  });

  it('can load the same file twice', async () => {
    const { screen } = await openElection({ name: 'File', ballotsText: 'A,B' });
    await screen.getByRole('button', { name: 'Edit' }).click();
    const input = screen.getByLabelText(/Replace from file/);
    await input.upload(new File(['C,D'], 'ballots.txt'));
    await expect.element(screen.getByRole('textbox').nth(1)).toHaveValue('C,D');
    // An empty input reports the same file as a change again.
    expect((input.element() as HTMLInputElement).value).toBe('');
  });
});

describe('election list', () => {
  it('asks before a sample or a file replaces typed ballots', async () => {
    const { screen } = await open('/');
    const ballots = screen.getByPlaceholder(/One ballot per line/);
    const sample = screen.getByRole('button', { name: 'Use sample ballots' });
    const file = screen.getByLabelText(/Load a file/);

    await ballots.fill('my,own,ballots');
    confirmSpy.mockReturnValue(false);
    await sample.click();
    await file.upload(new File(['C,D'], 'board.txt'));
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(2));
    await expect.element(ballots).toHaveValue('my,own,ballots');
    await expect
      .element(screen.getByPlaceholder('Election name'))
      .toHaveValue('');

    confirmSpy.mockReturnValue(true);
    await file.upload(new File(['C,D'], 'board.txt'));
    await expect.element(ballots).toHaveValue('C,D');
    // Nothing typed since, so nothing to ask.
    await sample.click();
    await expect.element(ballots).not.toHaveValue('C,D');
    expect(confirmSpy).toHaveBeenCalledTimes(3);
  });

  it('names the election after the last file, unless a name was typed', async () => {
    const { screen } = await open('/');
    const name = screen.getByPlaceholder('Election name');
    const file = screen.getByLabelText(/Load a file/);
    await screen.getByRole('button', { name: 'Use sample ballots' }).click();
    await expect
      .element(name)
      .toHaveValue('Sample: 2000 voters, 20 candidates');
    await file.upload(new File(['C,D'], 'board.txt'));
    await expect.element(name).toHaveValue('board');
    await name.fill('Mine');
    await file.upload(new File(['E,F'], 'other.txt'));
    await expect
      .element(screen.getByPlaceholder(/One ballot per line/))
      .toHaveValue('E,F');
    await expect.element(name).toHaveValue('Mine');
  });

  it('says so when a file had to be read as Windows-1252', async () => {
    const { screen } = await open('/');
    const file = screen.getByLabelText(/Load a file/);
    const ballots = screen.getByPlaceholder(/One ballot per line/);
    const bytes = new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]);
    await file.upload(new File([bytes], 'excel.csv'));
    await expect.element(ballots).toHaveValue('José');
    await expect
      .element(screen.getByText(/excel.csv isn't saved/))
      .toBeVisible();
    await file.upload(new File(['Zoë'], 'utf8.csv'));
    await expect.element(ballots).toHaveValue('Zoë');
    await expect
      .element(screen.getByText(/isn't saved/))
      .not.toBeInTheDocument();
  });

  it('does not keep saying it is loading when storage fails', async () => {
    vi.spyOn(elections, 'list').mockRejectedValueOnce(new Error('blocked'));
    const { screen } = await open('/');
    await expect
      .element(screen.getByText("Couldn't load your elections."))
      .toBeVisible();
    await expect.element(screen.getByText('Loading…')).not.toBeInTheDocument();
  });

  it('saves without asking, but asks before dropping a draft', async () => {
    const { screen, router } = await open('/');
    await screen.getByPlaceholder('Election name').fill('First');
    await screen.getByPlaceholder(/One ballot per line/).fill('A,B');
    await screen.getByRole('button', { name: 'Save election' }).click();
    await expect
      .element(screen.getByRole('heading', { name: 'First' }))
      .toBeVisible();
    expect(confirmSpy).not.toHaveBeenCalled();

    await router.push('/');
    await screen.getByPlaceholder(/One ballot per line/).fill('A,B,C');
    confirmSpy.mockReturnValue(false);
    await screen.getByRole('link', { name: 'First' }).click();
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalledOnce());
    expect(router.currentRoute.value.path).toBe('/');
  });
});
