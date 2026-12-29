import type {
  Election,
  ElectionInput,
  ElectionRepository,
  ElectionSummary,
} from './elections';

/**
 * Elections kept in the browser's IndexedDB. IndexedDB rather than
 * localStorage because 2000 ballots of 20 candidates is a few hundred KB per
 * election, and localStorage is capped at about 5 MB for the whole site.
 *
 * Two object stores, both keyed by election id: `meta` holds the summaries so
 * listing stays cheap, and `ballots` holds the ballot text.
 */

const DB_NAME = 'ballotarium';
const DB_VERSION = 1;
const META = 'meta';
const BALLOTS = 'ballots';

interface BallotsRecord {
  id: string;
  text: string;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  );
}

export function createIndexedDbElectionRepository(
  factory?: IDBFactory,
): ElectionRepository {
  let dbPromise: Promise<IDBDatabase> | null = null;

  function db(): Promise<IDBDatabase> {
    if (!dbPromise) {
      const idb = factory ?? globalThis.indexedDB;
      if (!idb) {
        return Promise.reject(
          new Error(
            'IndexedDB is not available here (server render or private mode?)',
          ),
        );
      }
      const open = idb.open(DB_NAME, DB_VERSION);
      open.onupgradeneeded = () => {
        const d = open.result;
        if (!d.objectStoreNames.contains(META))
          d.createObjectStore(META, { keyPath: 'id' });
        if (!d.objectStoreNames.contains(BALLOTS))
          d.createObjectStore(BALLOTS, { keyPath: 'id' });
      };
      dbPromise = request(open).then(
        (d) => {
          // Another tab is upgrading the schema: let it, and reopen next time.
          d.onversionchange = () => {
            d.close();
            dbPromise = null;
          };
          return d;
        },
        (e) => {
          // Don't cache a failure (e.g. a blocked open): retry on the next call.
          dbPromise = null;
          throw e;
        },
      );
    }
    return dbPromise;
  }

  async function get(id: string): Promise<Election | null> {
    const tx = (await db()).transaction([META, BALLOTS], 'readonly');
    const [meta, ballots] = await Promise.all([
      request<ElectionSummary | undefined>(tx.objectStore(META).get(id)),
      request<BallotsRecord | undefined>(tx.objectStore(BALLOTS).get(id)),
    ]);
    if (!meta) return null;
    return { ...meta, ballotsText: ballots?.text ?? '' };
  }

  async function put(election: Election): Promise<void> {
    const { ballotsText, ...meta } = election;
    const tx = (await db()).transaction([META, BALLOTS], 'readwrite');
    tx.objectStore(META).put(meta);
    tx.objectStore(BALLOTS).put({
      id: election.id,
      text: ballotsText,
    } satisfies BallotsRecord);
    await done(tx);
  }

  return {
    async list() {
      const tx = (await db()).transaction(META, 'readonly');
      const all = await request<ElectionSummary[]>(
        tx.objectStore(META).getAll(),
      );
      return all.sort((a, b) => b.updatedAt - a.updatedAt);
    },

    get,

    async create(input: ElectionInput) {
      const now = Date.now();
      const election: Election = {
        id: newId(),
        name: input.name,
        ballotsText: input.ballotsText,
        size: input.ballotsText.length,
        createdAt: now,
        updatedAt: now,
      };
      await put(election);
      return election;
    },

    async update(id, patch) {
      const current = await get(id);
      if (!current) throw new Error(`No election with id ${id}`);
      const next: Election = { ...current, ...patch, updatedAt: Date.now() };
      next.size = next.ballotsText.length;
      await put(next);
      return next;
    },

    async remove(id) {
      const tx = (await db()).transaction([META, BALLOTS], 'readwrite');
      tx.objectStore(META).delete(id);
      tx.objectStore(BALLOTS).delete(id);
      await done(tx);
    },
  };
}
