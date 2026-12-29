import { forceCloseDatabase, IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ElectionRepository } from '../app/data/elections';
import { createIndexedDbElectionRepository } from '../app/data/indexedDbElections';

function settled(req: IDBRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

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

  it('keeps both changes when two updates overlap', async () => {
    const factory = new IDBFactory();
    const tabA = createIndexedDbElectionRepository(factory);
    const tabB = createIndexedDbElectionRepository(factory);
    const e = await tabA.create({ name: 'Old', ballotsText: 'A,B' });
    await Promise.all([
      tabA.update(e.id, { name: 'New' }),
      tabB.update(e.id, { ballotsText: 'B,A,C' }),
    ]);
    expect(await tabA.get(e.id)).toMatchObject({
      name: 'New',
      ballotsText: 'B,A,C',
      size: 5,
    });
  });

  it('does not bring back an election removed during an update', async () => {
    const e = await repo.create({ name: 'Gone', ballotsText: 'A' });
    await Promise.allSettled([
      repo.update(e.id, { name: 'Back' }),
      repo.remove(e.id),
    ]);
    expect(await repo.get(e.id)).toBeNull();
    expect(await repo.list()).toEqual([]);
  });

  it('gives the reason when a write fails, and saves nothing', async () => {
    const put = IDBObjectStore.prototype.put;
    const spy = vi
      .spyOn(IDBObjectStore.prototype, 'put')
      .mockImplementation(function (this: IDBObjectStore, value) {
        put.call(this, value);
        // A second add with the same key makes the request itself fail.
        return this.add(value);
      });
    try {
      await expect(
        repo.create({ name: 'X', ballotsText: 'A' }),
      ).rejects.toMatchObject({ name: 'ConstraintError' });
    } finally {
      spy.mockRestore();
    }
    expect(await repo.list()).toEqual([]);
  });

  it('reopens after the browser closes the database', async () => {
    const factory = new IDBFactory();
    const open = vi.spyOn(factory, 'open');
    const r = createIndexedDbElectionRepository(factory);
    const e = await r.create({ name: 'Kept', ballotsText: 'A' });
    forceCloseDatabase(open.mock.results[0]!.value.result);
    // The close event arrives as a separate task.
    await vi.waitFor(async () => expect(await r.get(e.id)).toEqual(e));
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('lets another tab delete or upgrade the database, then reopens', async () => {
    const factory = new IDBFactory();
    const r = createIndexedDbElectionRepository(factory);
    await r.create({ name: 'Club', ballotsText: 'A' });
    await settled(factory.deleteDatabase('ballotarium'));
    expect(await r.list()).toEqual([]);
  });

  it('tries again after a failed open', async () => {
    const factory = new IDBFactory();
    // A newer schema than this code knows makes its open fail.
    const newer = factory.open('ballotarium', 99);
    await settled(newer);
    newer.result.close();
    const r = createIndexedDbElectionRepository(factory);
    await expect(r.list()).rejects.toMatchObject({ name: 'VersionError' });
    await settled(factory.deleteDatabase('ballotarium'));
    expect(await r.list()).toEqual([]);
  });
});
