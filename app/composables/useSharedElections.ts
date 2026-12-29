import { shallowReactive } from 'vue';
import type { ElectionInput } from '~/data/elections';
import type { SealedElectionStore } from '~/data/sealedElections';
import { createFirestoreSealedElectionStore } from '~/data/firestoreSealedElections';

/** What gets encrypted. Versioned so the format can change later. */
interface SharedPayload extends ElectionInput {
  v: 1;
}

let store: SealedElectionStore | null = null;

function sealedStore(): SealedElectionStore {
  // The one place that picks where shared elections live.
  store ??= createFirestoreSealedElectionStore(useNuxtApp().$firestore);
  return store;
}

/** Keys taken from share links on page load, by path. Memory only. */
const linkKeys = new Map<string, string>();

/** A private election whose key this page holds. */
export interface UnlockedElection {
  id: string;
  name: string;
  keyText: string;
}

/**
 * Private elections opened since the page loaded, so people can switch
 * between them. Memory only, on purpose: nothing about them is written to
 * the device, and a reload locks them all. Filled only in the browser.
 */
const unlocked = shallowReactive(new Map<string, UnlockedElection>());

/** Holds a link's key until its page takes it. */
export function stashShareKey(path: string, key: string) {
  linkKeys.set(path, key);
}

/**
 * Encrypts elections in the browser and shares them through the server
 * without the server ever seeing a key. Client only: call from onMounted or
 * event handlers.
 */
export function useSharedElections() {
  return {
    /** Private elections that can be opened again without their link. */
    unlocked: unlocked as ReadonlyMap<string, UnlockedElection>,

    /** Forgets a private election's key. */
    lock(id: string) {
      unlocked.delete(id);
    },

    /**
     * Encrypts a snapshot of the election under a new random key, uploads
     * the ciphertext, and returns a link with the key in its #fragment.
     */
    async share(input: ElectionInput): Promise<{ id: string; url: string }> {
      const s = sealedStore();
      const id = await s.newId();
      const key = await generateShareKey();
      const payload: SharedPayload = {
        v: 1,
        name: input.name,
        ballotsText: input.ballotsText,
      };
      await s.put(id, await sealJson(key, payload, id));
      return { id, url: shareUrl(id, await exportShareKey(key)) };
    },

    /** Fetches, decrypts and unlocks a shared election. Null if there is no such id. */
    async open(id: string, keyText: string): Promise<ElectionInput | null> {
      const sealed = await sealedStore().get(id);
      if (!sealed) return null;
      const payload = await openJson<Partial<SharedPayload> | null>(
        await importShareKey(keyText),
        sealed,
        id,
      );
      const election = checkPayload(payload);
      unlocked.set(id, { id, name: election.name, keyText });
      return election;
    },

    /** The key that arrived in this page's link, if any. Taken only once. */
    takeLinkKey(path: string): string | null {
      const key = linkKeys.get(path) ?? null;
      linkKeys.delete(path);
      return key;
    },
  };
}

export function sharedPath(id: string): string {
  return `/shared/${encodeURIComponent(id)}`;
}

/** The election id and key in a share link, or null if either is missing. */
export function parseShareLink(
  text: string,
): { id: string; key: string } | null {
  const m = /\/shared\/([\w-]+)\/?(?:\?[^#\s]*)?#(?:\S*&)?key=[^&\s]+/.exec(
    text,
  );
  return m ? { id: m[1]!, key: keyFromPastedText(m[0]) } : null;
}

export function shareUrl(id: string, keyText: string): string {
  return `${location.origin}${sharedPath(id)}#key=${keyText}`;
}

/**
 * Checks what came out of decryption before anything uses it. Decrypting
 * proves the payload was made by someone with the key, not that it's well
 * formed: whoever shares a link chooses its contents.
 */
export function checkPayload(
  payload: Partial<SharedPayload> | null,
): ElectionInput {
  if (typeof payload !== 'object' || payload === null)
    throw new Error('This shared election is damaged.');
  if (payload.v !== 1)
    throw new Error('This link was made by a newer version of Ballotarium.');
  if (
    typeof payload.name !== 'string' ||
    typeof payload.ballotsText !== 'string'
  ) {
    throw new Error('This shared election is damaged.');
  }
  return { name: payload.name, ballotsText: payload.ballotsText };
}

/** Accepts a pasted share link or a bare key; returns the key part. */
export function keyFromPastedText(text: string): string {
  const t = text.trim();
  const m = /[#&]key=([^&\s]*)/.exec(t);
  if (!m) return t;
  try {
    return decodeURIComponent(m[1] ?? '');
  } catch {
    // Malformed %-escapes: hand back the raw text and let key import reject it.
    return m[1] ?? '';
  }
}
