import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ElectionRepository } from '../app/data/elections';
import { createIndexedDbElectionRepository } from '../app/data/indexedDbElections';

describe('IndexedDB election repository', () => {
  let repo: ElectionRepository;

  beforeEach(() => {
    // A fresh, empty database for every test.
    repo = createIndexedDbElectionRepository(new IDBFactory());
  });

  it('creates, reads, lists, updates and removes', async () => {
    expect(await repo.list()).toEqual([]);
    const e = await repo.create({ name: 'Club', ballotsText: 'A,B\nB,A\n' });
    expect(e.size).toBe(8);
    expect(e.createdAt).toBe(e.updatedAt);
    expect(await repo.get(e.id)).toEqual(e);

    const listed = await repo.list();
    expect(listed).toHaveLength(1);
    expect(listed[0]).not.toHaveProperty('ballotsText');
    expect(listed[0]).toMatchObject({ id: e.id, name: 'Club', size: 8 });

    const updated = await repo.update(e.id, { ballotsText: 'A,B' });
    expect(updated).toMatchObject({
      name: 'Club',
      ballotsText: 'A,B',
      size: 3,
      createdAt: e.createdAt,
    });
    expect(await repo.get(e.id)).toEqual(updated);

    await repo.remove(e.id);
    expect(await repo.get(e.id)).toBeNull();
    expect(await repo.list()).toEqual([]);
  });

  it('lists the most recently changed first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(1000);
      const a = await repo.create({ name: 'A', ballotsText: '' });
      vi.setSystemTime(2000);
      await repo.create({ name: 'B', ballotsText: '' });
      vi.setSystemTime(3000);
      await repo.update(a.id, { name: 'A2' });
      expect((await repo.list()).map((e) => e.name)).toEqual(['A2', 'B']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a few hundred KB of ballots', async () => {
    const ballotsText = 'Ada,Bram,Chloe,Dmitri,Elif\n'.repeat(20_000);
    const e = await repo.create({ name: 'Big', ballotsText });
    expect((await repo.get(e.id))!.ballotsText).toBe(ballotsText);
  });

  it('returns null for an unknown id and refuses to update one', async () => {
    expect(await repo.get('nope')).toBeNull();
    await expect(repo.update('nope', { name: 'x' })).rejects.toThrow(
      /No election/,
    );
  });

  it('persists across repository instances on the same database', async () => {
    const factory = new IDBFactory();
    const e = await createIndexedDbElectionRepository(factory).create({
      name: 'Kept',
      ballotsText: 'A',
    });
    expect(await createIndexedDbElectionRepository(factory).get(e.id)).toEqual(
      e,
    );
  });

  it('fails clearly without IndexedDB, and retries later', async () => {
    const r = createIndexedDbElectionRepository(undefined);
    const saved = globalThis.indexedDB;
    // @ts-expect-error simulate server render
    delete globalThis.indexedDB;
    try {
      await expect(r.list()).rejects.toThrow(/IndexedDB is not available/);
      globalThis.indexedDB = new IDBFactory();
      expect(await r.list()).toEqual([]);
    } finally {
      if (saved) globalThis.indexedDB = saved;
      // @ts-expect-error restore the original absence
      else delete globalThis.indexedDB;
    }
  });
});
